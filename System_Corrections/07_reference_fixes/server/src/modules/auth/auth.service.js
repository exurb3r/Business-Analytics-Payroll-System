import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { User } from '../users/user.model.js';
import { Employee } from '../employees/employee.model.js';
import { unauthorized } from '../../shared/errors/AppError.js';
import {
  ACCESS_COOKIE_MAX_AGE_MS,
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
} from './auth.constants.js';

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
  };
}

export async function toSafeUser(user) {
  // The link is stored once, on employees.userId. Do not duplicate it on users.
  const employee = await Employee.findOne({ userId: user._id }).select('_id').lean();
  return {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    employeeId: employee?._id ? employee._id.toString() : null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

function signTokens(user) {
  const payload = {
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: Number(user.tokenVersion || 0),
  };

  const access = jwt.sign(payload, env.accessTokenSecret, {
    expiresIn: env.accessTokenTtl,
  });
  const refresh = jwt.sign(
    { sub: user._id.toString(), tokenVersion: Number(user.tokenVersion || 0) },
    env.refreshTokenSecret,
    { expiresIn: env.refreshTokenTtl }
  );

  return { access, refresh };
}

export function setAuthCookies(res, tokens) {
  res.cookie(ACCESS_COOKIE_NAME, tokens.access, {
    ...cookieBase(),
    maxAge: ACCESS_COOKIE_MAX_AGE_MS,
  });
  res.cookie(REFRESH_COOKIE_NAME, tokens.refresh, {
    ...cookieBase(),
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE_NAME, cookieBase());
  res.clearCookie(REFRESH_COOKIE_NAME, cookieBase());
}

export async function login({ email, password }) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || !password) throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');

  const user = await User.findOne({ email: normalized }).select('+passwordHash');
  if (!user || !user.isActive) {
    throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  user.lastLoginAt = new Date();
  await user.save();

  return { user: await toSafeUser(user), tokens: signTokens(user) };
}

export async function refresh(refreshToken) {
  if (!refreshToken) {
    throw unauthorized('REFRESH_REQUIRED', 'Refresh token is required');
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.refreshTokenSecret);
  } catch (err) {
    throw unauthorized(
      err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      'Session is invalid or expired'
    );
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
  }
  if (Number(payload.tokenVersion || 0) !== Number(user.tokenVersion || 0)) {
    throw unauthorized('TOKEN_REVOKED', 'Session has been revoked');
  }

  // Rotate the refresh token: the old refresh token becomes invalid immediately.
  user.tokenVersion = Number(user.tokenVersion || 0) + 1;
  await User.updateOne({ _id: user._id }, { $set: { tokenVersion: user.tokenVersion } });

  return { user: await toSafeUser(user), tokens: signTokens(user) };
}

export async function logout(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    throw unauthorized('INVALID_CREDENTIALS', 'Current and new password are required');
  }
  if (String(newPassword).length < 12) {
    throw unauthorized('WEAK_PASSWORD', 'New password must be at least 12 characters');
  }

  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.isActive) {
    throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw unauthorized('INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.bcryptRounds);
  user.mustChangePassword = false;
  user.tokenVersion = Number(user.tokenVersion || 0) + 1;
  await user.save();

  return await toSafeUser(user);
}
