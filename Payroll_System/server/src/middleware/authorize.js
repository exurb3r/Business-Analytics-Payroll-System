import { forbidden, unauthorized } from '../shared/errors/AppError.js';

export function authorize(...allowedRoles) {
  return function authorizeRequest(req, res, next) {
    if (!req.user) return next(unauthorized());
    if (!allowedRoles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}
