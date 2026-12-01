import { unprocessable } from '../shared/errors/AppError.js';
import { zodDetails } from '../shared/utils/zodDetails.js';

function isSchema(value) {
  return value && typeof value.safeParse === 'function';
}

export function validate(schemas) {
  const sources = isSchema(schemas) ? { body: schemas } : schemas;

  return function validateRequest(req, res, next) {
    const validated = {};
    const details = [];

    for (const key of ['body', 'query', 'params']) {
      const schema = sources[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key]);
      if (!result.success) {
        details.push(...zodDetails(result.error, key));
        continue;
      }
      validated[key] = result.data;
    }

    if (details.length > 0) {
      return next(unprocessable(details));
    }

    req.validated = validated;
    return next();
  };
}
