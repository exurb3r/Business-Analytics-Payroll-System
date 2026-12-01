import { notFound as notFoundError } from '../shared/errors/AppError.js';

export function notFound(req, res, next) {
  next(notFoundError('NOT_FOUND', 'Route not found'));
}
