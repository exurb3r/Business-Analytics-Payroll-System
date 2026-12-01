import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { unauthorized } from '../../shared/errors/AppError.js';

function userIdOf(user) {
  return String(user._id ?? user.id);
}

function sign(user, secret, expiresIn, type) {
  return jwt.sign(
    {
      sub: userIdOf(user),
      role: user.role,
      tokenVersion: Number(user.tokenVersion ?? 0),
      type,
    },
    secret,
    { expiresIn }
  );
}

export function signAccessToken(user) {
  return sign(user, env.accessTokenSecret, env.accessTokenTtl, 'access');
}

export function signRefreshToken(user) {
  return sign(user, env.refreshTokenSecret, env.refreshTokenTtl, 'refresh');
}

export function signAuthTokens(user) {
  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
  };
}

function verify(token, secret, expectedType) {
  try {
    const payload = jwt.verify(token, secret);
    if (payload.type !== expectedType) {
      throw unauthorized('INVALID_TOKEN', 'Session token is not valid for this operation');
    }
    return payload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw unauthorized('TOKEN_EXPIRED', 'Session has expired');
    }
    if (error.name === 'AppError') throw error;
    throw unauthorized('INVALID_TOKEN', 'Session is invalid');
  }
}

export function verifyAccess(token) {
  return verify(token, env.accessTokenSecret, 'access');
}

export function verifyRefresh(token) {
  return verify(token, env.refreshTokenSecret, 'refresh');
}
