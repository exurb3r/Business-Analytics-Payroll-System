import * as userService from './user.service.js';
import * as authService from '../auth/auth.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { clearAuthCookies } from '../auth/auth.cookies.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  const result = await userService.listUsers(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function create(req, res) {
  const user = await userService.createUser(req.validated.body);
  sendData(res, user, 201);
}

export async function updateRole(req, res) {
  const user = await userService.updateRole(
    req.validated.params.id,
    req.validated.body.role,
    requestActor(req)
  );
  sendData(res, user);
}

export async function updateStatus(req, res) {
  const user = await userService.updateStatus(
    req.validated.params.id,
    req.validated.body.isActive,
    requestActor(req)
  );
  sendData(res, user);
}

export async function me(req, res) {
  sendData(res, await userService.getMe(req.user.id));
}

export async function updateMe(req, res) {
  sendData(res, await userService.updateMe(req.user.id));
}

export async function changePassword(req, res) {
  await authService.changePassword(req.user.id, req.validated.body);
  clearAuthCookies(res);
  sendData(res, null);
}
