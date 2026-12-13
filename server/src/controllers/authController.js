import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import {
  authenticateUser,
  registerUser,
  revokeSession,
  saveUserProfile,
} from '../services/authService.js';
import { toUserResponse } from '../utils/userResponse.js';

const isProduction = config.nodeEnv === 'production';

const baseCookieOptions = Object.freeze({
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'none' : 'strict',
  path: '/api/v1',
});

const cookieOptions = Object.freeze({
  ...baseCookieOptions,
  maxAge: config.jwtCookieMaxAge,
});

export function extractSessionToken(request) {
  const authorization = request.get('authorization');
  if (authorization && authorization.startsWith('Bearer ')) {
    const bearerToken = authorization.slice(7).trim();
    if (bearerToken) return bearerToken;
  }
  return request.cookies?.[config.jwtCookieName];
}

function setSessionCookie(response, user) {
  const token = jwt.sign({ sessionVersion: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    issuer: 'devtrack',
    audience: 'devtrack-api',
  });

  response.cookie(config.jwtCookieName, token, cookieOptions);
  return token;
}

function clearSessionCookie(response) {
  response.clearCookie(config.jwtCookieName, baseCookieOptions);
}

export async function register(request, response) {
  const user = await registerUser(request.validatedBody);
  const token = setSessionCookie(response, user);
  response.status(201).json({
    success: true,
    message: 'Account created',
    data: { user: toUserResponse(user), token },
  });
}

export async function login(request, response) {
  const { email, password } = request.validatedBody;
  const user = await authenticateUser(email, password);
  const token = setSessionCookie(response, user);
  response.status(200).json({
    success: true,
    message: 'Signed in',
    data: { user: toUserResponse(user), token },
  });
}

export async function logout(request, response) {
  await revokeSession(extractSessionToken(request));
  clearSessionCookie(response);
  response.status(200).json({
    success: true,
    message: 'Signed out',
    data: null,
  });
}

export function getCurrentUser(request, response) {
  response.status(200).json({
    success: true,
    data: { user: toUserResponse(request.user) },
  });
}

export async function updateProfile(request, response) {
  const user = await saveUserProfile(request.user, request.validatedBody);

  response.status(200).json({
    success: true,
    message: 'Profile updated',
    data: { user: toUserResponse(user) },
  });
}
