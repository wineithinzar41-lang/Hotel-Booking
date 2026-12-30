import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict } from '../../lib/errors';
import { formatDateOnly } from '../../lib/dates';
import { paginationMeta } from '../../lib/http';
import { writeAuditLog } from '../../lib/audit';
import { notifyStaff } from '../../lib/notifications';
import type { RequestAuth } from '../../types/express';
import type { CreateReviewInput, ReviewsQuery } from './reviews.schemas';

export const reviewInclude = {
  customer: { select: { firstName: true, lastName: true, email: true } },
  roomType: { select: { id: true, name: true, nameMm: true, slug: true } },
} satisfies Prisma.ReviewInclude;

type ReviewWithRelations = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;

export function serializeReview(review: ReviewWithRelations) {
  return {
    id: review.id,
    rating: review.rating,
    title: review.title,
    comment: review.comment,
    createdAt: review.createdAt,
    guestName: `${review.customer.firstName} ${review.customer.lastName.slice(0, 1).toUpperCase()}.`.trim(),
    roomType: review.roomType,
  };
}

export async function getReviewSummary(roomTypeId?: string) {
  const where: Prisma.ReviewWhereInput = { isPublished: true, ...(roomTypeId ? { roomTypeId } : {}) };
  const grouped = await prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } });
  const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  let total = 0;
  let sum = 0;
  for (const row of grouped) {
    distribution[String(row.rating)] = row._count._all;
    total += row._count._all;
    sum += row.rating * row._count._all;
  }
  return {
    totalReviews: total,
    averageRating: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
    distribution,
  };
}

export async function listReviews(query: ReviewsQuery) {
  const page = Math.max(1, query.page);
  const limit = Math.min(50, Math.max(1, query.limit));
  const where: Prisma.ReviewWhereInput = {
    isPublished: true,
    ...(query.roomTypeId ? { roomTypeId: query.roomTypeId } : {}),
    ...(query.rating ? { rating: query.rating } : {}),
  };
  const [total, reviews, summary] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: reviewInclude,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    getReviewSummary(query.roomTypeId),
  ]);
  return { items: reviews.map(serializeReview), meta: { ...paginationMeta(page, limit, total), summary } };
}

export async function listEligibleBookings(customerId: string) {
  const bookings = await prisma.booking.findMany({
    where: { customerId, status: 'CHECKED_OUT', review: { is: null } },
    select: { id: true, reference: true, roomTypeId: true, roomTypeName: true, checkInDate: true, checkOutDate: true },
    orderBy: { checkOutDate: 'desc' },
  });
  return bookings.map((booking) => ({
    bookingId: booking.id,
    reference: booking.reference,
    roomTypeId: booking.roomTypeId,
    roomTypeName: booking.roomTypeName,
    checkInDate: formatDateOnly(booking.checkInDate),
    checkOutDate: formatDateOnly(booking.checkOutDate),
  }));
}

export async function createReview(input: CreateReviewInput, actor: RequestAuth) {
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, customerId: actor.userId },
    include: { review: { select: { id: true } } },
  });
  if (!booking) throw badRequest('Booking not found for your account', { bookingId: input.bookingId }, 'BOOKING_NOT_FOUND');
  if (booking.status !== 'CHECKED_OUT') {
    throw badRequest('You can leave a review once your stay is complete', undefined, 'BOOKING_NOT_COMPLETED');
  }
  if (booking.review) throw conflict('You have already reviewed this stay', 'ALREADY_REVIEWED');

  const review = await prisma.review.create({
    data: {
      customerId: actor.userId,
      bookingId: booking.id,
      roomTypeId: booking.roomTypeId,
      rating: input.rating,
      title: input.title || null,
      comment: input.comment,
      isPublished: true,
    },
    include: reviewInclude,
  });

  await writeAuditLog({
    actor,
    action: 'review.create',
    resourceType: 'Review',
    resourceId: review.id,
    summary: `New ${review.rating}-star review for ${booking.roomTypeName} (${booking.reference})`,
    after: { bookingId: booking.id, rating: review.rating, title: review.title },
  });
  await notifyStaff({
    type: 'REVIEW_NEW',
    title: 'New guest review',
    message: `${actor.firstName} ${actor.lastName} rated ${booking.roomTypeName} ${review.rating}/5.`,
    link: '/admin/reviews',
  });
  return serializeReview(review);
}
