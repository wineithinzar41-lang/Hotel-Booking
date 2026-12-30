import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { addDays, formatDateOnly, hotelTodayDate, nightsBetween, parseDateOnly } from '../../lib/dates';
import { decimalToNumber, round2 } from '../../lib/money';
import { calculateBookingPrice, serializeBreakdown } from '../bookings/pricing';

export const roomTypePublicInclude = {
  images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
  amenities: { include: { amenity: true } },
} satisfies Prisma.RoomTypeInclude;

export type RoomTypePublic = Prisma.RoomTypeGetPayload<{ include: typeof roomTypePublicInclude }>;

export interface StayRange {
  checkIn: Date;
  checkOut: Date;
  nights: number;
}

/** Validates a stay range using the hotel calendar (check-in inclusive, check-out exclusive). */
export function validateStayDates(checkInStr: string, checkOutStr: string): StayRange {
  let checkIn: Date;
  let checkOut: Date;
  try {
    checkIn = parseDateOnly(checkInStr);
    checkOut = parseDateOnly(checkOutStr);
  } catch {
    throw badRequest('Invalid date. Use YYYY-MM-DD format.', undefined, 'INVALID_DATE');
  }
  const today = hotelTodayDate();
  if (checkIn.getTime() < today.getTime()) {
    throw badRequest('Check-in date cannot be in the past', undefined, 'CHECKIN_IN_PAST');
  }
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) throw badRequest('Check-out date must be after check-in date', undefined, 'INVALID_DATE_RANGE');
  if (nights > 30) throw badRequest('Online bookings are limited to 30 nights. Please contact the hotel for longer stays.', undefined, 'STAY_TOO_LONG');
  return { checkIn, checkOut, nights };
}

export async function getHotelOrThrow() {
  const hotel = await prisma.hotel.findFirst();
  if (!hotel) throw notFound('Hotel settings have not been configured', 'HOTEL_NOT_CONFIGURED');
  return hotel;
}

/** Rooms that are physically bookable: active, not archived, status AVAILABLE. */
export function bookableRoomWhere(roomTypeId?: string): Prisma.RoomWhereInput {
  return {
    isActive: true,
    deletedAt: null,
    status: 'AVAILABLE',
    ...(roomTypeId ? { roomTypeId } : {}),
  };
}

export function overlapWhere(checkIn: Date, checkOut: Date): Prisma.BookingRoomWhereInput {
  return { isActive: true, checkInDate: { lt: checkOut }, checkOutDate: { gt: checkIn } };
}

export async function getBookableRoomCounts(roomTypeIds: string[]): Promise<Map<string, number>> {
  if (roomTypeIds.length === 0) return new Map();
  const grouped = await prisma.room.groupBy({
    by: ['roomTypeId'],
    where: { ...bookableRoomWhere(), roomTypeId: { in: roomTypeIds } },
    _count: { _all: true },
  });
  return new Map(grouped.map((g) => [g.roomTypeId, g._count._all]));
}

/** distinct rooms with an active hold overlapping [checkIn, checkOut), per room type. */
export async function getBookedRoomCounts(roomTypeIds: string[], checkIn: Date, checkOut: Date): Promise<Map<string, number>> {
  if (roomTypeIds.length === 0) return new Map();
  const holds = await prisma.bookingRoom.findMany({
    where: { ...overlapWhere(checkIn, checkOut), roomTypeId: { in: roomTypeIds } },
    select: { roomId: true, roomTypeId: true },
    distinct: ['roomId', 'roomTypeId'],
  });
  const counts = new Map<string, number>();
  for (const hold of holds) counts.set(hold.roomTypeId, (counts.get(hold.roomTypeId) ?? 0) + 1);
  return counts;
}

interface RatingSummary {
  average: number | null;
  count: number;
}

export async function getRatingSummaries(roomTypeIds: string[]): Promise<Map<string, RatingSummary>> {
  if (roomTypeIds.length === 0) return new Map();
  const grouped = await prisma.review.groupBy({
    by: ['roomTypeId'],
    where: { roomTypeId: { in: roomTypeIds }, isPublished: true },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return new Map(
    grouped.map((g) => [
      g.roomTypeId,
      { average: g._avg.rating !== null ? Number(g._avg.rating.toFixed(2)) : null, count: g._count._all },
    ]),
  );
}

export function serializePublicRoomType(
  rt: RoomTypePublic,
  extras: {
    bookableRooms: number;
    availableRooms: number | null;
    price: ReturnType<typeof calculateBookingPrice> | null;
    rating: RatingSummary;
  },
) {
  return {
    id: rt.id,
    name: rt.name,
    nameMm: rt.nameMm,
    slug: rt.slug,
    category: rt.category,
    descriptionEn: rt.descriptionEn,
    descriptionMm: rt.descriptionMm,
    basePrice: rt.basePrice.toFixed(2),
    maxGuests: rt.maxGuests,
    bedType: rt.bedType,
    sizeSqm: rt.sizeSqm,
    sortOrder: rt.sortOrder,
    isActive: rt.isActive,
    images: rt.images.map((img) => ({
      id: img.id,
      url: img.url,
      altEn: img.altEn,
      altMm: img.altMm,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    amenities: rt.amenities.map((ra) => ({
      id: ra.amenity.id,
      key: ra.amenity.key,
      name: ra.amenity.name,
      nameMm: ra.amenity.nameMm,
      icon: ra.amenity.icon,
    })),
    bookableRooms: extras.bookableRooms,
    availableRooms: extras.availableRooms,
    price: extras.price ? serializeBreakdown(extras.price) : null,
    rating: extras.rating,
  };
}

export interface PublicRoomsQuery {
  checkIn?: string;
  checkOut?: string;
  adults: number;
  children: number;
  rooms: number;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  amenity?: string | string[];
  search?: string;
  sort: 'recommended' | 'price_asc' | 'price_desc' | 'name_asc' | 'name_desc';
  page: number;
  limit: number;
}

export async function listPublicRoomTypes(query: PublicRoomsQuery) {
  const range = query.checkIn && query.checkOut ? validateStayDates(query.checkIn, query.checkOut) : null;
  const totalGuests = query.adults + query.children;
  const hotel = await getHotelOrThrow();

  const amenityKeys = query.amenity ? (Array.isArray(query.amenity) ? query.amenity : [query.amenity]) : [];
  const where: Prisma.RoomTypeWhereInput = {
    isActive: true,
    deletedAt: null,
    ...(query.category ? { category: query.category } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { descriptionEn: { contains: query.search, mode: 'insensitive' } },
            { category: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(query.minPrice !== undefined || query.maxPrice !== undefined
      ? {
          basePrice: {
            ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
            ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
          },
        }
      : {}),
    ...(amenityKeys.length > 0 ? { amenities: { some: { amenity: { key: { in: amenityKeys } } } } } : {}),
  };

  const roomTypes = await prisma.roomType.findMany({ where, include: roomTypePublicInclude });
  const ids = roomTypes.map((rt) => rt.id);
  const [bookable, booked, ratings] = await Promise.all([
    getBookableRoomCounts(ids),
    range ? getBookedRoomCounts(ids, range.checkIn, range.checkOut) : Promise.resolve(new Map<string, number>()),
    getRatingSummaries(ids),
  ]);

  let items = roomTypes.map((rt) => {
    const bookableRooms = bookable.get(rt.id) ?? 0;
    const availableRooms = range ? Math.max(0, bookableRooms - (booked.get(rt.id) ?? 0)) : null;
    const price = range
      ? calculateBookingPrice({
          basePrice: rt.basePrice,
          nights: range.nights,
          rooms: query.rooms,
          taxRatePercent: hotel.taxRatePercent,
          serviceChargePercent: hotel.serviceChargePercent,
        })
      : null;
    return { rt, bookableRooms, availableRooms, price, rating: ratings.get(rt.id) ?? { average: null, count: 0 } };
  });

  if (range) {
    items = items.filter(
      (item) => (item.availableRooms ?? 0) >= query.rooms && item.rt.maxGuests * query.rooms >= totalGuests,
    );
  }

  const sorters: Record<PublicRoomsQuery['sort'], (a: (typeof items)[number], b: (typeof items)[number]) => number> = {
    recommended: (a, b) => a.rt.sortOrder - b.rt.sortOrder || a.rt.name.localeCompare(b.rt.name),
    price_asc: (a, b) => a.rt.basePrice.comparedTo(b.rt.basePrice),
    price_desc: (a, b) => b.rt.basePrice.comparedTo(a.rt.basePrice),
    name_asc: (a, b) => a.rt.name.localeCompare(b.rt.name),
    name_desc: (a, b) => b.rt.name.localeCompare(a.rt.name),
  };
  items.sort(sorters[query.sort]);

  const total = items.length;
  const skip = (query.page - 1) * query.limit;
  const paged = items.slice(skip, skip + query.limit);

  return {
    items: paged.map((item) =>
      serializePublicRoomType(item.rt, {
        bookableRooms: item.bookableRooms,
        availableRooms: item.availableRooms,
        price: item.price,
        rating: item.rating,
      }),
    ),
    range: range ? { checkIn: formatDateOnly(range.checkIn), checkOut: formatDateOnly(range.checkOut), nights: range.nights } : null,
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getPublicRoomType(idOrSlug: string, stay?: { checkIn: string; checkOut: string; rooms: number; adults: number; children: number }) {
  const range = stay ? validateStayDates(stay.checkIn, stay.checkOut) : null;
  const hotel = await getHotelOrThrow();
  const rt = await prisma.roomType.findFirst({
    where: { AND: [{ isActive: true, deletedAt: null }, { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }] },
    include: roomTypePublicInclude,
  });
  if (!rt) throw notFound('Room not found', 'ROOM_NOT_FOUND');

  const [bookableMap, bookedMap, ratingMap] = await Promise.all([
    getBookableRoomCounts([rt.id]),
    range ? getBookedRoomCounts([rt.id], range.checkIn, range.checkOut) : Promise.resolve(new Map<string, number>()),
    getRatingSummaries([rt.id]),
  ]);
  const bookableRooms = bookableMap.get(rt.id) ?? 0;
  const availableRooms = range ? Math.max(0, bookableRooms - (bookedMap.get(rt.id) ?? 0)) : null;
  const roomsRequested = stay?.rooms ?? 1;
  const price = range
    ? calculateBookingPrice({
        basePrice: rt.basePrice,
        nights: range.nights,
        rooms: roomsRequested,
        taxRatePercent: hotel.taxRatePercent,
        serviceChargePercent: hotel.serviceChargePercent,
      })
    : null;

  const reviews = await prisma.review.findMany({
    where: { roomTypeId: rt.id, isPublished: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
    include: { customer: { select: { firstName: true, lastName: true } } },
  });

  const capacitySufficient = stay ? rt.maxGuests * roomsRequested >= stay.adults + stay.children : null;

  return {
    ...serializePublicRoomType(rt, {
      bookableRooms,
      availableRooms,
      price,
      rating: ratingMap.get(rt.id) ?? { average: null, count: 0 },
    }),
    capacitySufficient,
    reviews: reviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      title: review.title,
      comment: review.comment,
      createdAt: review.createdAt,
      guestName: `${review.customer.firstName} ${review.customer.lastName.charAt(0)}.`,
    })),
  };
}

export async function getAvailability(query: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
  roomTypeId?: string;
}) {
  const range = validateStayDates(query.checkIn, query.checkOut);
  const hotel = await getHotelOrThrow();
  const totalGuests = query.adults + query.children;

  const roomTypes = await prisma.roomType.findMany({
    where: { isActive: true, deletedAt: null, ...(query.roomTypeId ? { OR: [{ id: query.roomTypeId }, { slug: query.roomTypeId }] } : {}) },
    include: roomTypePublicInclude,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  const ids = roomTypes.map((rt) => rt.id);
  const [bookable, booked, ratings] = await Promise.all([
    getBookableRoomCounts(ids),
    getBookedRoomCounts(ids, range.checkIn, range.checkOut),
    getRatingSummaries(ids),
  ]);

  const results = roomTypes.map((rt) => {
    const bookableRooms = bookable.get(rt.id) ?? 0;
    const availableRooms = Math.max(0, bookableRooms - (booked.get(rt.id) ?? 0));
    const price = calculateBookingPrice({
      basePrice: rt.basePrice,
      nights: range.nights,
      rooms: query.rooms,
      taxRatePercent: hotel.taxRatePercent,
      serviceChargePercent: hotel.serviceChargePercent,
    });
    return {
      ...serializePublicRoomType(rt, { bookableRooms, availableRooms, price, rating: ratings.get(rt.id) ?? { average: null, count: 0 } }),
      capacitySufficient: rt.maxGuests * query.rooms >= totalGuests,
      canBook: availableRooms >= query.rooms && rt.maxGuests * query.rooms >= totalGuests,
    };
  });

  if (query.roomTypeId && results.length === 0) throw notFound('Room not found', 'ROOM_NOT_FOUND');

  return {
    checkIn: formatDateOnly(range.checkIn),
    checkOut: formatDateOnly(range.checkOut),
    nights: range.nights,
    adults: query.adults,
    children: query.children,
    rooms: query.rooms,
    results,
  };
}

export async function getAvailabilityCalendar(roomTypeId: string, fromStr: string | undefined, days: number) {
  const rt = await prisma.roomType.findFirst({ where: { AND: [{ isActive: true, deletedAt: null }, { OR: [{ id: roomTypeId }, { slug: roomTypeId }] }] } });
  if (!rt) throw notFound('Room not found', 'ROOM_NOT_FOUND');

  const today = hotelTodayDate();
  let from = fromStr ? parseDateOnly(fromStr) : today;
  if (from.getTime() < today.getTime()) from = today;
  const toExclusive = addDays(from, days);

  const rooms = await prisma.room.findMany({ where: bookableRoomWhere(rt.id), select: { id: true } });
  const roomIds = rooms.map((r) => r.id);
  const holds = roomIds.length
    ? await prisma.bookingRoom.findMany({
        where: { isActive: true, roomId: { in: roomIds }, checkInDate: { lt: toExclusive }, checkOutDate: { gt: from } },
        select: { roomId: true, checkInDate: true, checkOutDate: true },
      })
    : [];

  const calendar: Array<{ date: string; availableRooms: number; isToday: boolean }> = [];
  for (let i = 0; i < days; i += 1) {
    const day = addDays(from, i);
    const nextDay = addDays(day, 1);
    const busyRoomIds = new Set(
      holds.filter((h) => h.checkInDate < nextDay && h.checkOutDate > day).map((h) => h.roomId),
    );
    calendar.push({
      date: formatDateOnly(day),
      availableRooms: Math.max(0, roomIds.length - busyRoomIds.size),
      isToday: day.getTime() === today.getTime(),
    });
  }

  return {
    roomTypeId: rt.id,
    from: formatDateOnly(from),
    days,
    basePrice: rt.basePrice.toFixed(2),
    bookableRooms: roomIds.length,
    calendar,
  };
}

export async function listAmenities() {
  const amenities = await prisma.amenity.findMany({ orderBy: { name: 'asc' } });
  return amenities.map((a) => ({ id: a.id, key: a.key, name: a.name, nameMm: a.nameMm, icon: a.icon }));
}

export function roomTypeBasePriceNumber(rt: { basePrice: Prisma.Decimal }): number {
  return decimalToNumber(round2(rt.basePrice));
}
