import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    return await User.create({ name, email, passwordHash });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with that email already exists');
    }
    throw error;
  }
}

export async function authenticateUser(email, password) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = user && (await bcrypt.compare(password, user.passwordHash));

  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  return user;
}

export async function revokeSession(token) {
  if (!token) return;

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'devtrack',
      audience: 'devtrack-api',
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return;
    throw error;
  }

  if (
    typeof decoded.sub !== 'string' ||
    !Number.isInteger(decoded.sessionVersion) ||
    decoded.sessionVersion < 0
  ) {
    return;
  }

  await User.updateOne(
    { _id: decoded.sub, sessionVersion: decoded.sessionVersion },
    { $inc: { sessionVersion: 1 } },
  );
}

export async function saveUserProfile(user, updates) {
  if (updates.name !== undefined) user.name = updates.name;
  if (updates.email !== undefined) user.email = updates.email;

  try {
    return await user.save();
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with that email already exists');
    }
    throw error;
  }
}
