import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const stateChangingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requireAllowedOrigin(request, _response, next) {
  if (!stateChangingMethods.has(request.method)) {
    next();
    return;
  }

  const origin = request.get('origin');
  if (!origin || !config.clientOrigins.includes(origin)) {
    next(new ApiError(403, 'Request origin is not allowed'));
    return;
  }

  next();
}
