import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as bookingsService from './bookings.service';
import { adminBookingsQuerySchema, bookingIdParamSchema, cancelBookingSchema } from './bookings.schemas';

type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

export const list = [
  authenticate,
  requirePermission('bookings.view'),
  validate(adminBookingsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await bookingsService.listAdminBookings(getValidatedQuery<AdminBookingsQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const getOne = [
  authenticate,
  requirePermission('bookings.view'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.getBookingForStaff(req.params.id))),
];

export const confirm = [
  authenticate,
  requirePermission('bookings.update'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.confirmBooking(req.params.id, req))),
];

export const checkIn = [
  authenticate,
  requirePermission('bookings.update'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.checkInBooking(req.params.id, req))),
];

export const checkOut = [
  authenticate,
  requirePermission('bookings.update'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.checkOutBooking(req.params.id, req))),
];

export const cancel = [
  authenticate,
  requirePermission('bookings.cancel'),
  validate(bookingIdParamSchema, 'params'),
  validate(cancelBookingSchema),
  asyncHandler(async (req, res) => ok(res, await bookingsService.cancelBooking(req.params.id, req.auth!, req.body, req))),
];

export const noShow = [
  authenticate,
  requirePermission('bookings.cancel'),
  validate(bookingIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await bookingsService.noShowBooking(req.params.id, req))),
];
