import { Prisma, type BookingStatus, type PaymentStatus } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { badRequest } from '../../lib/errors';
import { addDays, formatDateOnly, hotelTodayDate, parseDateOnly } from '../../lib/dates';
import { Decimal, decimalToNumber, round2 } from '../../lib/money';
import { getHotelOrThrow } from '../rooms/rooms.service';
import { bookingDetailInclude, serializeBooking } from '../bookings/booking.serializer';
import type { ReportQuery } from './reports.schemas';

const CAPTURED_PAYMENT_STATUSES: PaymentStatus[] = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];
const OCCUPYING_STATUSES: BookingStatus[] = ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'];

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.HOTEL_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Hotel-local calendar day (YYYY-MM-DD) for a timestamp. */
function hotelDayKey(date: Date): string {
  return dayFormatter.format(date);
}

const toNum = (value: Prisma.Decimal | string | number): number => decimalToNumber(round2(value));
const roundPct = (value: number): number => Math.round(value * 10) / 10;

function resolveRange(from?: string, to?: string, defaultDays = 30): { from: Date; to: Date; fromStr: string; toStr: string } {
  const today = hotelTodayDate();
  const toDate = to ? parseDateOnly(to) : today;
  const fromDate = from ? parseDateOnly(from) : addDays(toDate, -(defaultDays - 1));
  if (fromDate.getTime() > toDate.getTime()) {
    throw badRequest('"from" date must be on or before "to" date', undefined, 'INVALID_DATE_RANGE');
  }
  const spanDays = Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1;
  if (spanDays > 366) {
    throw badRequest('Date range cannot exceed 366 days', undefined, 'RANGE_TOO_LARGE');
  }
  return { from: fromDate, to: toDate, fromStr: formatDateOnly(fromDate), toStr: formatDateOnly(toDate) };
}

function buildBuckets(fromStr: string, toStr: string, groupBy: 'day' | 'month'): string[] {
  const keys: string[] = [];
  if (groupBy === 'day') {
    let cursor = parseDateOnly(fromStr);
    const end = parseDateOnly(toStr);
    while (cursor.getTime() <= end.getTime()) {
      keys.push(formatDateOnly(cursor));
      cursor = addDays(cursor, 1);
    }
    return keys;
  }
  const [startYear, startMonth] = fromStr.slice(0, 7).split('-').map(Number);
  const [endYear, endMonth] = toStr.slice(0, 7).split('-').map(Number);
  let year = startYear;
  let month = startMonth;
  while (year < endYear || (year === endYear && month <= endMonth)) {
    keys.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return keys;
}

type MoneyBucket = { gross: Prisma.Decimal; refunds: Prisma.Decimal; net: Prisma.Decimal; transactions: number };
const emptyMoneyBucket = (): MoneyBucket => ({
  gross: new Decimal(0),
  refunds: new Decimal(0),
  net: new Decimal(0),
  transactions: 0,
});
const addToMoneyBucket = (bucket: MoneyBucket, amount: Prisma.Decimal, refunded: Prisma.Decimal) => {
  bucket.gross = bucket.gross.plus(amount);
  bucket.refunds = bucket.refunds.plus(refunded);
  bucket.net = Decimal.max(0, bucket.gross.minus(bucket.refunds));
  bucket.transactions += 1;
};

export async function getRevenueReport(query: ReportQuery) {
  const hotel = await getHotelOrThrow();
  const { from, to, fromStr, toStr } = resolveRange(query.from, query.to);
  const keys = buildBuckets(fromStr, toStr, query.groupBy);

  const payments = await prisma.payment.findMany({
    where: {
      status: { in: CAPTURED_PAYMENT_STATUSES },
      paidAt: { gte: addDays(from, -1), lt: addDays(to, 2) },
    },
    select: { amount: true, refundedAmount: true, method: true, paidAt: true },
  });

  const buckets = new Map<string, MoneyBucket>(keys.map((key) => [key, emptyMoneyBucket()]));
  const total = emptyMoneyBucket();
  const byMethod: Record<'PAY_AT_HOTEL' | 'ONLINE', MoneyBucket> = {
    PAY_AT_HOTEL: emptyMoneyBucket(),
    ONLINE: emptyMoneyBucket(),
  };

  for (const payment of payments) {
    if (!payment.paidAt) continue;
    const dayKey = hotelDayKey(payment.paidAt);
    if (dayKey < fromStr || dayKey > toStr) continue;
    const key = query.groupBy === 'day' ? dayKey : dayKey.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    addToMoneyBucket(bucket, payment.amount, payment.refundedAmount);
    addToMoneyBucket(byMethod[payment.method], payment.amount, payment.refundedAmount);
    addToMoneyBucket(total, payment.amount, payment.refundedAmount);
  }

  const series = keys.map((period) => {
    const bucket = buckets.get(period)!;
    return {
      period,
      gross: toNum(bucket.gross),
      refunds: toNum(bucket.refunds),
      net: toNum(bucket.net),
      transactions: bucket.transactions,
    };
  });

  return {
    from: fromStr,
    to: toStr,
    groupBy: query.groupBy,
    currency: hotel.currency,
    totals: {
      gross: toNum(total.gross),
      refunds: toNum(total.refunds),
      net: toNum(total.net),
      transactions: total.transactions,
      averageNet: total.transactions > 0 ? toNum(total.net.div(total.transactions)) : 0,
    },
    byMethod: {
      PAY_AT_HOTEL: {
        gross: toNum(byMethod.PAY_AT_HOTEL.gross),
        refunds: toNum(byMethod.PAY_AT_HOTEL.refunds),
        net: toNum(byMethod.PAY_AT_HOTEL.net),
        transactions: byMethod.PAY_AT_HOTEL.transactions,
      },
      ONLINE: {
        gross: toNum(byMethod.ONLINE.gross),
        refunds: toNum(byMethod.ONLINE.refunds),
        net: toNum(byMethod.ONLINE.net),
        transactions: byMethod.ONLINE.transactions,
      },
    },
    series,
  };
}

export async function getBookingsReport(query: ReportQuery) {
  const hotel = await getHotelOrThrow();
  const { from, to, fromStr, toStr } = resolveRange(query.from, query.to);
  const keys = buildBuckets(fromStr, toStr, query.groupBy);

  const bookings = await prisma.booking.findMany({
    where: {
      createdAt: { gte: addDays(from, -1), lt: addDays(to, 2) },
    },
    select: {
      id: true,
      status: true,
      totalAmount: true,
      nights: true,
      roomsCount: true,
      roomTypeId: true,
      roomTypeName: true,
      createdAt: true,
    },
  });

  const emptyBucket = () => ({ bookings: 0, cancelled: 0, roomNights: 0, value: new Decimal(0) });
  const buckets = new Map(keys.map((key) => [key, emptyBucket()]));
  const statusCounts: Record<BookingStatus, number> = {
    PENDING: 0,
    CONFIRMED: 0,
    CHECKED_IN: 0,
    CHECKED_OUT: 0,
    CANCELLED: 0,
    NO_SHOW: 0,
  };
  const roomTypeMap = new Map<string, { roomTypeId: string; roomTypeName: string; bookings: number; roomNights: number; value: Prisma.Decimal }>();
  const totals = { totalBookings: 0, netBookings: 0, cancelled: 0, roomNights: 0, value: new Decimal(0) };

  for (const booking of bookings) {
    const dayKey = hotelDayKey(booking.createdAt);
    if (dayKey < fromStr || dayKey > toStr) continue;
    const key = query.groupBy === 'day' ? dayKey : dayKey.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;

    statusCounts[booking.status] += 1;
    totals.totalBookings += 1;
    if (booking.status === 'CANCELLED' || booking.status === 'NO_SHOW') {
      bucket.cancelled += 1;
      totals.cancelled += 1;
      continue;
    }

    const roomNights = booking.nights * booking.roomsCount;
    bucket.bookings += 1;
    bucket.roomNights += roomNights;
    bucket.value = bucket.value.plus(booking.totalAmount);
    totals.netBookings += 1;
    totals.roomNights += roomNights;
    totals.value = totals.value.plus(booking.totalAmount);

    const existing = roomTypeMap.get(booking.roomTypeId) ?? {
      roomTypeId: booking.roomTypeId,
      roomTypeName: booking.roomTypeName,
      bookings: 0,
      roomNights: 0,
      value: new Decimal(0),
    };
    existing.bookings += 1;
    existing.roomNights += roomNights;
    existing.value = existing.value.plus(booking.totalAmount);
    roomTypeMap.set(booking.roomTypeId, existing);
  }

  const series = keys.map((period) => {
    const bucket = buckets.get(period)!;
    return {
      period,
      bookings: bucket.bookings,
      cancelled: bucket.cancelled,
      roomNights: bucket.roomNights,
      value: toNum(bucket.value),
    };
  });

  const byRoomType = Array.from(roomTypeMap.values())
    .sort((a, b) => b.bookings - a.bookings || b.value.comparedTo(a.value))
    .slice(0, 10)
    .map((entry) => ({
      roomTypeId: entry.roomTypeId,
      roomTypeName: entry.roomTypeName,
      bookings: entry.bookings,
      roomNights: entry.roomNights,
      value: toNum(entry.value),
    }));

  return {
    from: fromStr,
    to: toStr,
    groupBy: query.groupBy,
    currency: hotel.currency,
    totals: {
      totalBookings: totals.totalBookings,
      netBookings: totals.netBookings,
      cancelled: totals.cancelled,
      cancellationRate: totals.totalBookings > 0 ? roundPct((totals.cancelled / totals.totalBookings) * 100) : 0,
      roomNights: totals.roomNights,
      bookedValue: toNum(totals.value),
      averageBookingValue: totals.netBookings > 0 ? toNum(totals.value.div(totals.netBookings)) : 0,
    },
    byStatus: statusCounts,
    byRoomType,
    series,
  };
}

function sellableRoomWhere(): Prisma.RoomWhereInput {
  return {
    isActive: true,
    deletedAt: null,
    status: { not: 'OUT_OF_ORDER' },
    roomType: { isActive: true, deletedAt: null },
  };
}

export async function getOccupancyReport(query: ReportQuery) {
  const { from, to, fromStr, toStr } = resolveRange(query.from, query.to);
  const totalRooms = await prisma.room.count({ where: sellableRoomWhere() });
  const days: string[] = [];
  for (let cursor = from; cursor.getTime() <= to.getTime(); cursor = addDays(cursor, 1)) {
    days.push(formatDateOnly(cursor));
  }

  const holds = await prisma.bookingRoom.findMany({
    where: {
      isActive: true,
      checkInDate: { lt: addDays(to, 1) },
      checkOutDate: { gt: from },
      booking: { status: { in: OCCUPYING_STATUSES } },
    },
    select: { roomId: true, checkInDate: true, checkOutDate: true },
  });

  const occupiedByDay = new Map<string, Set<string>>(days.map((day) => [day, new Set<string>()]));
  for (const hold of holds) {
    const start = formatDateOnly(hold.checkInDate) < fromStr ? from : hold.checkInDate;
    const end = formatDateOnly(hold.checkOutDate) > toStr ? addDays(to, 1) : hold.checkOutDate;
    for (let cursor = start; cursor.getTime() < end.getTime(); cursor = addDays(cursor, 1)) {
      const key = formatDateOnly(cursor);
      occupiedByDay.get(key)?.add(hold.roomId);
    }
  }

  const daily = days.map((day) => {
    const occupiedRooms = Math.min(totalRooms, occupiedByDay.get(day)!.size);
    return {
      period: day,
      occupiedRooms,
      totalRooms,
      availableRooms: Math.max(0, totalRooms - occupiedRooms),
      occupancyRate: totalRooms > 0 ? roundPct((occupiedRooms / totalRooms) * 100) : 0,
    };
  });

  let occupiedRoomNights = 0;
  for (const entry of daily) occupiedRoomNights += entry.occupiedRooms;
  const availableRoomNights = totalRooms * days.length;

  let series: Array<Record<string, unknown>>;
  if (query.groupBy === 'month') {
    const keys = buildBuckets(fromStr, toStr, 'month');
    const monthMap = new Map<string, { occupiedRoomNights: number; availableRoomNights: number; days: number }>();
    for (const day of daily) {
      const monthKey = day.period.slice(0, 7);
      const entry = monthMap.get(monthKey) ?? { occupiedRoomNights: 0, availableRoomNights: 0, days: 0 };
      entry.occupiedRoomNights += day.occupiedRooms;
      entry.availableRoomNights += day.totalRooms;
      entry.days += 1;
      monthMap.set(monthKey, entry);
    }
    series = keys.map((period) => {
      const entry = monthMap.get(period) ?? { occupiedRoomNights: 0, availableRoomNights: 0, days: 0 };
      return {
        period,
        occupiedRoomNights: entry.occupiedRoomNights,
        availableRoomNights: entry.availableRoomNights,
        days: entry.days,
        occupancyRate: entry.availableRoomNights > 0 ? roundPct((entry.occupiedRoomNights / entry.availableRoomNights) * 100) : 0,
      };
    });
  } else {
    series = daily.map((day) => ({
      period: day.period,
      occupiedRoomNights: day.occupiedRooms,
      availableRoomNights: day.totalRooms,
      occupancyRate: day.occupancyRate,
    }));
  }

  return {
    from: fromStr,
    to: toStr,
    groupBy: query.groupBy,
    totalRooms,
    summary: {
      days: days.length,
      occupiedRoomNights,
      availableRoomNights,
      occupancyRate: availableRoomNights > 0 ? roundPct((occupiedRoomNights / availableRoomNights) * 100) : 0,
    },
    series,
  };
}

function monthKeyList(endDate: Date, count: number): string[] {
  const keys: string[] = [];
  let [year, month] = formatDateOnly(endDate).slice(0, 7).split('-').map(Number);
  for (let i = 0; i < count; i += 1) {
    keys.unshift(`${year}-${String(month).padStart(2, '0')}`);
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return keys;
}

export async function getDashboard() {
  const hotel = await getHotelOrThrow();
  const today = hotelTodayDate();
  const todayStr = formatDateOnly(today);
  const tomorrow = addDays(today, 1);

  const [
    arrivalsToday,
    departuresToday,
    inHouse,
    totalRooms,
    tonightHolds,
    pendingPayments,
    capturedAggregate,
    recentPayments,
    createdAtCandidates,
    recentBookings,
  ] = await Promise.all([
    prisma.booking.count({ where: { checkInDate: today, status: { in: ['CONFIRMED', 'CHECKED_IN'] } } }),
    prisma.booking.count({ where: { checkOutDate: today, status: { in: ['CHECKED_IN', 'CHECKED_OUT'] } } }),
    prisma.booking.count({ where: { status: 'CHECKED_IN' } }),
    prisma.room.count({ where: sellableRoomWhere() }),
    prisma.bookingRoom.findMany({
      where: {
        isActive: true,
        checkInDate: { lt: tomorrow },
        checkOutDate: { gt: today },
        booking: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
      },
      select: { roomId: true },
      distinct: ['roomId'],
    }),
    prisma.payment.aggregate({
      where: { status: { in: ['UNPAID', 'PENDING'] }, booking: { status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] } } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({ where: { status: { in: CAPTURED_PAYMENT_STATUSES } }, _sum: { amount: true, refundedAmount: true } }),
    prisma.payment.findMany({
      where: { status: { in: CAPTURED_PAYMENT_STATUSES }, paidAt: { gte: addDays(today, -1) } },
      select: { amount: true, refundedAmount: true, paidAt: true },
    }),
    prisma.booking.findMany({ where: { createdAt: { gte: addDays(today, -1), lt: addDays(today, 2) } }, select: { createdAt: true } }),
    prisma.booking.findMany({ include: bookingDetailInclude, orderBy: { createdAt: 'desc' }, take: 6 }),
  ]);

  const keys = monthKeyList(today, 12);
  const seriesMap = new Map<string, { gross: Prisma.Decimal; refunds: Prisma.Decimal }>(
    keys.map((key): [string, { gross: Prisma.Decimal; refunds: Prisma.Decimal }] => [key, { gross: new Prisma.Decimal(0), refunds: new Prisma.Decimal(0) }]),
  );
  for (const payment of recentPayments) {
    if (!payment.paidAt) continue;
    const key = hotelDayKey(payment.paidAt).slice(0, 7);
    const entry = seriesMap.get(key);
    if (!entry) continue;
    entry.gross = entry.gross.plus(payment.amount);
    entry.refunds = entry.refunds.plus(payment.refundedAmount);
  }
  const revenueSeries = keys.map((period) => {
    const entry = seriesMap.get(period)!;
    return { period, gross: toNum(entry.gross), refunds: toNum(entry.refunds), net: toNum(Decimal.max(0, entry.gross.minus(entry.refunds))) };
  });
  const monthRevenue = revenueSeries[revenueSeries.length - 1]?.net ?? 0;

  const occupiedTonight = Math.min(totalRooms, tonightHolds.length);
  const grossRevenue = toNum(capturedAggregate._sum.amount ?? 0);
  const refundsTotal = toNum(capturedAggregate._sum.refundedAmount ?? 0);
  const todayBookings = createdAtCandidates.filter((b) => hotelDayKey(b.createdAt) === todayStr).length;

  const [arrivalList, departureList] = await Promise.all([
    prisma.booking.findMany({
      where: { checkInDate: today, status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
      include: bookingDetailInclude,
      orderBy: { createdAt: 'asc' },
      take: 8,
    }),
    prisma.booking.findMany({
      where: { checkOutDate: today, status: { in: ['CHECKED_IN', 'CHECKED_OUT'] } },
      include: bookingDetailInclude,
      orderBy: { updatedAt: 'asc' },
      take: 8,
    }),
  ]);

  return {
    date: todayStr,
    currency: hotel.currency,
    stats: {
      arrivalsToday,
      departuresToday,
      inHouse,
      totalRooms,
      occupiedRoomsTonight: occupiedTonight,
      availableRoomsTonight: Math.max(0, totalRooms - occupiedTonight),
      occupancyRate: totalRooms > 0 ? roundPct((occupiedTonight / totalRooms) * 100) : 0,
      pendingPaymentsCount: pendingPayments._count._all,
      pendingPaymentsAmount: toNum(pendingPayments._sum.amount ?? 0),
      revenueGross: grossRevenue,
      refundsTotal,
      revenueNet: toNum(Decimal.max(0, new Decimal(grossRevenue).minus(refundsTotal))),
      monthRevenue,
      bookingsToday: todayBookings,
    },
    arrivals: arrivalList.map(serializeBooking),
    departures: departureList.map(serializeBooking),
    recentBookings: recentBookings.map(serializeBooking),
    revenueSeries,
  };
}
