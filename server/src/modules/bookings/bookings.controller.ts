import type { z } from 'zod';
import { asyncHandler, created, ok } from '../../lib/http';
import { authenticate, requireUserType } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as bookingsService from './bookings.service';
import {
  bookingIdParamSchema,
  cancelBookingSchema,
  createBookingSchema,
  myBookingsQuerySchema,
} from './bookings.schemas';

type MyBookingsQuery = z.infer<typeof myBookingsQuerySchema>;

export const create = [
  authenticate,
  requireUserType('CUSTOMER'),
  validate(createBookingSchema),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const booking = await bookingsService.createBooking(
      { id: auth.userId, email: auth.email, firstName: auth.firstName, lastName: auth.lastName },
      req.body,
      req,
    );
    created(res, booking);
  }),
];

export const listMine = [
  authenticate,
  validate(myBookingsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = getValidatedQuery<MyBookingsQuery>(req);
    const result = await bookingsService.listMyBookings(req.auth!.userId, query);
    ok(res, result.items, result.meta);
  }),
];

export const getOne = [
  authenticate,
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.getBookingForAuth(req.params.id, req.auth!))),
];

export const cancel = [
  authenticate,
  validate(bookingIdParamSchema, 'params'),
  validate(cancelBookingSchema),
  asyncHandler(async (req, res) => ok(res, await bookingsService.cancelBooking(req.params.id, req.auth!, req.body, req))),
];
