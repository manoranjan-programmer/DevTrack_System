import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { extractSessionToken } from '../controllers/authController.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export async function requireAuth(request, _response, next) {
  const token = extractSessionToken(request);
  if (!token) {
    next(new ApiError(401, 'Authentication required'));
    return;
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'devtrack',
      audience: 'devtrack-api',
    });
  } catch {
    next(new ApiError(401, 'Authentication required'));
    return;
  }

  if (
    typeof decoded.sub !== 'string' ||
    !Number.isInteger(decoded.sessionVersion) ||
    decoded.sessionVersion < 0
  ) {
    next(new ApiError(401, 'Authentication required'));
    return;
  }

  try {
    const user = await User.findById(decoded.sub);
    if (!user || decoded.sessionVersion !== user.sessionVersion) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }

    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
