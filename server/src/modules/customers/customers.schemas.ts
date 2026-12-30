import { z } from 'zod';

export const customersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const customerIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });

export type CustomersQuery = z.infer<typeof customersQuerySchema>;
