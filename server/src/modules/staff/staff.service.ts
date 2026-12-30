import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { writeAuditLog } from '../../lib/audit';
import { generateTemporaryPassword, hashPassword } from '../../lib/security';
import { paginationMeta } from '../../lib/http';
import { computeEffectiveAccess, userWithAccessInclude, type UserWithAccess } from '../../middleware/auth';
import type { RequestAuth } from '../../types/express';
import { assertCanAssignRoles, assertCanGrantPermissions, type RoleForAssignment } from '../rbac/rbac.service';
import type { CreateStaffInput, StaffPermissionOverrideInput, StaffQuery, UpdateStaffInput } from './staff.schemas';

export function serializeStaff(user: UserWithAccess) {
  const access = computeEffectiveAccess(user);
  const activeRoles = user.roles.filter((ur) => !ur.role.deletedAt).map((ur) => ur.role);
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    jobTitle: user.jobTitle,
    userType: user.userType,
    isActive: user.isActive,
    isOwner: access.isOwner,
    roles: activeRoles.map((role) => ({ id: role.id, name: role.name, isProtected: role.isProtected, isSystem: role.isSystem })),
    roleIds: activeRoles.map((role) => role.id),
    permissionOverrides: user.permissionOverrides.map((o) => ({ permissionKey: o.permission.key, effect: o.effect })),
    effectivePermissions: Array.from(access.permissions).sort(),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

const staffWhereBase: Prisma.UserWhereInput = { userType: 'STAFF', deletedAt: null };

async function findStaffOrThrow(id: string): Promise<UserWithAccess> {
  const staff = await prisma.user.findFirst({ where: { id, ...staffWhereBase }, include: userWithAccessInclude });
  if (!staff) throw notFound('Staff member not found', 'STAFF_NOT_FOUND');
  return staff;
}

function isOwnerUser(user: UserWithAccess): boolean {
  return user.roles.some((ur) => !ur.role.deletedAt && ur.role.isProtected);
}

const roleForAssignmentInclude = {
  permissions: { include: { permission: { select: { key: true } } } },
} satisfies Prisma.RoleInclude;

async function resolveAssignableRoles(actor: RequestAuth, roleIds: string[]): Promise<RoleForAssignment[]> {
  const uniqueIds = Array.from(new Set(roleIds));
  const roles = await prisma.role.findMany({ where: { id: { in: uniqueIds }, deletedAt: null }, include: roleForAssignmentInclude });
  if (roles.length !== uniqueIds.length) {
    const found = new Set(roles.map((r) => r.id));
    throw badRequest('One or more selected roles do not exist', { unknownRoleIds: uniqueIds.filter((id) => !found.has(id)) }, 'UNKNOWN_ROLE');
  }
  assertCanAssignRoles(actor, roles);
  return roles;
}

export async function listStaff(query: StaffQuery) {
  const where: Prisma.UserWhereInput = {
    ...staffWhereBase,
    ...(query.status === 'active' ? { isActive: true } : query.status === 'inactive' ? { isActive: false } : {}),
    ...(query.roleId ? { roles: { some: { roleId: query.roleId } } } : {}),
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            { jobTitle: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const [total, staff] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: userWithAccessInclude,
      orderBy: [{ createdAt: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items: staff.map(serializeStaff), meta: paginationMeta(page, limit, total) };
}

export async function getStaff(id: string) {
  return serializeStaff(await findStaffOrThrow(id));
}

export async function createStaff(input: CreateStaffInput, actor: RequestAuth, req: Request) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');

  const roles = await resolveAssignableRoles(actor, input.roleIds);
  const generated = !input.password;
  const password = input.password ?? generateTemporaryPassword(16);
  const passwordHash = await hashPassword(password);

  const staff = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      jobTitle: input.jobTitle || null,
      userType: 'STAFF',
      isActive: true,
      roles: { create: roles.map((role) => ({ roleId: role.id })) },
    },
    include: userWithAccessInclude,
  });

  const data = serializeStaff(staff);
  await writeAuditLog({
    actor,
    req,
    action: 'staff.create',
    resourceType: 'User',
    resourceId: staff.id,
    summary: `Created staff account ${staff.email} with roles ${roles.map((r) => r.name).join(', ')}`,
    after: data,
  });
  return { staff: data, ...(generated ? { temporaryPassword: password } : {}) };
}

export async function updateStaff(id: string, input: UpdateStaffInput, actor: RequestAuth, req: Request) {
  const target = await findStaffOrThrow(id);
  const targetIsOwner = isOwnerUser(target);
  const isSelf = actor.userId === target.id;

  if (targetIsOwner && !isSelf) {
    throw forbidden('Only the owner can modify the owner account', 'OWNER_PROTECTED');
  }
  if (targetIsOwner && input.isActive === false) {
    throw forbidden('The owner account cannot be deactivated', 'OWNER_PROTECTED');
  }
  if (isSelf && input.isActive === false) {
    throw forbidden('You cannot deactivate your own account', 'SELF_DEACTIVATION');
  }

  let roles: RoleForAssignment[] | null = null;
  if (input.roleIds !== undefined) {
    roles = await resolveAssignableRoles(actor, input.roleIds);
    if (targetIsOwner && !roles.some((role) => role.isProtected)) {
      throw forbidden('The OWNER role cannot be removed from the owner account', 'OWNER_ROLE_REQUIRED');
    }
  }

  if (input.email && input.email !== target.email) {
    const duplicate = await prisma.user.findUnique({ where: { email: input.email } });
    if (duplicate) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
  }

  const deactivating = input.isActive === false && target.isActive;
  const updated = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(deactivating ? { tokenVersion: { increment: 1 } } : {}),
      },
    });
    if (roles) {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roles.map((role) => ({ userId: id, roleId: role.id })) });
    }
    if (deactivating) {
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return tx.user.findUniqueOrThrow({ where: { id }, include: userWithAccessInclude });
  });

  const before = serializeStaff(target);
  const after = serializeStaff(updated);
  await writeAuditLog({
    actor,
    req,
    action: 'staff.update',
    resourceType: 'User',
    resourceId: id,
    summary: `Updated staff account ${updated.email}`,
    before,
    after,
  });
  return after;
}

export async function setStaffActive(id: string, isActive: boolean, actor: RequestAuth, req: Request) {
  const target = await findStaffOrThrow(id);
  if (isOwnerUser(target)) throw forbidden('The owner account cannot be deactivated', 'OWNER_PROTECTED');
  if (actor.userId === id && !isActive) throw forbidden('You cannot deactivate your own account', 'SELF_DEACTIVATION');
  if (target.isActive === isActive) return serializeStaff(target);

  const updated = await prisma.$transaction(async (tx) => {
    if (!isActive) {
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return tx.user.update({
      where: { id },
      data: { isActive, ...(isActive ? {} : { tokenVersion: { increment: 1 } }) },
      include: userWithAccessInclude,
    });
  });
  await writeAuditLog({
    actor,
    req,
    action: isActive ? 'staff.activate' : 'staff.deactivate',
    resourceType: 'User',
    resourceId: id,
    summary: `${isActive ? 'Activated' : 'Deactivated'} staff account ${target.email}`,
    before: { isActive: target.isActive },
    after: { isActive },
  });
  return serializeStaff(updated);
}

export async function resetStaffPassword(
  id: string,
  input: { newPassword?: string },
  actor: RequestAuth,
  req: Request,
) {
  const target = await findStaffOrThrow(id);
  if (isOwnerUser(target) && actor.userId !== id) {
    throw forbidden('Only the owner can change the owner password', 'OWNER_PROTECTED');
  }
  const generated = !input.newPassword;
  const password = input.newPassword ?? generateTemporaryPassword(16);
  const passwordHash = await hashPassword(password);
  const [, tokens] = await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash, tokenVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await writeAuditLog({
    actor,
    req,
    action: 'staff.reset_password',
    resourceType: 'User',
    resourceId: id,
    summary: `Reset password and revoked ${tokens.count} session(s) for ${target.email}`,
    after: { sessionsRevoked: tokens.count },
  });
  return { staffId: id, sessionsRevoked: tokens.count, ...(generated ? { temporaryPassword: password } : {}) };
}

export async function revokeStaffSessions(id: string, actor: RequestAuth, req: Request) {
  const target = await findStaffOrThrow(id);
  if (isOwnerUser(target) && actor.userId !== id) {
    throw forbidden('Only the owner can manage the owner sessions', 'OWNER_PROTECTED');
  }
  const [result] = await prisma.$transaction([
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.user.update({ where: { id }, data: { tokenVersion: { increment: 1 } } }),
  ]);
  await writeAuditLog({
    actor,
    req,
    action: 'staff.revoke_sessions',
    resourceType: 'User',
    resourceId: id,
    summary: `Revoked ${result.count} session(s) for ${target.email}`,
    after: { sessionsRevoked: result.count },
  });
  return { staffId: id, sessionsRevoked: result.count };
}

export async function deleteStaff(id: string, actor: RequestAuth, req: Request) {
  const target = await findStaffOrThrow(id);
  if (isOwnerUser(target)) throw forbidden('The owner account cannot be deleted', 'OWNER_PROTECTED');
  if (actor.userId === id) throw forbidden('You cannot delete your own account', 'SELF_DELETE');

  await prisma.$transaction([
    prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.user.update({ where: { id }, data: { deletedAt: new Date(), isActive: false, tokenVersion: { increment: 1 } } }),
  ]);
  await writeAuditLog({
    actor,
    req,
    action: 'staff.delete',
    resourceType: 'User',
    resourceId: id,
    summary: `Deleted staff account ${target.email}`,
    before: serializeStaff(target),
  });
  return { id, deleted: true };
}

export async function setPermissionOverrides(
  id: string,
  overrides: StaffPermissionOverrideInput[],
  actor: RequestAuth,
  req: Request,
) {
  const target = await findStaffOrThrow(id);
  if (isOwnerUser(target)) throw forbidden('The owner always has full access; overrides cannot be applied', 'OWNER_PROTECTED');
  if (actor.userId === id) throw forbidden('You cannot change your own permission overrides', 'SELF_OVERRIDE');

  const uniqueKeys = Array.from(new Set(overrides.map((o) => o.permissionKey)));
  const permissions = await prisma.permission.findMany({ where: { key: { in: uniqueKeys } } });
  if (permissions.length !== uniqueKeys.length) {
    const found = new Set(permissions.map((p) => p.key));
    throw badRequest('One or more permissions do not exist', { unknown: uniqueKeys.filter((k) => !found.has(k)) }, 'UNKNOWN_PERMISSION');
  }
  assertCanGrantPermissions(actor, overrides.filter((o) => o.effect === 'GRANT').map((o) => o.permissionKey));

  const byKey = new Map(permissions.map((p) => [p.key, p.id]));
  const deduped = Array.from(new Map(overrides.map((o) => [o.permissionKey, o])).values());

  const updated = await prisma.$transaction(async (tx) => {
    await tx.userPermission.deleteMany({ where: { userId: id } });
    if (deduped.length > 0) {
      await tx.userPermission.createMany({
        data: deduped.map((o) => ({ userId: id, permissionId: byKey.get(o.permissionKey)!, effect: o.effect })),
      });
    }
    return tx.user.findUniqueOrThrow({ where: { id }, include: userWithAccessInclude });
  });

  await writeAuditLog({
    actor,
    req,
    action: 'staff.permissions.update',
    resourceType: 'User',
    resourceId: id,
    summary: `Updated permission overrides for ${target.email}`,
    before: { overrides: target.permissionOverrides.map((o) => ({ permissionKey: o.permission.key, effect: o.effect })) },
    after: { overrides: deduped },
  });
  return serializeStaff(updated);
}
