export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new AppError(400, code, message, details);

export const unauthorized = (
  code = 'UNAUTHENTICATED',
  message = 'Authentication required'
) => new AppError(401, code, message);

export const forbidden = (
  code = 'FORBIDDEN',
  message = 'You do not have access to this resource'
) => new AppError(403, code, message);

export const notFound = (code = 'NOT_FOUND', message = 'Resource not found') =>
  new AppError(404, code, message);

export const conflict = (code, message, details) => new AppError(409, code, message, details);

export const unprocessable = (details, message = 'Validation failed') =>
  new AppError(422, 'VALIDATION_ERROR', message, details);

export const internal = (message = 'Unexpected error') =>
  new AppError(500, 'INTERNAL_ERROR', message);

export const isAppError = (error) => error instanceof AppError;
