import { Prisma, type PaymentProvider, type PaymentStatus } from '@prisma/client';
import type { Request } from 'express';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, badRequest, conflict, forbidden, notFound, serviceUnavailable } from '../../lib/errors';
import { addDays, formatDateOnly, hotelTodayDate } from '../../lib/dates';
import { Decimal, round2 } from '../../lib/money';
import { generateBookingReference } from '../../lib/security';
import { writeAuditLog } from '../../lib/audit';
import { notifyStaff, notifyUser } from '../../lib/notifications';
import { paginationMeta } from '../../lib/http';
import type { RequestAuth } from '../../types/express';
import { getHotelOrThrow, validateStayDates } from '../rooms/rooms.service';
import { calculateBookingPrice, calculateCancellationRefund } from './pricing';
import { getPaymentProvider, getConfiguredOnlineProvider } from '../payments/providers';
import { initializeOnlinePayment } from '../payments/payments.service';
import {
  bookingDetailInclude,
  serializeBooking,
  type BookingDetail,
  type SerializedBooking,
} from './booking.serializer';
import type { AdminBookingsQuery, CreateBookingInput, MyBookingsQuery } from './bookings.schemas';

async function loadBookingDetail(id: string): Promise<BookingDetail> {
  const booking = await prisma.booking.findUnique({ where: { id }, include: bookingDetailInclude });
  if (!booking) throw notFound('Booking not found', 'BOOKING_NOT_FOUND');
  return booking;
}

async function generateUniqueReference(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const reference = generateBookingReference();
    const existing = await tx.booking.findUnique({ where: { reference }, select: { id: true } });
    if (!existing) return reference;
  }
  throw new AppError(500, 'REFERENCE_GENERATION_FAILED', 'Could not generate a unique booking reference. Please try again.');
}

export interface BookingCustomer {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

/**
 * Creates a booking inside a single database transaction.
 *
 * Concurrency safety:
 *  - a transaction-scoped advisory lock serializes booking creation per room category
 *  - candidate rooms are locked with SELECT ... FOR UPDATE
 *  - the BookingRoom GiST exclusion constraint (booking_room_no_overlap) is the final
 *    database-level guarantee that two active stays can never overlap for a room.
 * Prices are always computed on the server from the room category's current base price.
 */
export async function createBooking(customer: BookingCustomer, input: CreateBookingInput, _req?: Request): Promise<SerializedBooking> {
  const { checkIn, checkOut, nights } = validateStayDates(input.checkIn, input.checkOut);
  const hotel = await getHotelOrThrow();

  const roomType = await prisma.roomType.findFirst({
    where: { AND: [{ isActive: true, deletedAt: null }, { OR: [{ id: input.roomTypeId }, { slug: input.roomTypeId }] }] },
  });
  if (!roomType) throw notFound('Room category not found', 'ROOM_TYPE_NOT_FOUND');

  const totalGuests = input.adults + input.children;
  if (totalGuests > roomType.maxGuests * input.rooms) {
    throw badRequest(
      `${roomType.name} accommodates up to ${roomType.maxGuests} guest(s) per room. Select more rooms or a larger category.`,
      { maxGuests: roomType.maxGuests, rooms: input.rooms, requestedGuests: totalGuests },
      'CAPACITY_EXCEEDED',
    );
  }

  const price = calculateBookingPrice({
    basePrice: roomType.basePrice,
    nights,
    rooms: input.rooms,
    taxRatePercent: hotel.taxRatePercent,
    serviceChargePercent: hotel.serviceChargePercent,
  });

  const isOnline = input.paymentMethod === 'ONLINE';
  if (isOnline) {
    const provider = getConfiguredOnlineProvider();
    if (provider.isSandbox && !env.sandboxPaymentsEnabled) {
      throw serviceUnavailable('Online payments are not enabled on this deployment. Please choose Pay at Hotel.', 'ONLINE_PAYMENTS_DISABLED');
    }
  }

  const bookingId = await prisma.$transaction(
    async (tx) => {
      // Serialize booking creation per room category for the duration of the transaction.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking:${roomType.id}`}))::text AS lock`;

      const availableRooms = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT r.id
        FROM "Room" r
        WHERE r."roomTypeId" = ${roomType.id}
          AND r."isActive" = true
          AND r."deletedAt" IS NULL
          AND r."status" = 'AVAILABLE'
          AND NOT EXISTS (
            SELECT 1 FROM "BookingRoom" br
            WHERE br."roomId" = r.id
              AND br."isActive" = true
              AND br."checkInDate" < ${formatDateOnly(checkOut)}::date
              AND br."checkOutDate" > ${formatDateOnly(checkIn)}::date
          )
        ORDER BY r."roomNumber" ASC
        FOR UPDATE OF r
        LIMIT ${input.rooms}
      `;

      if (availableRooms.length < input.rooms) {
        throw conflict(
          availableRooms.length === 0
            ? 'Sorry, this room category is no longer available for the selected dates.'
            : `Only ${availableRooms.length} room(s) of this category remain for the selected dates.`,
          'ROOMS_UNAVAILABLE',
          { availableRooms: availableRooms.length, requestedRooms: input.rooms },
        );
      }

      const reference = await generateUniqueReference(tx);
      const booking = await tx.booking.create({
        data: {
          reference,
          customerId: customer.id,
          status: isOnline ? 'PENDING' : 'CONFIRMED',
          checkInDate: checkIn,
          checkOutDate: checkOut,
          nights,
          adults: input.adults,
          children: input.children,
          roomsCount: input.rooms,
          roomTypeId: roomType.id,
          roomTypeName: roomType.name,
          subtotal: price.subtotal,
          taxAmount: price.taxAmount,
          serviceCharge: price.serviceCharge,
          discountAmount: price.discountAmount,
          totalAmount: price.totalAmount,
          currency: hotel.currency,
          specialRequests: input.specialRequests || null,
          source: 'WEBSITE',
          guest: {
            create: {
              firstName: input.guest.firstName,
              lastName: input.guest.lastName,
              email: input.guest.email,
              phone: input.guest.phone,
              country: input.guest.country || null,
              notes: input.guest.notes || null,
            },
          },
          rooms: {
            create: availableRooms.map((room) => ({
              roomId: room.id,
              roomTypeId: roomType.id,
              checkInDate: checkIn,
              checkOutDate: checkOut,
              isActive: true,
              ratePerNight: price.nightlyRate,
              nights,
              lineTotal: price.nightlyRate.times(nights),
            })),
          },
          payments: {
            create: {
              amount: price.totalAmount,
              currency: hotel.currency,
              method: isOnline ? 'ONLINE' : 'PAY_AT_HOTEL',
              provider: isOnline ? 'SANDBOX' : 'MANUAL',
              status: isOnline ? 'PENDING' : 'UNPAID',
              events: {
                create: [
                  {
                    type: 'PAYMENT_CREATED',
                    amount: price.totalAmount,
                    note: isOnline ? 'Online payment record created' : 'Pay at hotel — payment due at the property',
                  },
                ],
              },
            },
          },
        },
        include: { payments: { orderBy: { createdAt: 'desc' } } },
      });

      if (isOnline) {
        const payment = booking.payments[0];
        if (payment) await initializeOnlinePayment(payment.id, tx);
      }

      return booking.id;
    },
    { timeout: 20_000, maxWait: 10_000 },
  );

  let detail = await loadBookingDetail(bookingId);
  // The online payment checkout session is created by initializeOnlinePayment before commit.

  const nightsLabel = `${nights} night${nights === 1 ? '' : 's'}`;
  if (isOnline) {
    void notifyUser({
      userId: customer.id,
      type: 'BOOKING_RECEIVED',
      title: 'Booking received — complete your payment',
      message: `Your booking ${detail.reference} for ${detail.roomTypeName} (${nightsLabel}) is reserved. Complete payment to confirm your stay.`,
      link: `/my-bookings/${detail.id}`,
    });
  } else {
    void notifyUser({
      userId: customer.id,
      type: 'BOOKING_CONFIRMED',
      title: 'Booking confirmed',
      message: `Your booking ${detail.reference} for ${detail.roomTypeName} (${nightsLabel}) is confirmed. We look forward to welcoming you.`,
      link: `/my-bookings/${detail.id}`,
    });
  }
  void notifyStaff({
    type: 'NEW_BOOKING',
    title: 'New booking',
    message: `${detail.reference} — ${detail.roomTypeName} for ${detail.guest?.firstName ?? ''} ${detail.guest?.lastName ?? ''} (${formatDateOnly(detail.checkInDate)} → ${formatDateOnly(detail.checkOutDate)}).`,
    link: `/admin/bookings/${detail.id}`,
  });
  void writeAuditLog({
    actor: customer,
    action: 'booking.create',
    resourceType: 'Booking',
    resourceId: detail.id,
    summary: `Booking ${detail.reference} created (${input.paymentMethod === 'PAY_AT_HOTEL' ? 'pay at hotel' : 'online'})`,
    after: { reference: detail.reference, status: detail.status, totalAmount: detail.totalAmount, currency: detail.currency, roomType: detail.roomTypeName },
  });

  detail = await loadBookingDetail(bookingId);
  return serializeBooking(detail);
}

export async function listMyBookings(customerId: string, query: MyBookingsQuery) {
  const where: Prisma.BookingWhereInput = { customerId, ...(query.status ? { status: query.status } : {}) };
  const skip = (query.page - 1) * query.limit;
  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include: bookingDetailInclude, orderBy: { createdAt: 'desc' }, skip, take: query.limit }),
    prisma.booking.count({ where }),
  ]);
  return { items: bookings.map(serializeBooking), meta: paginationMeta(query.page, query.limit, total) };
}

export async function getBookingForAuth(bookingId: string, auth: RequestAuth): Promise<SerializedBooking> {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: bookingDetailInclude });
  if (!booking) throw notFound('Booking not found', 'BOOKING_NOT_FOUND');
  const isOwner = booking.customerId === auth.userId;
  const canViewAsStaff = auth.userType === 'STAFF' && (auth.isOwner || auth.permissions.has('bookings.view'));
  if (!isOwner && !canViewAsStaff) throw notFound('Booking not found', 'BOOKING_NOT_FOUND');
  return serializeBooking(booking);
}

export async function listAdminBookings(query: AdminBookingsQuery) {
  const where: Prisma.BookingWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.paymentStatus ? { payments: { some: { status: query.paymentStatus } } } : {}),
    ...(query.checkInFrom || query.checkInTo
      ? {
          checkInDate: {
            ...(query.checkInFrom ? { gte: new Date(`${query.checkInFrom}T00:00:00.000Z`) } : {}),
            ...(query.checkInTo ? { lte: new Date(`${query.checkInTo}T00:00:00.000Z`) } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { reference: { contains: query.search, mode: 'insensitive' } },
            { roomTypeName: { contains: query.search, mode: 'insensitive' } },
            { guest: { is: { OR: [{ firstName: { contains: query.search, mode: 'insensitive' } }, { lastName: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } } },
            { customer: { is: { OR: [{ firstName: { contains: query.search, mode: 'insensitive' } }, { lastName: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.BookingOrderByWithRelationInput =
    query.sort === 'createdAt_asc'
      ? { createdAt: 'asc' }
      : query.sort === 'checkIn_asc'
        ? { checkInDate: 'asc' }
        : query.sort === 'checkIn_desc'
          ? { checkInDate: 'desc' }
          : { createdAt: 'desc' };
  const skip = (query.page - 1) * query.limit;
  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include: bookingDetailInclude, orderBy, skip, take: query.limit }),
    prisma.booking.count({ where }),
  ]);
  return { items: bookings.map(serializeBooking), meta: paginationMeta(query.page, query.limit, total) };
}

export async function getBookingForStaff(bookingId: string): Promise<SerializedBooking> {
  return serializeBooking(await loadBookingDetail(bookingId));
}

type RefundAllocation = {
  paymentId: string;
  amount: Prisma.Decimal;
  newRefunded: Prisma.Decimal;
  newStatus: PaymentStatus;
  provider: PaymentProvider;
};

export async function cancelBooking(
  bookingId: string,
  actor: RequestAuth,
  input: { reason?: string | null },
  req?: Request,
): Promise<SerializedBooking> {
  const booking = await loadBookingDetail(bookingId);
  const isStaffActor = actor.userType === 'STAFF';

  if (isStaffActor) {
    if (!actor.isOwner && !actor.permissions.has('bookings.cancel')) throw forbidden('You do not have permission to cancel bookings');
  } else if (booking.customerId !== actor.userId) {
    throw notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }

  if (booking.status !== 'PENDING' && booking.status !== 'CONFIRMED') {
    throw conflict(`Bookings with status ${booking.status} cannot be cancelled`, 'INVALID_STATUS_TRANSITION', { status: booking.status });
  }
  const today = hotelTodayDate();
  if (!isStaffActor && booking.checkInDate.getTime() <= today.getTime()) {
    throw conflict('This booking can no longer be cancelled online because the stay has started. Please contact the hotel.', 'CANCELLATION_WINDOW_CLOSED');
  }

  const hotel = await getHotelOrThrow();
  const captured = booking.payments
    .filter((p) => p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED')
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  let netPaid = new Decimal(0);
  for (const p of captured) netPaid = netPaid.plus(p.amount.minus(p.refundedAmount));

  const hoursUntilCheckIn = (booking.checkInDate.getTime() - Date.now()) / 3_600_000;
  const refundTotal = calculateCancellationRefund({
    paidAmount: netPaid,
    totalAmount: booking.totalAmount,
    hoursUntilCheckIn,
    freeCancellationHours: hotel.freeCancellationHours,
    cancellationFeePercent: hotel.cancellationFeePercent,
  });

  const allocations: RefundAllocation[] = [];
  let remaining = refundTotal;
  for (const payment of captured) {
    if (remaining.lessThanOrEqualTo(0)) break;
    const refundable = payment.amount.minus(payment.refundedAmount);
    if (refundable.lessThanOrEqualTo(0)) continue;
    const apply = round2(Decimal.min(remaining, refundable));
    if (payment.method === 'ONLINE') {
      if (!payment.providerRef) {
        throw conflict('Online payment is missing a provider reference. Please process this refund manually.', 'REFUND_NOT_POSSIBLE');
      }
      const provider = getPaymentProvider(payment.provider);
      const result = await provider.refund({
        paymentId: payment.id,
        providerRef: payment.providerRef,
        amount: apply.toFixed(2),
        currency: payment.currency,
        reason: input.reason || 'Booking cancelled',
      });
      if (result.status === 'FAILED') {
        throw new AppError(502, 'REFUND_FAILED', 'The payment provider rejected the refund. The booking was not cancelled.');
      }
    }
    const newRefunded = round2(payment.refundedAmount.plus(apply));
    allocations.push({
      paymentId: payment.id,
      amount: apply,
      newRefunded,
      newStatus: newRefunded.greaterThanOrEqualTo(payment.amount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
      provider: payment.provider,
    });
    remaining = remaining.minus(apply);
  }

  const appliedRefund = round2(allocations.reduce((sum, a) => sum.plus(a.amount), new Decimal(0)));
  const pendingPayments = booking.payments.filter((p) => p.status === 'PENDING');
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: { in: ['PENDING', 'CONFIRMED'] } },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancelledById: actor.userId,
        cancellationReason: input.reason || null,
        refundAmount: { increment: appliedRefund },
      },
    });
    if (updated.count !== 1) throw conflict('This booking was already updated by another request', 'INVALID_STATUS_TRANSITION');

    // Release room holds so the rooms can be re-sold (also removes them from the exclusion constraint).
    await tx.bookingRoom.updateMany({ where: { bookingId, isActive: true }, data: { isActive: false } });

    for (const allocation of allocations) {
      await tx.payment.update({
        where: { id: allocation.paymentId },
        data: { refundedAmount: allocation.newRefunded, status: allocation.newStatus },
      });
      await tx.paymentEvent.create({
        data: {
          paymentId: allocation.paymentId,
          type: 'REFUND_ISSUED',
          amount: allocation.amount,
          note: `Refund issued for cancellation${input.reason ? `: ${input.reason}` : ''}`,
          actorId: actor.userId,
          data: { cancellation: true, provider: allocation.provider },
        },
      });
    }
    for (const pending of pendingPayments) {
      await tx.payment.update({
        where: { id: pending.id },
        data: { status: 'FAILED', failureReason: 'Booking cancelled before payment was completed' },
      });
      await tx.paymentEvent.create({
        data: { paymentId: pending.id, type: 'PAYMENT_FAILED', amount: pending.amount, note: 'Booking cancelled before payment was completed', actorId: actor.userId },
      });
    }
  });

  await writeAuditLog({
    req,
    actor: isStaffActor ? undefined : { id: actor.userId, email: actor.email, firstName: actor.firstName, lastName: actor.lastName },
    action: 'booking.cancel',
    resourceType: 'Booking',
    resourceId: bookingId,
    summary: `Booking ${booking.reference} cancelled by ${isStaffActor ? 'staff' : 'customer'}${appliedRefund.greaterThan(0) ? ` — refund ${appliedRefund.toFixed(2)} ${booking.currency}` : ''}`,
    before: { status: booking.status, paymentStatus: booking.payments[0]?.status ?? null },
    after: { status: 'CANCELLED', refundAmount: appliedRefund.toFixed(2), reason: input.reason || null },
  });

  const refundText = appliedRefund.greaterThan(0) ? ` A refund of ${appliedRefund.toFixed(2)} ${booking.currency} will be returned to your original payment method.` : '';
  if (isStaffActor) {
    void notifyUser({
      userId: booking.customerId,
      type: 'BOOKING_CANCELLED',
      title: 'Booking cancelled',
      message: `Your booking ${booking.reference} has been cancelled.${refundText}`,
      link: `/my-bookings/${bookingId}`,
    });
  } else {
    void notifyStaff({
      type: 'BOOKING_CANCELLED',
      title: 'Booking cancelled by customer',
      message: `${booking.reference} (${booking.roomTypeName}) was cancelled by the customer.${refundText}`,
      link: `/admin/bookings/${bookingId}`,
      excludeUserId: actor.userId,
    });
  }

  return serializeBooking(await loadBookingDetail(bookingId));
}

export async function confirmBooking(bookingId: string, req: Request): Promise<SerializedBooking> {
  const booking = await loadBookingDetail(bookingId);
  if (booking.status !== 'PENDING') {
    throw conflict(`Only pending bookings can be confirmed (current status: ${booking.status})`, 'INVALID_STATUS_TRANSITION');
  }
  const updated = await prisma.booking.updateMany({ where: { id: bookingId, status: 'PENDING' }, data: { status: 'CONFIRMED' } });
  if (updated.count !== 1) throw conflict('This booking was already updated by another request', 'INVALID_STATUS_TRANSITION');
  await writeAuditLog({ req, action: 'booking.confirm', resourceType: 'Booking', resourceId: bookingId, summary: `Confirmed booking ${booking.reference}`, before: { status: booking.status }, after: { status: 'CONFIRMED' } });
  void notifyUser({
    userId: booking.customerId,
    type: 'BOOKING_CONFIRMED',
    title: 'Booking confirmed',
    message: `Your booking ${booking.reference} for ${booking.roomTypeName} has been confirmed by the hotel.`,
    link: `/my-bookings/${bookingId}`,
  });
  return serializeBooking(await loadBookingDetail(bookingId));
}

export async function checkInBooking(bookingId: string, req: Request): Promise<SerializedBooking> {
  const booking = await loadBookingDetail(bookingId);
  if (booking.status !== 'CONFIRMED') {
    throw conflict(`Only confirmed bookings can be checked in (current status: ${booking.status})`, 'INVALID_STATUS_TRANSITION');
  }
  const today = hotelTodayDate();
  if (today.getTime() < booking.checkInDate.getTime()) {
    throw badRequest(`Check-in opens on ${formatDateOnly(booking.checkInDate)}`, { checkInDate: formatDateOnly(booking.checkInDate) }, 'CHECKIN_TOO_EARLY');
  }
  const updated = await prisma.booking.updateMany({ where: { id: bookingId, status: 'CONFIRMED' }, data: { status: 'CHECKED_IN', checkedInAt: new Date() } });
  if (updated.count !== 1) throw conflict('This booking was already updated by another request', 'INVALID_STATUS_TRANSITION');
  await writeAuditLog({ req, action: 'booking.check_in', resourceType: 'Booking', resourceId: bookingId, summary: `Checked in booking ${booking.reference}`, before: { status: booking.status }, after: { status: 'CHECKED_IN' } });
  void notifyUser({
    userId: booking.customerId,
    type: 'BOOKING_CHECKED_IN',
    title: 'Welcome to LuxeStay',
    message: `You are checked in for booking ${booking.reference} (${booking.roomTypeName}). Enjoy your stay.`,
    link: `/my-bookings/${bookingId}`,
  });
  return serializeBooking(await loadBookingDetail(bookingId));
}

export async function checkOutBooking(bookingId: string, req: Request): Promise<SerializedBooking> {
  const booking = await loadBookingDetail(bookingId);
  if (booking.status !== 'CHECKED_IN') {
    throw conflict(`Only checked-in bookings can be checked out (current status: ${booking.status})`, 'INVALID_STATUS_TRANSITION');
  }
  const updated = await prisma.booking.updateMany({ where: { id: bookingId, status: 'CHECKED_IN' }, data: { status: 'CHECKED_OUT', checkedOutAt: new Date() } });
  if (updated.count !== 1) throw conflict('This booking was already updated by another request', 'INVALID_STATUS_TRANSITION');
  await writeAuditLog({ req, action: 'booking.check_out', resourceType: 'Booking', resourceId: bookingId, summary: `Checked out booking ${booking.reference}`, before: { status: booking.status }, after: { status: 'CHECKED_OUT' } });
  void notifyUser({
    userId: booking.customerId,
    type: 'BOOKING_CHECKED_OUT',
    title: 'Thank you for staying with us',
    message: `We hope you enjoyed your stay. You can now share a review for booking ${booking.reference}.`,
    link: `/reviews?booking=${bookingId}`,
  });
  return serializeBooking(await loadBookingDetail(bookingId));
}

export async function noShowBooking(bookingId: string, req: Request): Promise<SerializedBooking> {
  const booking = await loadBookingDetail(bookingId);
  if (booking.status !== 'CONFIRMED') {
    throw conflict(`Only confirmed bookings can be marked as no-show (current status: ${booking.status})`, 'INVALID_STATUS_TRANSITION');
  }
  const today = hotelTodayDate();
  if (today.getTime() < booking.checkInDate.getTime()) {
    throw badRequest('A booking cannot be marked as no-show before its arrival date', { checkInDate: formatDateOnly(booking.checkInDate) }, 'NO_SHOW_TOO_EARLY');
  }
  await prisma.$transaction(async (tx) => {
    const updated = await tx.booking.updateMany({ where: { id: bookingId, status: 'CONFIRMED' }, data: { status: 'NO_SHOW' } });
    if (updated.count !== 1) throw conflict('This booking was already updated by another request', 'INVALID_STATUS_TRANSITION');
    await tx.bookingRoom.updateMany({ where: { bookingId, isActive: true }, data: { isActive: false } });
  });
  await writeAuditLog({ req, action: 'booking.no_show', resourceType: 'Booking', resourceId: bookingId, summary: `Marked booking ${booking.reference} as no-show`, before: { status: booking.status }, after: { status: 'NO_SHOW' } });
  void notifyUser({
    userId: booking.customerId,
    type: 'BOOKING_NO_SHOW',
    title: 'Booking marked as no-show',
    message: `Booking ${booking.reference} was marked as a no-show because the room was not occupied on the arrival date. Please contact the hotel if you believe this is a mistake.`,
    link: `/my-bookings/${bookingId}`,
  });
  return serializeBooking(await loadBookingDetail(bookingId));
}

/** Used by other modules (e.g. reviews) to check whether a customer stayed. */
export async function hasCompletedStay(customerId: string, bookingId: string): Promise<boolean> {
  const count = await prisma.booking.count({ where: { id: bookingId, customerId, status: 'CHECKED_OUT' } });
  return count > 0;
}

export function nextStayDates(nights = 2): { checkIn: string; checkOut: string } {
  const today = hotelTodayDate();
  return { checkIn: formatDateOnly(addDays(today, 1)), checkOut: formatDateOnly(addDays(today, 1 + nights)) };
}
