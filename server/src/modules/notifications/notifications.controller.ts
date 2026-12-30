import type { z } from 'zod';
import { asyncHandler, ok } from '../../lib/http';
import { authenticate } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as notificationsService from './notifications.service';
import { notificationIdParamSchema, notificationsQuerySchema } from './notifications.schemas';

type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export const listMine = [
  authenticate,
  validate(notificationsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    ok(res, await notificationsService.listMyNotifications(req.auth!.userId, getValidatedQuery<NotificationsQuery>(req)));
  }),
];

export const markRead = [
  authenticate,
  validate(notificationIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await notificationsService.markRead(req.auth!.userId, req.params.id))),
];

export const markAllRead = [
  authenticate,
  asyncHandler(async (req, res) => ok(res, await notificationsService.markAllRead(req.auth!.userId))),
];
