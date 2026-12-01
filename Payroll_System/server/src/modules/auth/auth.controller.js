import * as authService from './auth.service.js';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from './auth.cookies.js';
import { unauthorized } from '../../shared/errors/AppError.js';
import { sendData } from '../../shared/http/respond.js';

export async function login(req, res) {
  const result = await authService.login(req.validated.body);
  setAuthCookies(res, result.tokens);
  sendData(res, { user: result.user });
}

export async function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) {
    throw unauthorized('UNAUTHENTICATED', 'Refresh session is missing');
  }

  const result = await authService.refresh(token);
  setAuthCookies(res, result.tokens);
  sendData(res, { user: result.user });
}

export async function logout(req, res) {
  await authService.logout(req.user.id);
  clearAuthCookies(res);
  sendData(res, null);
}
