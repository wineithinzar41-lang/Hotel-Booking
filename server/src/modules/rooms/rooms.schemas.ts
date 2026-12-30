import { z } from 'zod';
import { isValidDateOnly } from '../../lib/dates';

export const dateOnlyString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
  .refine(isValidDateOnly, 'Enter a valid calendar date');

export const stayQuerySchema = z.object({
  checkIn: dateOnlyString,
  checkOut: dateOnlyString,
  adults: z.coerce.number().int().min(1).max(20).default(1),
  children: z.coerce.number().int().min(0).max(10).default(0),
  rooms: z.coerce.number().int().min(1).max(10).default(1),
});

export const availabilityQuerySchema = stayQuerySchema.extend({
  roomTypeId: z.string().trim().min(1).max(80).optional(),
});

export const publicRoomsQuerySchema = z
  .object({
    checkIn: dateOnlyString.optional(),
    checkOut: dateOnlyString.optional(),
    adults: z.coerce.number().int().min(1).max(20).default(1),
    children: z.coerce.number().int().min(0).max(10).default(0),
    rooms: z.coerce.number().int().min(1).max(10).default(1),
    category: z.string().trim().max(60).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    amenity: z.union([z.string(), z.array(z.string())]).optional(),
    search: z.string().trim().max(80).optional(),
    sort: z.enum(['recommended', 'price_asc', 'price_desc', 'name_asc', 'name_desc']).default('recommended'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine((data) => Boolean(data.checkIn) === Boolean(data.checkOut), {
    message: 'Both checkIn and checkOut are required together',
    path: ['checkOut'],
  });

export const calendarQuerySchema = z.object({
  from: dateOnlyString.optional(),
  days: z.coerce.number().int().min(1).max(90).default(42),
});

export const roomTypeIdParamSchema = z.object({ id: z.string().trim().min(1).max(120) });

export const roomStatusSchema = z.enum(['AVAILABLE', 'MAINTENANCE', 'CLEANING', 'OUT_OF_ORDER']);

export const createRoomTypeSchema = z.object({
  name: z.string().trim().min(2).max(80),
  nameMm: z.string().trim().max(80).optional().nullable(),
  category: z.string().trim().max(60).optional().nullable(),
  descriptionEn: z.string().trim().min(20, 'Description must be at least 20 characters').max(6000),
  descriptionMm: z.string().trim().max(6000).optional().nullable(),
  basePrice: z.coerce.number().positive('Price must be greater than zero').max(1_000_000),
  maxGuests: z.coerce.number().int().min(1).max(20),
  bedType: z.string().trim().min(2).max(80),
  sizeSqm: z.coerce.number().int().min(5).max(3000).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
  amenityIds: z.array(z.string().min(1)).max(50).optional(),
});

export const updateRoomTypeSchema = createRoomTypeSchema.partial();

export const createRoomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(20),
  roomTypeId: z.string().trim().min(1).max(80),
  floor: z.coerce.number().int().min(0).max(200).optional(),
  status: roomStatusSchema.optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateRoomSchema = createRoomSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const adminRoomsQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  roomTypeId: z.string().trim().max(80).optional(),
  status: roomStatusSchema.optional(),
  archived: z.enum(['active', 'archived', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createAmenitySchema = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens').max(60),
  name: z.string().trim().min(2).max(80),
  nameMm: z.string().trim().max(80).optional().nullable(),
  icon: z.string().trim().max(40).optional(),
});

export const updateAmenitySchema = createAmenitySchema.partial();

export const addImageSchema = z.object({
  url: z.string().trim().url('Enter a valid image URL').max(2000),
  altEn: z.string().trim().max(160).optional().nullable(),
  altMm: z.string().trim().max(160).optional().nullable(),
  isPrimary: z.boolean().optional(),
});

export const updateImageSchema = z.object({
  altEn: z.string().trim().max(160).optional().nullable(),
  altMm: z.string().trim().max(160).optional().nullable(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});

export const idParamSchema = z.object({ id: z.string().trim().min(1).max(80) });
export const imageIdParamSchema = z.object({ id: z.string().trim().min(1).max(80), imageId: z.string().trim().min(1).max(80) });

export const uploadQuerySchema = z.object({
  folder: z.enum(['rooms', 'hotel']).default('rooms'),
});

export const publicRoomDetailQuerySchema = z
  .object({
    checkIn: dateOnlyString.optional(),
    checkOut: dateOnlyString.optional(),
    adults: z.coerce.number().int().min(1).max(20).default(2),
    children: z.coerce.number().int().min(0).max(10).default(0),
    rooms: z.coerce.number().int().min(1).max(10).default(1),
  })
  .refine((data) => Boolean(data.checkIn) === Boolean(data.checkOut), {
    message: 'Both checkIn and checkOut are required together',
    path: ['checkOut'],
  });
