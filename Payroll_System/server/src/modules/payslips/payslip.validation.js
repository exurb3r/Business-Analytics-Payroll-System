import { z } from 'zod';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const payslipIdParams = z.object({ id: objectIdSchema }).strict();

export const selfPayslipQuerySchema = z.object({ ...paginationFields }).strict();

export const adminPayslipQuerySchema = z
  .object({
    runId: objectIdSchema.optional(),
    employeeId: objectIdSchema.optional(),
    ...paginationFields,
  })
  .strict();
