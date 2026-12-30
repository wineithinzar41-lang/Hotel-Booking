import type { z } from 'zod';
import { asyncHandler, created, ok } from '../../lib/http';
import { authenticate, requireUserType } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as reviewsService from './reviews.service';
import { createReviewSchema, reviewsQuerySchema } from './reviews.schemas';

type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;

export const list = [
  validate(reviewsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await reviewsService.listReviews(getValidatedQuery<ReviewsQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const eligible = [
  authenticate,
  requireUserType('CUSTOMER'),
  asyncHandler(async (req, res) => ok(res, await reviewsService.listEligibleBookings(req.auth!.userId))),
];

export const create = [
  authenticate,
  requireUserType('CUSTOMER'),
  validate(createReviewSchema),
  asyncHandler(async (req, res) => created(res, await reviewsService.createReview(req.body, req.auth!))),
];
