import { z } from 'zod';
import { ALL_PAYROLL_STATUSES } from '../../shared/constants/payrollStatus.js';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const createRunSchema = z.object({ periodId: objectIdSchema }).strict();

export const listRunsQuerySchema = z
  .object({
    periodId: objectIdSchema.optional(),
    status: z.enum([...ALL_PAYROLL_STATUSES]).optional(),
    ...paginationFields,
  })
  .strict();

export const runIdParams = z.object({ runId: objectIdSchema }).strict();

export const runPayslipsQuerySchema = z
  .object({ ...paginationFields })
  .strict();
