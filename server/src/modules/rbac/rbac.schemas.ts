import { z } from 'zod';

export const roleNameSchema = z
  .string()
  .trim()
  .min(2, 'Role name must be at least 2 characters')
  .max(40, 'Role name must be at most 40 characters')
  .regex(/^[A-Za-z][A-Za-z0-9 _-]*$/, 'Use letters, numbers, spaces, hyphens or underscores')
  .transform((value) => value.trim().toUpperCase().replace(/\s+/g, '_'));

export const createRoleSchema = z.object({
  name: roleNameSchema,
  description: z.string().trim().max(300).optional().nullable(),
  permissionKeys: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
});

export const updateRoleSchema = z.object({
  name: roleNameSchema.optional(),
  description: z.string().trim().max(300).optional().nullable(),
});

export const setRolePermissionsSchema = z.object({
  permissionKeys: z.array(z.string().trim().min(1).max(80)).max(80),
});

export const roleIdParamSchema = z.object({ id: z.string().trim().min(1).max(80) });
