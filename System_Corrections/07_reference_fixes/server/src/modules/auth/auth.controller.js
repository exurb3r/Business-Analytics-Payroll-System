import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { unauthorized } from '../../shared/errors/AppError.js';
import {
  changePassword,
  clearAuthCookies,
  login,
  logout,
  refresh,
  setAuthCookies,
} from './auth.service.js';
import { REFRESH_COOKIE_NAME } from './auth.constants.js';

export const loginController = asyncHandler(async (req, res) => {
  const { user, tokens } = await login(req.body);
  setAuthCookies(res, tokens);
  res.status(200).json({ success: true, data: { user } });
});

export const refreshController = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  const { user, tokens } = await refresh(token);
  setAuthCookies(res, tokens);
  res.status(200).json({ success: true, data: { user } });
});

export const logoutController = asyncHandler(async (req, res) => {
  if (!req.user?.id) throw unauthorized();
  await logout(req.user.id);
  clearAuthCookies(res);
  res.status(200).json({ success: true, data: null });
});

export const meController = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: req.user } });
});

export const changePasswordController = asyncHandler(async (req, res) => {
  if (!req.user?.id) throw unauthorized();
  const safeUser = await changePassword(req.user.id, req.body);
  clearAuthCookies(res);
  res.status(200).json({ success: true, data: { user: safeUser } });
});
