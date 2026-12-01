import request from 'supertest';
import { User } from '../../src/modules/users/user.model.js';
import { hashPassword } from '../../src/modules/auth/auth.password.js';
import { ROLES } from '../../src/shared/constants/roles.js';

export const DEFAULT_PASSWORD = 'password-1234';

export async function makeUser({
  email,
  password = DEFAULT_PASSWORD,
  role = ROLES.USER,
  isActive = true,
  mustChangePassword = false,
}) {
  return User.create({
    email,
    passwordHash: await hashPassword(password),
    role,
    isActive,
    mustChangePassword,
  });
}

export async function loginAs(app, email, password = DEFAULT_PASSWORD) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email, password });

  const cookies = []
    .concat(response.headers['set-cookie'] ?? [])
    .map((cookie) => cookie.split(';')[0]);

  return {
    response,
    cookies,
    cookieHeader: cookies.join('; '),
  };
}

export function cookieNamed(cookies, name) {
  return cookies.find((cookie) => cookie.startsWith(`${name}=`)) ?? '';
}

export function hasPasswordHash(value) {
  return JSON.stringify(value).includes('passwordHash');
}
