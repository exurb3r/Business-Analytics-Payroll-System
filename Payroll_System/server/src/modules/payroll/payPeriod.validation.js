import { z } from 'zod';
import { assertDateKey } from '../../shared/utils/dates.js';

const dateKeySchema = z.string().refine((value) => {
  try {
    assertDateKey(value);
    return true;
  } catch {
    return false;
  }
}, 'Date must be a valid YYYY-MM-DD');

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

export const createPayPeriodSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    startDate: dateKeySchema,
    endDate: dateKeySchema,
    payDate: dateKeySchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.startDate > value.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'endDate must be on or after startDate',
      });
    }
    if (value.payDate < value.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['payDate'],
        message: 'payDate must be on or after endDate',
      });
    }
  });

export const updatePayPeriodSchema = z
  .object({
    payDate: dateKeySchema.optional(),
    status: z.enum(['open', 'closed']).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export const payPeriodIdParams = z.object({ id: objectIdSchema }).strict();

export const listPayPeriodsQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    status: z.enum(['open', 'closed']).optional(),
  })
  .strict();
