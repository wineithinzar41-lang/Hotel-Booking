import { z } from 'zod';

export const reviewsQuerySchema = z.object({
  roomTypeId: z.string().trim().max(80).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(6),
});

export const createReviewSchema = z.object({
  bookingId: z.string().trim().min(1).max(80),
  rating: z.coerce.number().int().min(1, 'Rating is required').max(5),
  title: z.string().trim().max(100).optional().nullable(),
  comment: z.string().trim().min(10, 'Please share at least 10 characters').max(2000),
});

export const reviewIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });

export type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
