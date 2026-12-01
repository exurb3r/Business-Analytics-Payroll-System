import { z } from 'zod';
import { ALL_ROLES, ROLES } from '../../shared/constants/roles.js';

const roleSchema = z.enum([ROLES.ADMIN, ROLES.USER]);
const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');
const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters');

export const listUsersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(200).optional(),
  role: roleSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createUserSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    role: roleSchema,
  })
  .strict();

export const updateRoleSchema = z.object({ role: roleSchema }).strict();

export const updateStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const updateMeSchema = z.object({}).strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z
      .string()
      .min(12, 'New password must be at least 12 characters')
      .max(128, 'New password must be at most 128 characters'),
  })
  .strict();

export const userIdParams = z
  .object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'User id is invalid'),
  })
  .strict();

export { ALL_ROLES };
