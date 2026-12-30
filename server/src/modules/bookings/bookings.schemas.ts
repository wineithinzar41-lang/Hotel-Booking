import { z } from 'zod';
import { dateOnlyString } from '../rooms/rooms.schemas';

export const bookingStatusSchema = z.enum(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);
export const paymentStatusSchema = z.enum(['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']);

const guestSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
  phone: z.string().trim().min(5, 'Enter a valid phone number').max(30),
  country: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createBookingSchema = z.object({
  roomTypeId: z.string().trim().min(1).max(80),
  checkIn: dateOnlyString,
  checkOut: dateOnlyString,
  adults: z.coerce.number().int().min(1, 'At least one adult is required').max(20),
  children: z.coerce.number().int().min(0).max(10).default(0),
  rooms: z.coerce.number().int().min(1).max(5).default(1),
  specialRequests: z.string().trim().max(1000).optional().nullable(),
  paymentMethod: z.enum(['PAY_AT_HOTEL', 'ONLINE']),
  guest: guestSchema,
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
});

export const myBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const adminBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
  paymentStatus: paymentStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
  checkInFrom: dateOnlyString.optional(),
  checkInTo: dateOnlyString.optional(),
  sort: z.enum(['createdAt_desc', 'createdAt_asc', 'checkIn_asc', 'checkIn_desc']).default('createdAt_desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const bookingIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;
export type MyBookingsQuery = z.infer<typeof myBookingsQuerySchema>;
