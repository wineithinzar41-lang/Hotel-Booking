import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PermissionEffect, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { forbidden, unauthorized } from '../lib/errors';
import { verifyAccessToken } from '../lib/security';
import { PERMISSION_KEYS } from '../modules/rbac/permissions';
import type { RequestAuth } from '../types/express';

export const userWithAccessInclude = {
  roles: {
    include: {
      role: {
        include: {
          permissions: { include: { permission: { select: { key: true } } } },
        },
      },
    },
  },
  permissionOverrides: {
    include: { permission: { select: { key: true } } },
  },
} satisfies Prisma.UserInclude;

export type UserWithAccess = Prisma.UserGetPayload<{ include: typeof userWithAccessInclude }>;

export interface EffectiveAccess {
  roleNames: string[];
  permissions: Set<string>;
  isOwner: boolean;
  overrides: Array<{ key: string; effect: PermissionEffect }>;
}

export function computeEffectiveAccess(user: UserWithAccess): EffectiveAccess {
  const activeRoles = user.roles.filter((ur) => !ur.role.deletedAt);
  const roleNames = activeRoles.map((ur) => ur.role.name);
  const isOwner = activeRoles.some((ur) => ur.role.isProtected);

  if (isOwner) {
    return {
      roleNames,
      permissions: new Set(PERMISSION_KEYS),
      isOwner: true,
      overrides: user.permissionOverrides.map((o) => ({ key: o.permission.key, effect: o.effect })),
    };
  }

  const permissions = new Set<string>();
  for (const ur of activeRoles) {
    for (const rp of ur.role.permissions) permissions.add(rp.permission.key);
  }
  for (const override of user.permissionOverrides) {
    if (override.effect === 'GRANT') permissions.add(override.permission.key);
    else permissions.delete(override.permission.key);
  }
  return {
    roleNames,
    permissions,
    isOwner: false,
    overrides: user.permissionOverrides.map((o) => ({ key: o.permission.key, effect: o.effect })),
  };
}

export function serializeUser(user: UserWithAccess) {
  const access = computeEffectiveAccess(user);
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    userType: user.userType,
    jobTitle: user.jobTitle,
    isActive: user.isActive,
    isOwner: access.isOwner,
    roles: access.roleNames,
    permissions: Array.from(access.permissions).sort(),
    permissionOverrides: access.overrides,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function buildRequestAuth(user: UserWithAccess): RequestAuth {
  const access = computeEffectiveAccess(user);
  return {
    userId: user.id,
    email: user.email,
    userType: user.userType,
    firstName: user.firstName,
    lastName: user.lastName,
    roles: access.roleNames,
    permissions: access.permissions,
    isOwner: access.isOwner,
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/** Verifies the access token and loads fresh roles/permissions from the database on every request. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) throw unauthorized('Authentication required', 'UNAUTHENTICATED');
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: userWithAccessInclude });
    if (!user || user.deletedAt || !user.isActive) {
      throw unauthorized('Account is not active', 'ACCOUNT_INACTIVE');
    }
    if (payload.ver !== user.tokenVersion) {
      throw unauthorized('Session is no longer valid. Please sign in again.', 'SESSION_REVOKED');
    }
    req.auth = buildRequestAuth(user);
    next();
  } catch (error) {
    next(error);
  }
};

/** Optional authentication: attaches req.auth when a valid token is present, otherwise continues anonymously. */
export const optionalAuthenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return next();
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: userWithAccessInclude });
    if (user && user.isActive && !user.deletedAt && payload.ver === user.tokenVersion) req.auth = buildRequestAuth(user);
    return next();
  } catch {
    return next();
  }
};

export function requireUserType(...types: Array<'CUSTOMER' | 'STAFF'>): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauthorized('Authentication required', 'UNAUTHENTICATED'));
    if (!types.includes(req.auth.userType)) {
      return next(forbidden('This area is not available for your account type', 'WRONG_ACCOUNT_TYPE'));
    }
    return next();
  };
}

/** Passes when the authenticated user holds AT LEAST ONE of the given permissions (owner always passes). */
export function requirePermission(...keys: string[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauthorized('Authentication required', 'UNAUTHENTICATED'));
    if (req.auth.isOwner) return next();
    const allowed = keys.some((key) => req.auth!.permissions.has(key));
    if (!allowed) {
      return next(forbidden('You do not have permission to perform this action', 'INSUFFICIENT_PERMISSION'));
    }
    return next();
  };
}

export function requireStaff(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauthorized('Authentication required', 'UNAUTHENTICATED'));
    if (req.auth.userType !== 'STAFF') return next(forbidden('Staff access required', 'STAFF_ONLY'));
    return next();
  };
}

export function requireOwner(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauthorized('Authentication required', 'UNAUTHENTICATED'));
    if (!req.auth.isOwner) return next(forbidden('Only the hotel owner can perform this action', 'OWNER_ONLY'));
    return next();
  };
}
