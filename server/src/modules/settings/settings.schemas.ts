import { z } from 'zod';

const optionalUrl = z
  .union([z.string().trim().url('Enter a valid URL').max(500), z.literal(''), z.null()])
  .optional();

const timeString = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour) format');

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(200).optional().nullable(),
  descriptionEn: z.string().trim().min(10).max(4000).optional(),
  descriptionMm: z.string().trim().max(4000).optional().nullable(),
  starRating: z.coerce.number().int().min(1).max(5).optional(),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(255).optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  address: z.string().trim().min(3).max(300).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  country: z.string().trim().min(1).max(80).optional(),
  logoUrl: optionalUrl,
  coverImageUrl: optionalUrl,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO currency code (e.g. USD)').optional(),
  checkInTime: timeString.optional(),
  checkOutTime: timeString.optional(),
  taxRatePercent: z.coerce.number().min(0).max(50).optional(),
  serviceChargePercent: z.coerce.number().min(0).max(30).optional(),
  freeCancellationHours: z.coerce.number().int().min(0).max(720).optional(),
  cancellationFeePercent: z.coerce.number().min(0).max(100).optional(),
  cancellationPolicyEn: z.string().trim().min(10).max(5000).optional(),
  cancellationPolicyMm: z.string().trim().max(5000).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
