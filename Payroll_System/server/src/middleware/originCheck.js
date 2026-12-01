import { env } from '../config/env.js';
import { forbidden } from '../shared/errors/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function originCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  if (!origin) return next();
  if (env.corsOrigins.includes(origin)) return next();

  return next(forbidden('ORIGIN_NOT_ALLOWED', 'Request origin is not allowed'));
}
