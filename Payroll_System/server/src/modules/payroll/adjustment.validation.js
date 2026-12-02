import { z } from 'zod';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const createAdjustmentSchema = z
  .object({
    employeeId: objectIdSchema,
    periodId: objectIdSchema,
    type: z.enum(['allowance', 'bonus', 'deduction', 'loan']),
    amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    reason: z.string().trim().min(1).max(240),
  })
  .strict();

export const listAdjustmentsQuerySchema = z
  .object({
    periodId: objectIdSchema.optional(),
    employeeId: objectIdSchema.optional(),
    ...paginationFields,
  })
  .strict();

export const adjustmentIdParams = z.object({ id: objectIdSchema }).strict();
