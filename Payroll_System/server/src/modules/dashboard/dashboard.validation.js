import { z } from 'zod';
import { assertDateKey } from '../../shared/utils/dates.js';

const dateKey = z.string().refine((value) => {
  try {
    assertDateKey(value);
    return true;
  } catch {
    return false;
  }
}, 'Date must be a valid YYYY-MM-DD');

export const adminDashboardQuerySchema = z
  .object({
    date: dateKey.optional(),
  })
  .strict();
