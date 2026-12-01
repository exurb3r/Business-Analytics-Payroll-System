import { env } from '../../config/env.js';

export const ACCESS_COOKIE_NAME = 'ba_access';
export const REFRESH_COOKIE_NAME = 'ba_refresh';

const FALLBACK_ACCESS_MS = 15 * 60 * 1000;
const FALLBACK_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

export function durationToMs(value, fallback) {
  const match = /^(\d+)(s|m|h|d)$/.exec(String(value ?? '').trim());
  if (!match) return fallback;

  const amount = Number(match[1]);
  const factors = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return amount * factors[match[2]];
}

function baseOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
  };
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...baseOptions(),
    maxAge: durationToMs(env.accessTokenTtl, FALLBACK_ACCESS_MS),
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...baseOptions(),
    maxAge: durationToMs(env.refreshTokenTtl, FALLBACK_REFRESH_MS),
  });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE_NAME, baseOptions());
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions());
}
