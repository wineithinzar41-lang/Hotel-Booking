import { z } from 'zod';
import { dateOnlyString } from '../rooms/rooms.schemas';

export const auditLogsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  action: z.string().trim().max(120).optional(),
  resourceType: z.string().trim().max(80).optional(),
  actorId: z.string().trim().max(80).optional(),
  from: dateOnlyString.optional(),
  to: dateOnlyString.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;
