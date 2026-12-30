import { describe, expect, it } from 'vitest';
import { computeEffectiveAccess, type UserWithAccess } from '../../src/middleware/auth';
import { assertCanAssignRoles, assertCanGrantPermissions, type RoleForAssignment } from '../../src/modules/rbac/rbac.service';
import { createRoleSchema } from '../../src/modules/rbac/rbac.schemas';
import { PERMISSION_KEYS } from '../../src/modules/rbac/permissions';
import { AppError } from '../../src/lib/errors';
import type { RequestAuth } from '../../src/types/express';

function actor(permissions: string[], isOwner = false): RequestAuth {
  return {
    userId: 'u1',
    email: 'staff@example.com',
    userType: 'STAFF',
    firstName: 'Staff',
    lastName: 'User',
    roles: isOwner ? ['OWNER'] : ['CUSTOM'],
    permissions: new Set(permissions),
    isOwner,
  };
}

function fakeUser(
  roles: Array<{ name: string; isProtected?: boolean; deletedAt?: Date | null; keys: string[] }>,
  overrides: Array<{ key: string; effect: 'GRANT' | 'DENY' }> = [],
): UserWithAccess {
  return {
    roles: roles.map((role) => ({
      role: {
        name: role.name,
        isProtected: role.isProtected ?? false,
        deletedAt: role.deletedAt ?? null,
        permissions: role.keys.map((key) => ({ permission: { key } })),
      },
    })),
    permissionOverrides: overrides.map((o) => ({ permission: { key: o.key }, effect: o.effect })),
  } as unknown as UserWithAccess;
}

describe('computeEffectiveAccess', () => {
  it('unions permissions across all active roles', () => {
    const access = computeEffectiveAccess(
      fakeUser([
        { name: 'RECEPTIONIST', keys: ['bookings.view', 'bookings.update'] },
        { name: 'CUSTOM', keys: ['rooms.view', 'bookings.view'] },
      ]),
    );
    expect(Array.from(access.permissions).sort()).toEqual(['bookings.update', 'bookings.view', 'rooms.view']);
    expect(access.roleNames).toEqual(['RECEPTIONIST', 'CUSTOM']);
    expect(access.isOwner).toBe(false);
  });

  it('applies DENY then GRANT overrides on top of role permissions', () => {
    const access = computeEffectiveAccess(
      fakeUser(
        [{ name: 'RECEPTIONIST', keys: ['bookings.view', 'bookings.update'] }],
        [
          { key: 'bookings.update', effect: 'DENY' },
          { key: 'reports.view', effect: 'GRANT' },
        ],
      ),
    );
    expect(access.permissions.has('bookings.view')).toBe(true);
    expect(access.permissions.has('bookings.update')).toBe(false);
    expect(access.permissions.has('reports.view')).toBe(true);
  });

  it('lets a DENY override win over a role permission but a later GRANT cannot resurrect a denied permission', () => {
    const access = computeEffectiveAccess(
      fakeUser(
        [{ name: 'MANAGER', keys: ['rooms.view'] }],
        [
          { key: 'rooms.view', effect: 'GRANT' },
          { key: 'rooms.view', effect: 'DENY' },
        ],
      ),
    );
    expect(access.permissions.has('rooms.view')).toBe(false);
  });

  it('grants every permission and marks owner for the protected OWNER role', () => {
    const access = computeEffectiveAccess(fakeUser([{ name: 'OWNER', isProtected: true, keys: [] }]));
    expect(access.isOwner).toBe(true);
    expect(access.permissions.size).toBe(PERMISSION_KEYS.length);
  });

  it('ignores soft-deleted roles', () => {
    const access = computeEffectiveAccess(
      fakeUser([
        { name: 'CUSTOM', keys: ['rooms.view'] },
        { name: 'OLD_ROLE~abc123', deletedAt: new Date(), keys: ['settings.manage'] },
      ]),
    );
    expect(access.permissions.has('rooms.view')).toBe(true);
    expect(access.permissions.has('settings.manage')).toBe(false);
    expect(access.roleNames).toEqual(['CUSTOM']);
  });
});

describe('privilege escalation guards', () => {
  it('allows the owner to grant anything', () => {
    expect(() => assertCanGrantPermissions(actor([], true), ['settings.manage', 'roles.manage'])).not.toThrow();
  });

  it('rejects non-owners granting permissions they do not hold', () => {
    let caught: unknown;
    try {
      assertCanGrantPermissions(actor(['rooms.view']), ['rooms.view', 'payments.manage']);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('PRIVILEGE_ESCALATION');
    expect((caught as AppError).statusCode).toBe(403);
  });

  it('allows non-owners to grant a subset of their own permissions', () => {
    expect(() => assertCanGrantPermissions(actor(['rooms.view', 'rooms.update']), ['rooms.view'])).not.toThrow();
  });

  it('only allows the owner to assign the protected OWNER role', () => {
    const ownerRole: RoleForAssignment = {
      id: 'r-owner',
      name: 'OWNER',
      isProtected: true,
      permissions: PERMISSION_KEYS.map((key) => ({ permission: { key } })),
    };
    expect(() => assertCanAssignRoles(actor(['staff.update', 'roles.manage']), [ownerRole])).toThrowError(/owner/i);
    expect(() => assertCanAssignRoles(actor([], true), [ownerRole])).not.toThrow();
  });

  it('rejects assigning a role whose permissions exceed the actor permissions', () => {
    const powerfulRole: RoleForAssignment = {
      id: 'r-x',
      name: 'ACCOUNTANT_PLUS',
      isProtected: false,
      permissions: [{ permission: { key: 'settings.manage' } }],
    };
    let caught: unknown;
    try {
      assertCanAssignRoles(actor(['staff.update']), [powerfulRole]);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('PRIVILEGE_ESCALATION');
  });
});

describe('role name validation', () => {
  it('normalizes custom role names to upper snake case', () => {
    const parsed = createRoleSchema.parse({ name: 'front desk', permissionKeys: ['bookings.view'] });
    expect(parsed.name).toBe('FRONT_DESK');
  });

  it('rejects invalid role names and unknown fields do not crash', () => {
    expect(createRoleSchema.safeParse({ name: '1abc' }).success).toBe(false);
    expect(createRoleSchema.safeParse({ name: 'a' }).success).toBe(false);
    expect(createRoleSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
  });
});
