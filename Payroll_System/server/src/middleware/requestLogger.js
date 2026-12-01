import { env } from '../config/env.js';

export function requestLogger(req, res, next) {
  if (env.isTest) return next();

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const line = {
      level: res.statusCode >= 500 ? 'error' : 'info',
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
    };
    if (res.locals.errorName) line.error = res.locals.errorName;
    console.log(JSON.stringify(line));
  });

  next();
}
