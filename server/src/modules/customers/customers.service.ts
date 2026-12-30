import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { notFound } from '../../lib/errors';
import { paginationMeta } from '../../lib/http';
import { Decimal, money, round2 } from '../../lib/money';
import { bookingDetailInclude, serializeBooking } from '../bookings/booking.serializer';
import type { CustomersQuery } from './customers.schemas';

const CAPTURED: Prisma.EnumPaymentStatusFilter = { in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] };

async function computeStats(customerIds: string[]) {
  const stats = new Map<string, { totalBookings: number; completedStays: number; cancelled: number; upcoming: number; totalPaid: string }>();
  for (const id of customerIds) stats.set(id, { totalBookings: 0, completedStays: 0, cancelled: 0, upcoming: 0, totalPaid: '0.00' });
  if (customerIds.length === 0) return stats;

  const bookings = await prisma.booking.findMany({
    where: { customerId: { in: customerIds } },
    select: { id: true, customerId: true, status: true, totalAmount: true },
  });
  const bookingToCustomer = new Map<string, string>();
  const totals = new Map<string, { paid: InstanceType<typeof Decimal>; refunded: InstanceType<typeof Decimal> }>();
  for (const id of customerIds) totals.set(id, { paid: new Decimal(0), refunded: new Decimal(0) });

  for (const booking of bookings) {
    bookingToCustomer.set(booking.id, booking.customerId);
    const entry = stats.get(booking.customerId)!;
    entry.totalBookings += 1;
    if (booking.status === 'CHECKED_OUT') entry.completedStays += 1;
    if (booking.status === 'CANCELLED' || booking.status === 'NO_SHOW') entry.cancelled += 1;
    if (booking.status === 'PENDING' || booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN') entry.upcoming += 1;
  }

  if (bookingToCustomer.size > 0) {
    const payments = await prisma.payment.findMany({
      where: { bookingId: { in: Array.from(bookingToCustomer.keys()) }, status: CAPTURED },
      select: { bookingId: true, amount: true, refundedAmount: true },
    });
    for (const payment of payments) {
      const customerId = bookingToCustomer.get(payment.bookingId);
      if (!customerId) continue;
      const total = totals.get(customerId)!;
      total.paid = total.paid.plus(payment.amount);
      total.refunded = total.refunded.plus(payment.refundedAmount);
    }
  }

  for (const [customerId, entry] of stats) {
    const total = totals.get(customerId)!;
    entry.totalPaid = money(Decimal.max(0, total.paid.minus(total.refunded)));
  }
  return stats;
}

export async function listCustomers(query: CustomersQuery) {
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const where: Prisma.UserWhereInput = {
    userType: 'CUSTOMER',
    deletedAt: null,
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, customers] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, isActive: true, lastLoginAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  const stats = await computeStats(customers.map((c) => c.id));
  const items = customers.map((customer) => ({
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    email: customer.email,
    phone: customer.phone,
    isActive: customer.isActive,
    lastLoginAt: customer.lastLoginAt,
    createdAt: customer.createdAt,
    ...stats.get(customer.id)!,
  }));
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function getCustomer(id: string) {
  const customer = await prisma.user.findFirst({ where: { id, userType: 'CUSTOMER', deletedAt: null } });
  if (!customer) throw notFound('Customer not found', 'CUSTOMER_NOT_FOUND');

  const bookings = await prisma.booking.findMany({
    where: { customerId: id },
    include: bookingDetailInclude,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  let amountPaid = new Decimal(0);
  let amountRefunded = new Decimal(0);
  let cancelled = 0;
  let completedStays = 0;
  for (const booking of bookings) {
    if (booking.status === 'CANCELLED' || booking.status === 'NO_SHOW') cancelled += 1;
    if (booking.status === 'CHECKED_OUT') completedStays += 1;
    for (const payment of booking.payments) {
      if (payment.status === 'PAID' || payment.status === 'PARTIALLY_REFUNDED' || payment.status === 'REFUNDED') {
        amountPaid = amountPaid.plus(payment.amount);
        amountRefunded = amountRefunded.plus(payment.refundedAmount);
      }
    }
  }

  return {
    customer: {
      id: customer.id,
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phone: customer.phone,
      isActive: customer.isActive,
      emailVerifiedAt: customer.emailVerifiedAt,
      lastLoginAt: customer.lastLoginAt,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    },
    stats: {
      totalBookings: bookings.length,
      completedStays,
      cancelled,
      totalPaid: money(amountPaid),
      totalRefunded: money(amountRefunded),
      netRevenue: money(round2(Decimal.max(0, amountPaid.minus(amountRefunded)))),
    },
    bookings: bookings.map(serializeBooking),
  };
}
