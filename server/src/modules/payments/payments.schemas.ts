import { z } from 'zod';
import { dateOnlyString } from '../rooms/rooms.schemas';

export const paymentStatusValues = ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'] as const;

export const recordPaymentSchema = z.object({
  method: z.enum(['CASH', 'CARD_AT_HOTEL', 'BANK_TRANSFER']).default('CASH'),
  reference: z.string().trim().max(80).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
});

export const refundPaymentSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be greater than zero').max(1_000_000).optional(),
  reason: z.string().trim().max(300).optional().nullable(),
});

export const sandboxCompleteSchema = z.object({
  outcome: z.enum(['success', 'failure']).default('success'),
});

export const adminPaymentsQuerySchema = z.object({
  status: z.enum(paymentStatusValues).optional(),
  method: z.enum(['PAY_AT_HOTEL', 'ONLINE']).optional(),
  search: z.string().trim().max(120).optional(),
  from: dateOnlyString.optional(),
  to: dateOnlyString.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const paymentIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });
export const bookingIdParamSchema = z.object({ bookingId: z.string().trim().min(1).max(80) });

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;
export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;
