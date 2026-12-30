import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { writeAuditLog } from '../../lib/audit';
import type { RequestAuth } from '../../types/express';

const roleInclude = {
  permissions: { include: { permission: true }, orderBy: { permission: { key: 'asc' } } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

type RoleWithRelations = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

export function serializeRole(role: RoleWithRelations) {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    isProtected: role.isProtected,
    isCustom: !role.isSystem,
    usersCount: role._count.users,
    permissionKeys: role.permissions.map((rp) => rp.permission.key),
    permissions: role.permissions.map((rp) => ({
      key: rp.permission.key,
      group: rp.permission.group,
      description: rp.permission.description,
    })),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

/** Effective permissions a role grants, used for privilege-escalation checks. */
export type RoleForAssignment = {
  id: string;
  name: string;
  isProtected: boolean;
  permissions: Array<{ permission: { key: string } }>;
};

/**
 * Prevents privilege escalation: non-owner staff can only grant permissions
 * they already hold themselves, and only the owner may assign the protected OWNER role.
 */
export function assertCanGrantPermissions(actor: RequestAuth, keys: string[]): void {
  if (actor.isOwner) return;
  const missing = Array.from(new Set(keys.filter((key) => !actor.permissions.has(key))));
  if (missing.length > 0) {
    throw forbidden(`You cannot grant permissions you do not hold: ${missing.join(', ')}`, 'PRIVILEGE_ESCALATION');
  }
}

export function assertCanAssignRoles(actor: RequestAuth, roles: RoleForAssignment[]): void {
  for (const role of roles) {
    if (role.isProtected && !actor.isOwner) {
      throw forbidden('Only the hotel owner can assign the OWNER role', 'OWNER_ROLE_ASSIGNMENT');
    }
    assertCanGrantPermissions(actor, role.permissions.map((p) => p.permission.key));
  }
}

async function resolvePermissionIds(permissionKeys: string[]): Promise<string[]> {
  const unique = Array.from(new Set(permissionKeys));
  if (unique.length === 0) return [];
  const permissions = await prisma.permission.findMany({ where: { key: { in: unique } }, select: { id: true, key: true } });
  if (permissions.length !== unique.length) {
    const found = new Set(permissions.map((p) => p.key));
    const unknown = unique.filter((key) => !found.has(key));
    throw badRequest(`Unknown permissions: ${unknown.join(', ')}`, { unknown }, 'UNKNOWN_PERMISSION');
  }
  return permissions.map((p) => p.id);
}

export async function listPermissions() {
  const permissions = await prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { key: 'asc' }] });
  return permissions.map((p) => ({ id: p.id, key: p.key, group: p.group, description: p.description }));
}

export async function listRoles() {
  const roles = await prisma.role.findMany({ where: { deletedAt: null }, include: roleInclude, orderBy: [{ isProtected: 'desc' }, { isSystem: 'desc' }, { name: 'asc' }] });
  return roles.map(serializeRole);
}

export async function getRole(id: string) {
  const role = await prisma.role.findFirst({ where: { id, deletedAt: null }, include: roleInclude });
  if (!role) throw notFound('Role not found', 'ROLE_NOT_FOUND');
  return serializeRole(role);
}

export async function createRole(input: { name: string; description?: string | null; permissionKeys?: string[] }, actor: RequestAuth, req: Request) {
  const existing = await prisma.role.findUnique({ where: { name: input.name } });
  if (existing) throw conflict(`A role named ${input.name} already exists`, 'ROLE_NAME_TAKEN');

  const permissionKeys = input.permissionKeys ?? [];
  assertCanGrantPermissions(actor, permissionKeys);
  const permissionIds = await resolvePermissionIds(permissionKeys);

  const role = await prisma.role.create({
    data: {
      name: input.name,
      description: input.description || null,
      isSystem: false,
      isProtected: false,
      permissions: permissionIds.length ? { create: permissionIds.map((permissionId) => ({ permissionId })) } : undefined,
    },
    include: roleInclude,
  });
  await writeAuditLog({ req, action: 'role.create', resourceType: 'Role', resourceId: role.id, summary: `Created custom role ${role.name}`, after: serializeRole(role) });
  return serializeRole(role);
}

export async function updateRole(id: string, input: { name?: string; description?: string | null }, req: Request) {
  const existing = await prisma.role.findFirst({ where: { id, deletedAt: null }, include: roleInclude });
  if (!existing) throw notFound('Role not found', 'ROLE_NOT_FOUND');
  if (existing.isProtected) throw forbidden('The OWNER role cannot be modified', 'PROTECTED_ROLE');
  if (existing.isSystem && input.name && input.name !== existing.name) {
    throw badRequest('Default roles cannot be renamed', undefined, 'SYSTEM_ROLE_IMMUTABLE');
  }
  if (input.name && input.name !== existing.name) {
    const duplicate = await prisma.role.findUnique({ where: { name: input.name } });
    if (duplicate) throw conflict(`A role named ${input.name} already exists`, 'ROLE_NAME_TAKEN');
  }
  const role = await prisma.role.update({
    where: { id },
    data: {
      ...(input.name !== undefined && !existing.isSystem ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
    },
    include: roleInclude,
  });
  await writeAuditLog({ req, action: 'role.update', resourceType: 'Role', resourceId: id, summary: `Updated role ${role.name}`, before: { name: existing.name, description: existing.description }, after: { name: role.name, description: role.description } });
  return serializeRole(role);
}

export async function setRolePermissions(id: string, permissionKeys: string[], actor: RequestAuth, req: Request) {
  const existing = await prisma.role.findFirst({ where: { id, deletedAt: null }, include: roleInclude });
  if (!existing) throw notFound('Role not found', 'ROLE_NOT_FOUND');
  if (existing.isProtected) throw forbidden('The OWNER role permissions cannot be modified', 'PROTECTED_ROLE');
  assertCanGrantPermissions(actor, permissionKeys);
  const permissionIds = await resolvePermissionIds(permissionKeys);
  const before = existing.permissions.map((rp) => rp.permission.key);

  const role = await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId: id } });
    if (permissionIds.length) {
      await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })) });
    }
    return tx.role.findUniqueOrThrow({ where: { id }, include: roleInclude });
  });

  const after = role.permissions.map((rp) => rp.permission.key);
  await writeAuditLog({ req, action: 'role.permissions.set', resourceType: 'Role', resourceId: id, summary: `Updated permissions for role ${role.name}`, before: { permissionKeys: before }, after: { permissionKeys: after } });
  return serializeRole(role);
}

export async function deleteRole(id: string, req: Request) {
  const existing = await prisma.role.findFirst({ where: { id, deletedAt: null }, include: { _count: { select: { users: true } } } });
  if (!existing) throw notFound('Role not found', 'ROLE_NOT_FOUND');
  if (existing.isProtected) throw forbidden('The OWNER role cannot be deleted', 'PROTECTED_ROLE');
  if (existing.isSystem) throw forbidden('Default roles cannot be deleted. You can edit their permissions instead.', 'SYSTEM_ROLE_UNDELETABLE');

  const unassignedUsers = existing._count.users;
  await prisma.$transaction([
    prisma.userRole.deleteMany({ where: { roleId: id } }),
    prisma.rolePermission.deleteMany({ where: { roleId: id } }),
    prisma.role.update({ where: { id }, data: { deletedAt: new Date(), name: `${existing.name}~${id.slice(-6)}` } }),
  ]);
  await writeAuditLog({ req, action: 'role.delete', resourceType: 'Role', resourceId: id, summary: `Deleted custom role ${existing.name}`, before: { name: existing.name, description: existing.description, unassignedUsers } });
  return { id, deleted: true, unassignedUsers };
}
