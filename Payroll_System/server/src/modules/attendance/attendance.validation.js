import { z } from 'zod';
import {
  ALL_ATTENDANCE_STATUSES,
} from '../../shared/constants/attendanceStatus.js';
import { ALL_DAY_TYPES } from '../../shared/constants/dayTypes.js';
import {
  assertDateKey,
  todayKey,
  utcMidnight,
} from '../../shared/utils/dates.js';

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

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Id is invalid');

const attendanceFields = {
  timeIn: timeSchema.nullable().optional(),
  timeOut: timeSchema.nullable().optional(),
  breakMinutes: z.number().int().min(0).max(24 * 60).optional(),
  isAbsent: z.boolean().default(false),
  note: z.string().trim().max(500).optional(),
};

function requireTimes(value, ctx) {
  if (value.isAbsent) {
    if (value.timeIn != null || value.timeOut != null) {
      ctx.addIssue({
        code: 'custom',
        path: ['timeIn'],
        message: 'Absent records cannot include times',
      });
    }
    return;
  }

  if (value.timeIn == null) {
    ctx.addIssue({
      code: 'custom',
      path: ['timeIn'],
      message: 'timeIn is required unless isAbsent is true',
    });
  }
  if (value.timeOut == null) {
    ctx.addIssue({
      code: 'custom',
      path: ['timeOut'],
      message: 'timeOut is required unless isAbsent is true',
    });
  }
}

function noTimesWhenAbsent(value, ctx) {
  if (value.isAbsent === true && (value.timeIn != null || value.timeOut != null)) {
    ctx.addIssue({
      code: 'custom',
      path: ['timeIn'],
      message: 'Absent records cannot include times',
    });
  }
}

export const selfAttendanceCreateSchema = z
  .object({
    date: dateKeySchema.refine(
      (value) => value <= todayKey(),
      'Attendance cannot be submitted for a future date'
    ),
    ...attendanceFields,
  })
  .strict()
  .superRefine(requireTimes);

export const adminAttendanceCreateSchema = z
  .object({
    employeeId: objectIdSchema,
    date: dateKeySchema,
    ...attendanceFields,
    dayType: z.enum([...ALL_DAY_TYPES]).optional(),
    dayMultiplier: z.number().min(1).optional(),
  })
  .strict()
  .superRefine(requireTimes);

export const selfAttendanceUpdateSchema = z
  .object({
    timeIn: timeSchema.nullable().optional(),
    timeOut: timeSchema.nullable().optional(),
    breakMinutes: z.number().int().min(0).max(24 * 60).optional(),
    isAbsent: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine(noTimesWhenAbsent);

export const adminAttendanceUpdateSchema = z
  .object({
    timeIn: timeSchema.nullable().optional(),
    timeOut: timeSchema.nullable().optional(),
    breakMinutes: z.number().int().min(0).max(24 * 60).optional(),
    isAbsent: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
    dayType: z.enum([...ALL_DAY_TYPES]).optional(),
    dayMultiplier: z.number().min(1).optional(),
  })
  .strict()
  .superRefine(noTimesWhenAbsent);

export const approveAttendanceSchema = z.object({}).strict();

export const rejectAttendanceSchema = z
  .object({
    note: z.string().trim().min(1, 'A rejection note is required').max(500),
  })
  .strict();

export const attendanceIdParams = z
  .object({
    id: objectIdSchema,
  })
  .strict();

function monthStartKey() {
  return `${todayKey().slice(0, 7)}-01`;
}

function rangeLength(from, to) {
  return (
    Math.floor((utcMidnight(to).getTime() - utcMidnight(from).getTime()) / 86400000) +
    1
  );
}

function withRangeDefaults(value) {
  return {
    ...value,
    from: value.from ?? monthStartKey(),
    to: value.to ?? todayKey(),
  };
}

function validateRange(value, ctx) {
  if (value.from > value.to) {
    ctx.addIssue({
      code: 'custom',
      path: ['from'],
      message: 'from must be on or before to',
    });
    return;
  }

  if (rangeLength(value.from, value.to) > 366) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: 'Date range cannot exceed 366 days',
    });
  }
}

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const selfAttendanceQuerySchema = z
  .object({
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
    ...paginationFields,
  })
  .strict()
  .transform(withRangeDefaults)
  .superRefine(validateRange);

export const adminAttendanceQuerySchema = z
  .object({
    date: dateKeySchema.optional(),
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
    employeeId: objectIdSchema.optional(),
    status: z.enum([...ALL_ATTENDANCE_STATUSES]).optional(),
    ...paginationFields,
  })
  .strict()
  .transform(withRangeDefaults)
  .superRefine(validateRange);
