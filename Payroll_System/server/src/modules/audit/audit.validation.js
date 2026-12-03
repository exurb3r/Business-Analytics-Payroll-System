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

export const listAuditQuerySchema = z
  .object({
    actorId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Actor id is invalid').optional(),
    action: z.string().trim().max(120).optional(),
    entity: z.string().trim().max(80).optional(),
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.from && value.to && value.from > value.to) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'to must be on or after from',
      });
    }
  });
