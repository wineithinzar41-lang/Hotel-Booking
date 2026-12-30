import type { UserType } from '@prisma/client';
import { PERMISSION_KEYS } from '../modules/rbac/permissions';

export interface RequestAuth {
  userId: string;
  email: string;
  userType: UserType;
  firstName: string;
  lastName: string;
  roles: string[];
  permissions: Set<string>;
  isOwner: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: RequestAuth;
    }
  }
}

export const ALL_PERMISSION_KEYS = PERMISSION_KEYS;
