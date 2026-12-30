import type { z } from 'zod';
import { asyncHandler, created, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { getValidatedQuery, validate } from '../../middleware/validate';
import * as staffService from './staff.service';
import {
  createStaffSchema,
  resetStaffPasswordSchema,
  setStaffPermissionOverridesSchema,
  staffActiveSchema,
  staffIdParamSchema,
  staffQuerySchema,
  updateStaffSchema,
} from './staff.schemas';

type StaffQuery = z.infer<typeof staffQuerySchema>;

export const list = [
  authenticate,
  requirePermission('staff.view'),
  validate(staffQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await staffService.listStaff(getValidatedQuery<StaffQuery>(req));
    ok(res, result.items, result.meta);
  }),
];

export const getOne = [
  authenticate,
  requirePermission('staff.view'),
  validate(staffIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await staffService.getStaff(req.params.id))),
];

export const create = [
  authenticate,
  requirePermission('staff.create'),
  validate(createStaffSchema),
  asyncHandler(async (req, res) => created(res, await staffService.createStaff(req.body, req.auth!, req))),
];

export const update = [
  authenticate,
  requirePermission('staff.update'),
  validate(staffIdParamSchema, 'params'),
  validate(updateStaffSchema),
  asyncHandler(async (req, res) => ok(res, await staffService.updateStaff(req.params.id, req.body, req.auth!, req))),
];

export const setActive = [
  authenticate,
  requirePermission('staff.disable'),
  validate(staffIdParamSchema, 'params'),
  validate(staffActiveSchema),
  asyncHandler(async (req, res) => ok(res, await staffService.setStaffActive(req.params.id, req.body.isActive, req.auth!, req))),
];

export const resetPassword = [
  authenticate,
  requirePermission('staff.disable'),
  validate(staffIdParamSchema, 'params'),
  validate(resetStaffPasswordSchema),
  asyncHandler(async (req, res) => ok(res, await staffService.resetStaffPassword(req.params.id, req.body, req.auth!, req))),
];

export const revokeSessions = [
  authenticate,
  requirePermission('staff.disable'),
  validate(staffIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await staffService.revokeStaffSessions(req.params.id, req.auth!, req))),
];

export const setPermissions = [
  authenticate,
  requirePermission('permissions.manage'),
  validate(staffIdParamSchema, 'params'),
  validate(setStaffPermissionOverridesSchema),
  asyncHandler(async (req, res) => ok(res, await staffService.setPermissionOverrides(req.params.id, req.body.overrides, req.auth!, req))),
];

export const remove = [
  authenticate,
  requirePermission('staff.disable'),
  validate(staffIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await staffService.deleteStaff(req.params.id, req.auth!, req))),
];
