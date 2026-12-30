import { asyncHandler, created, ok } from '../../lib/http';
import { authenticate, requirePermission } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as rbacService from './rbac.service';
import { createRoleSchema, roleIdParamSchema, setRolePermissionsSchema, updateRoleSchema } from './rbac.schemas';

export const listPermissions = [
  authenticate,
  requirePermission('roles.manage', 'permissions.manage', 'staff.view', 'staff.update'),
  asyncHandler(async (_req, res) => ok(res, await rbacService.listPermissions())),
];

export const listRoles = [
  authenticate,
  requirePermission('roles.manage', 'staff.view', 'staff.create', 'staff.update'),
  asyncHandler(async (_req, res) => ok(res, await rbacService.listRoles())),
];

export const getRole = [
  authenticate,
  requirePermission('roles.manage', 'staff.view'),
  validate(roleIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await rbacService.getRole(req.params.id))),
];

export const createRole = [
  authenticate,
  requirePermission('roles.manage'),
  validate(createRoleSchema),
  asyncHandler(async (req, res) => created(res, await rbacService.createRole(req.body, req.auth!, req))),
];

export const updateRole = [
  authenticate,
  requirePermission('roles.manage'),
  validate(roleIdParamSchema, 'params'),
  validate(updateRoleSchema),
  asyncHandler(async (req, res) => ok(res, await rbacService.updateRole(req.params.id, req.body, req))),
];

export const setRolePermissions = [
  authenticate,
  requirePermission('roles.manage'),
  validate(roleIdParamSchema, 'params'),
  validate(setRolePermissionsSchema),
  asyncHandler(async (req, res) => ok(res, await rbacService.setRolePermissions(req.params.id, req.body.permissionKeys, req.auth!, req))),
];

export const deleteRole = [
  authenticate,
  requirePermission('roles.manage'),
  validate(roleIdParamSchema, 'params'),
  asyncHandler(async (req, res) => ok(res, await rbacService.deleteRole(req.params.id, req))),
];
