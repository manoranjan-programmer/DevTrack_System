import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(_request, _response, next) {
  next(new ApiError(404, 'Resource not found'));
}

export function errorHandler(error, _request, response, _next) {
  if (
    error instanceof mongoose.Error.ValidationError ||
    error instanceof mongoose.Error.CastError
  ) {
    response.status(400).json({
      success: false,
      message: 'Request validation failed',
    });
    return;
  }

  if (error?.code === 11000) {
    response.status(409).json({
      success: false,
      message: 'A record with that value already exists',
    });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    response.status(400).json({
      success: false,
      message: 'Invalid JSON request body',
    });
    return;
  }

  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details ? { errors: error.details } : {}),
    });
    return;
  }

  console.error(error);
  response.status(500).json({
    success: false,
    message: 'An unexpected error occurred',
  });
}
