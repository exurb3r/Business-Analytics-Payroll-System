import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';
import {
  hasPasswordHash,
  loginAs,
  makeUser,
} from './authTestUtils.js';

beforeAll(async () => {
  await connectTestDb();
}, 180000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

const NEW_PASSWORD = 'temporary-1234';

async function signInAsAdminAndUser() {
  await makeUser({
    email: 'admin@example.com',
    role: ROLES.ADMIN,
    mustChangePassword: false,
  });
  const employee = await makeUser({
    email: 'employee@example.com',
    role: ROLES.USER,
    mustChangePassword: false,
  });

  return {
    admin: await loginAs(app, 'admin@example.com'),
    employee: await loginAs(app, 'employee@example.com'),
    employeeId: employee._id.toString(),
  };
}

describe('permission matrix', () => {
  it('returns 401, 403, then 200 for GET /api/users', async () => {
    const { admin, employee } = await signInAsAdminAndUser();

    const anonymous = await request(app).get('/api/users');
    const user = await request(app)
      .get('/api/users')
      .set('Cookie', employee.cookieHeader);
    const allowed = await request(app)
      .get('/api/users')
      .set('Cookie', admin.cookieHeader);

    expect(anonymous.status).toBe(401);
    expect(user.status).toBe(403);
    expect(allowed.status).toBe(200);
    expect(hasPasswordHash(allowed.body)).toBe(false);
  });

  it('returns 401, 403, then 201 for POST /api/users', async () => {
    const { admin, employee } = await signInAsAdminAndUser();

    const body = {
      email: 'new@example.com',
      password: NEW_PASSWORD,
      role: ROLES.USER,
    };

    const anonymous = await request(app).post('/api/users').send(body);
    const user = await request(app)
      .post('/api/users')
      .set('Cookie', employee.cookieHeader)
      .send(body);
    const allowed = await request(app)
      .post('/api/users')
      .set('Cookie', admin.cookieHeader)
      .send(body);

    expect(anonymous.status).toBe(401);
    expect(user.status).toBe(403);
    expect(allowed.status).toBe(201);
    expect(hasPasswordHash(allowed.body)).toBe(false);
  });

  it('returns 403 for an employee changing a role and 200 for an admin', async () => {
    const { admin, employee, employeeId } = await signInAsAdminAndUser();

    const denied = await request(app)
      .patch(`/api/users/${employeeId}/role`)
      .set('Cookie', employee.cookieHeader)
      .send({ role: ROLES.ADMIN });

    const allowed = await request(app)
      .patch(`/api/users/${employeeId}/role`)
      .set('Cookie', admin.cookieHeader)
      .send({ role: ROLES.ADMIN });

    expect(denied.status).toBe(403);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.role).toBe('admin');
  });

  it('allows both roles to read /api/users/me with no hash', async () => {
    const { admin, employee } = await signInAsAdminAndUser();

    const adminMe = await request(app)
      .get('/api/users/me')
      .set('Cookie', admin.cookieHeader);
    const employeeMe = await request(app)
      .get('/api/users/me')
      .set('Cookie', employee.cookieHeader);

    expect(adminMe.status).toBe(200);
    expect(employeeMe.status).toBe(200);
    expect(employeeMe.body.data.role).toBe('user');
    expect(hasPasswordHash(employeeMe.body)).toBe(false);
  });
});
