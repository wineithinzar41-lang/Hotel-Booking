import { z } from 'zod';

export const notificationsQuerySchema = z.object({
  unread: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const notificationIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });

export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;
