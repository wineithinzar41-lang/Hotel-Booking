import { z } from 'zod';
import { dateOnlyString } from '../rooms/rooms.schemas';

export const reportQuerySchema = z.object({
  from: dateOnlyString.optional(),
  to: dateOnlyString.optional(),
  groupBy: z.enum(['day', 'month']).default('day'),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
