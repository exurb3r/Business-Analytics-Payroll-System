import { ROUTES } from '../../config/routes.js';

export function safeNext(value, fallback = ROUTES.dashboard) {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}

export function loginPath(pathname = '', search = '') {
  const next = `${pathname}${search}`;
  if (!next || next === ROUTES.login) return ROUTES.login;
  return `${ROUTES.login}?next=${encodeURIComponent(next)}`;
}

export function changePasswordPath(next) {
  return next && next !== ROUTES.dashboard
    ? `${ROUTES.changePassword}?next=${encodeURIComponent(next)}`
    : ROUTES.changePassword;
}
