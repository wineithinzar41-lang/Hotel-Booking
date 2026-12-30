import { asyncHandler, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as settingsService from './settings.service';
import { updateSettingsSchema } from './settings.schemas';

export const getPublic = [asyncHandler(async (_req, res) => ok(res, await settingsService.getPublicSettings()))];

export const getAdmin = [
  authenticate,
  requirePermission('settings.view', 'settings.manage'),
  asyncHandler(async (_req, res) => ok(res, await settingsService.getAdminSettings())),
];

export const update = [
  authenticate,
  requirePermission('settings.manage'),
  validate(updateSettingsSchema),
  asyncHandler(async (req, res) => ok(res, await settingsService.updateSettings(req.body, req))),
];
