import { unprocessable } from '../shared/errors/AppError.js';

// Usage: router.post('/', validate(createEmployeeSchema), controller.create)
// A schema may validate req.body, or pass { body, query, params }.
export function validate(schema, source = 'body') {
  return function validateRequest(req, res, next) {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(unprocessable(details));
    }

    req[source] = result.data;
    return next();
  };
}
