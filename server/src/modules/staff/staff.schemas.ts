import { z } from 'zod';
import { passwordSchema } from '../auth/auth.schemas';

const staffBase = {
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(255),
  phone: z.string().trim().max(30).optional().nullable(),
  jobTitle: z.string().trim().max(80).optional().nullable(),
  roleIds: z.array(z.string().trim().min(1).max(80)).min(1, 'Assign at least one role').max(12),
};

export const createStaffSchema = z.object({
  ...staffBase,
  password: passwordSchema.optional(),
});

export const updateStaffSchema = z.object({
  firstName: staffBase.firstName.optional(),
  lastName: staffBase.lastName.optional(),
  email: staffBase.email.optional(),
  phone: staffBase.phone,
  jobTitle: staffBase.jobTitle,
  roleIds: staffBase.roleIds.optional(),
  isActive: z.boolean().optional(),
});

export const staffActiveSchema = z.object({ isActive: z.boolean() });

export const resetStaffPasswordSchema = z.object({
  newPassword: passwordSchema.optional(),
});

export const setStaffPermissionOverridesSchema = z.object({
  overrides: z
    .array(
      z.object({
        permissionKey: z.string().trim().min(1).max(80),
        effect: z.enum(['GRANT', 'DENY']),
      }),
    )
    .max(80),
});

export const staffQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
  roleId: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const staffIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type StaffQuery = z.infer<typeof staffQuerySchema>;
export type StaffPermissionOverrideInput = z.infer<typeof setStaffPermissionOverridesSchema>['overrides'][number];
