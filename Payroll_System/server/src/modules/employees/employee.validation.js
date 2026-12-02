import { z } from 'zod';
import { assertDateKey, todayKey } from '../../shared/utils/dates.js';
import { WORK_DAYS } from './employee.model.js';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm');

const dateKeySchema = z.string().refine((value) => {
  try {
    assertDateKey(value);
    return true;
  } catch {
    return false;
  }
}, 'Date must be a valid YYYY-MM-DD');

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');

const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters');

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

const contactSchema = z
  .object({
    phone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(240).optional(),
  })
  .strict();

const scheduleSchema = z
  .object({
    workDays: z
      .array(z.enum([...WORK_DAYS]))
      .min(1, 'At least one working day is required'),
    startTime: timeSchema,
    endTime: timeSchema,
    hoursPerDay: z.number().int().min(1).max(24),
    breakMinutes: z.number().int().min(0).max(24 * 60),
    nightShift: z.boolean(),
  })
  .strict();

export const listEmployeesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(200).optional(),
  status: z.enum(['active', 'inactive', 'terminated']).optional(),
});

export const createEmployeeSchema = z
  .object({
    userId: objectIdSchema.optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    employeeNo: z.string().trim().min(1, 'Employee number is required').max(40),
    firstName: z.string().trim().min(1, 'First name is required').max(80),
    middleName: z.string().trim().max(80).optional(),
    lastName: z.string().trim().min(1, 'Last name is required').max(80),
    department: z.string().trim().min(1, 'Department is required').max(120),
    position: z.string().trim().min(1, 'Position is required').max(120),
    employmentType: z.enum(['full-time', 'part-time', 'contractual']),
    dateHired: dateKeySchema,
    payType: z.enum(['monthly', 'daily', 'hourly']),
    baseRateMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    schedule: scheduleSchema,
    contact: contactSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.userId) {
      if (value.email !== undefined || value.password !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['userId'],
          message: 'Provide either userId or email and password, not both',
        });
      }
      return;
    }

    if (value.email === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'Email is required when userId is not provided',
      });
    }
    if (value.password === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'Password is required when userId is not provided',
      });
    }
  });

export const updateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    middleName: z.string().trim().max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    department: z.string().trim().min(1).max(120).optional(),
    position: z.string().trim().min(1).max(120).optional(),
    employmentType: z.enum(['full-time', 'part-time', 'contractual']).optional(),
    dateHired: dateKeySchema.optional(),
    payType: z.enum(['monthly', 'daily', 'hourly']).optional(),
    baseRateMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    schedule: scheduleSchema.optional(),
    contact: contactSchema.optional(),
    status: z.enum(['active', 'inactive', 'terminated']).optional(),
    taxStatus: z.enum(['single', 'married', 'head_of_household']).optional(),
    bank: z
      .object({
        bankName: z.string().trim().max(80).optional(),
        accountName: z.string().trim().max(120).optional(),
        accountNumber: z.string().trim().max(40).optional(),
      })
      .strict()
      .optional(),
    effectiveFrom: dateKeySchema
      .refine(
        (value) => value <= todayKey(),
        'Future effective dates are not supported'
      )
      .optional(),
  })
  .strict();

export const updateOwnContactSchema = z
  .object({
    contact: contactSchema,
  })
  .strict();

export const employeeIdParams = z
  .object({
    id: objectIdSchema,
  })
  .strict();
