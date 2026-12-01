import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../shared/errors/AppError.js';
import { zodDetails } from '../shared/utils/zodDetails.js';

function fieldDetailsFromMongoose(error) {
  return Object.values(error.errors ?? {}).map((entry) => ({
    field: entry.path,
    message: entry.message,
  }));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  res.locals.errorName = error.name;

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Unexpected error';
  let details;

  if (error instanceof AppError) {
    status = error.status;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof ZodError || error.name === 'ZodError') {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = zodDetails(error);
  } else if (error.name === 'ValidationError' && error.errors) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = fieldDetailsFromMongoose(error);
  } else if (error.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    message = 'A record with this value already exists';
    details = Object.keys(error.keyPattern ?? error.keyValue ?? {}).map((field) => ({
      field,
      message: 'already exists',
    }));
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body is not valid JSON';
  }

  if (status >= 500 && !env.isTest) {
    console.error(
      JSON.stringify({
        level: 'error',
        requestId: req.id,
        name: error.name,
      })
    );
  }

  const body = {
    success: false,
    error: { code, message },
  };

  if (details && details.length > 0) body.error.details = details;
  if (env.nodeEnv === 'development') {
    body.error.requestId = req.id;
    if (status >= 500) body.error.stack = error.stack;
  }

  return res.status(status).json(body);
}
