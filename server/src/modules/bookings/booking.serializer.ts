import { Prisma } from '@prisma/client';
import { formatDateOnly } from '../../lib/dates';
import { Decimal, money, round2 } from '../../lib/money';

export const bookingDetailInclude = {
  guest: true,
  customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
  rooms: {
    include: { room: { select: { id: true, roomNumber: true, floor: true } } },
    orderBy: { createdAt: 'asc' },
  },
  payments: {
    orderBy: { createdAt: 'desc' },
    include: {
      recordedBy: { select: { id: true, firstName: true, lastName: true } },
      events: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
      },
    },
  },
  review: true,
} satisfies Prisma.BookingInclude;

export type BookingDetail = Prisma.BookingGetPayload<{ include: typeof bookingDetailInclude }>;
export type PaymentWithRelations = BookingDetail['payments'][number];

export function serializePaymentEvent(event: PaymentWithRelations['events'][number]) {
  return {
    id: event.id,
    type: event.type,
    amount: event.amount !== null ? money(event.amount) : null,
    note: event.note,
    data: event.data,
    actorId: event.actorId,
    actorName: event.actor ? `${event.actor.firstName} ${event.actor.lastName}`.trim() : null,
    createdAt: event.createdAt,
  };
}

export function serializePayment(payment: PaymentWithRelations) {
  return {
    id: payment.id,
    bookingId: payment.bookingId,
    amount: money(payment.amount),
    currency: payment.currency,
    method: payment.method,
    provider: payment.provider,
    status: payment.status,
    providerRef: payment.providerRef,
    checkoutUrl: payment.checkoutUrl,
    failureReason: payment.failureReason,
    refundedAmount: money(payment.refundedAmount),
    refundableAmount: money(Decimal.max(0, toDec(payment.amount).minus(toDec(payment.refundedAmount)))),
    paidAt: payment.paidAt,
    recordedBy: payment.recordedBy ? { id: payment.recordedBy.id, name: `${payment.recordedBy.firstName} ${payment.recordedBy.lastName}`.trim() } : null,
    metadata: payment.metadata,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    events: (payment.events ?? []).map(serializePaymentEvent),
  };
}

function toDec(value: Prisma.Decimal | string | number): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function serializeBooking(booking: BookingDetail) {
  const capturedStatuses = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
  let amountPaid = new Decimal(0);
  let amountRefunded = new Decimal(0);
  for (const payment of booking.payments) {
    if (capturedStatuses.includes(payment.status)) {
      amountPaid = amountPaid.plus(payment.amount);
      amountRefunded = amountRefunded.plus(payment.refundedAmount);
    }
  }
  const netPaid = round2(Decimal.max(0, amountPaid.minus(amountRefunded)));
  const balanceDue = round2(Decimal.max(0, booking.totalAmount.minus(netPaid)));
  const latestPayment = booking.payments[0] ?? null;

  return {
    id: booking.id,
    reference: booking.reference,
    status: booking.status,
    checkInDate: formatDateOnly(booking.checkInDate),
    checkOutDate: formatDateOnly(booking.checkOutDate),
    nights: booking.nights,
    adults: booking.adults,
    children: booking.children,
    roomsCount: booking.roomsCount,
    roomTypeId: booking.roomTypeId,
    roomTypeName: booking.roomTypeName,
    subtotal: money(booking.subtotal),
    taxAmount: money(booking.taxAmount),
    serviceCharge: money(booking.serviceCharge),
    discountAmount: money(booking.discountAmount),
    totalAmount: money(booking.totalAmount),
    currency: booking.currency,
    specialRequests: booking.specialRequests,
    source: booking.source,
    cancelledAt: booking.cancelledAt,
    cancellationReason: booking.cancellationReason,
    refundAmount: money(booking.refundAmount),
    checkedInAt: booking.checkedInAt,
    checkedOutAt: booking.checkedOutAt,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    customer: booking.customer,
    guest: booking.guest,
    rooms: booking.rooms.map((br) => ({
      id: br.id,
      roomId: br.roomId,
      roomNumber: br.room.roomNumber,
      floor: br.room.floor,
      isActive: br.isActive,
      ratePerNight: money(br.ratePerNight),
      nights: br.nights,
      lineTotal: money(br.lineTotal),
    })),
    payments: booking.payments.map(serializePayment),
    latestPayment: latestPayment ? serializePayment(latestPayment) : null,
    paymentStatus: latestPayment?.status ?? 'UNPAID',
    paymentSummary: {
      amountPaid: money(amountPaid),
      amountRefunded: money(amountRefunded),
      netPaid: money(netPaid),
      balanceDue: money(balanceDue),
    },
    review: booking.review
      ? {
          id: booking.review.id,
          rating: booking.review.rating,
          title: booking.review.title,
          comment: booking.review.comment,
          createdAt: booking.review.createdAt,
        }
      : null,
  };
}

export type SerializedBooking = ReturnType<typeof serializeBooking>;
export type SerializedPayment = ReturnType<typeof serializePayment>;

export const paymentDetailInclude = {
  recordedBy: { select: { id: true, firstName: true, lastName: true } },
  events: {
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
  },
} satisfies Prisma.PaymentInclude;
