import { z } from 'zod';
import { ALL_DAY_TYPES } from '../../shared/constants/dayTypes.js';
import { assertDateKey, todayKey } from '../../shared/utils/dates.js';
import { unprocessable } from '../../shared/errors/AppError.js';
import { zodDetails } from '../../shared/utils/zodDetails.js';
import { DEFAULT_SETTING_KEYS } from './settings.seed.js';

const dateKeySchema = z.string().refine((value) => {
  try {
    assertDateKey(value);
    return true;
  } catch {
    return false;
  }
}, 'Date must be a valid YYYY-MM-DD');

const minorSchema = z.number().int().min(0);
const rateSchema = z.number().min(0).max(1);

const sssBracketSchema = z
  .object({
    minMinor: minorSchema,
    maxMinor: minorSchema.nullable(),
    employeeMinor: minorSchema,
  })
  .strict();

const taxBracketSchema = z
  .object({
    minMinor: minorSchema,
    maxMinor: minorSchema.nullable(),
    baseMinor: minorSchema,
    rate: rateSchema,
  })
  .strict();

const holidaySchema = z
  .object({
    date: dateKeySchema,
    name: z.string().trim().min(1).max(160),
    dayType: z.enum([...ALL_DAY_TYPES]),
  })
  .strict();

const settingValueSchemas = {
  payFrequency: z
    .object({
      type: z.literal('monthly').optional(),
      periodsPerMonth: z.number().positive(),
    })
    .strict(),
  dayMultipliers: z
    .object({
      regular: z.number().min(1),
      rest_day: z.number().min(1),
      special_working: z.number().min(1),
      special_non_working: z.number().min(1),
      regular_holiday: z.number().min(1),
    })
    .strict(),
  overtimeMultiplier: z.number().min(0),
  nightDiffMultiplier: z.number().min(0),
  sss: z
    .object({
      type: z.literal('table').optional(),
      brackets: z.array(sssBracketSchema).min(1),
    })
    .strict(),
  philhealth: z
    .object({
      rate: rateSchema,
      employeeShare: rateSchema,
      floorMinor: minorSchema,
      ceilingMinor: minorSchema,
    })
    .strict(),
  hdmf: z
    .object({
      rate: rateSchema,
      baseCapMinor: minorSchema,
      amountCapMinor: minorSchema,
    })
    .strict(),
  withholdingTax: z
    .object({
      type: z.literal('progressive').optional(),
      brackets: z.array(taxBracketSchema).min(1),
    })
    .strict(),
  holidays: z.array(holidaySchema).max(1000),
};

export const SETTING_KEYS = Object.freeze([...DEFAULT_SETTING_KEYS]);

export const settingKeyParams = z
  .object({
    key: z.enum(SETTING_KEYS),
  })
  .strict();

export const settingsQuerySchema = z.object({
  asOf: dateKeySchema.optional(),
});

export const updateSettingSchema = z
  .object({
    value: z.custom((value) => value !== undefined, 'value is required'),
    effectiveFrom: dateKeySchema,
  })
  .strict();

export const calendarQuerySchema = z.object({
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(Number(todayKey().slice(0, 4))),
});

export function validateSettingValue(key, value) {
  const schema = settingValueSchemas[key];
  if (!schema) {
    throw unprocessable([{ field: 'key', message: 'Unknown setting key' }]);
  }

  const result = schema.safeParse(value);
  if (!result.success) {
    throw unprocessable(zodDetails(result.error, 'value'));
  }
  return result.data;
}
