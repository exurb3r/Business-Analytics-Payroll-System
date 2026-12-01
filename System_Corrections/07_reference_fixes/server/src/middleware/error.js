import { AppError } from '../shared/errors/AppError.js';

function mapError(err) {
  if (err instanceof AppError) return err;

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return new AppError(409, 'DUPLICATE', `Duplicate value for ${field}`);
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new AppError(422, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err?.name === 'CastError') {
    return new AppError(400, 'INVALID_ID', 'Invalid identifier');
  }

  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const mapped = mapError(err);

  if (mapped.status >= 500) {
    console.error({
      requestId: req.id,
      name: err?.name,
      message: err?.message,
    });
  }

  const body = {
    success: false,
    error: {
      code: mapped.code,
      message: mapped.status >= 500 ? 'Something went wrong' : mapped.message,
    },
  };

  if (mapped.details) body.error.details = mapped.details;

  return res.status(mapped.status).json(body);
}
