import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import {
  authenticateUser,
  registerUser,
  revokeSession,
  saveUserProfile,
} from '../services/authService.js';
import { toUserResponse } from '../utils/userResponse.js';

const baseCookieOptions = Object.freeze({
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'strict',
  path: '/api/v1',
});

const cookieOptions = Object.freeze({
  ...baseCookieOptions,
  maxAge: config.jwtCookieMaxAge,
});

function setSessionCookie(response, user) {
  const token = jwt.sign({ sessionVersion: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    issuer: 'devtrack',
    audience: 'devtrack-api',
  });

  response.cookie(config.jwtCookieName, token, cookieOptions);
}

function clearSessionCookie(response) {
  response.clearCookie(config.jwtCookieName, baseCookieOptions);
}

export async function register(request, response) {
  const user = await registerUser(request.validatedBody);
  setSessionCookie(response, user);
  response.status(201).json({
    success: true,
    message: 'Account created',
    data: { user: toUserResponse(user) },
  });
}

export async function login(request, response) {
  const { email, password } = request.validatedBody;
  const user = await authenticateUser(email, password);
  setSessionCookie(response, user);
  response.status(200).json({
    success: true,
    message: 'Signed in',
    data: { user: toUserResponse(user) },
  });
}

export async function logout(request, response) {
  await revokeSession(request.cookies?.[config.jwtCookieName]);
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
