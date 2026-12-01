import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { User } from '../../src/modules/users/user.model.js';
import { AuditLog } from '../../src/modules/audit/auditLog.model.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';
import {
  DEFAULT_PASSWORD,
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

async function adminLogin() {
  await makeUser({
    email: 'admin@example.com',
    role: ROLES.ADMIN,
    mustChangePassword: false,
  });
  return loginAs(app, 'admin@example.com');
}

describe('admin user administration', () => {
  it('creates an account with a forced password change and no hash in the response', async () => {
    const admin = await adminLogin();

    const response = await request(app)
      .post('/api/users')
      .set('Cookie', admin.cookieHeader)
      .send({
        email: 'employee@example.com',
        password: NEW_PASSWORD,
        role: ROLES.USER,
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      email: 'employee@example.com',
      role: 'user',
      isActive: true,
      mustChangePassword: true,
    });
    expect(hasPasswordHash(response.body)).toBe(false);
  });

  it('returns 409 DUPLICATE for a duplicate email', async () => {
    const admin = await adminLogin();
    const body = {
      email: 'employee@example.com',
      password: NEW_PASSWORD,
      role: ROLES.USER,
    };

    await request(app)
      .post('/api/users')
      .set('Cookie', admin.cookieHeader)
      .send(body)
      .expect(201);

    const duplicate = await request(app)
      .post('/api/users')
      .set('Cookie', admin.cookieHeader)
      .send(body);

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');
  });

  it('lists users with search, role, active filters and safe DTOs', async () => {
    const admin = await adminLogin();
    await makeUser({ email: 'zoe@example.com', role: ROLES.USER });

    const response = await request(app)
      .get('/api/users?q=zoe&role=user&isActive=true&page=1&limit=10')
      .set('Cookie', admin.cookieHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].email).toBe('zoe@example.com');
    expect(response.body.meta).toMatchObject({ page: 1, limit: 10, total: 1 });
    expect(hasPasswordHash(response.body)).toBe(false);
  });

  it('returns 403 on every /api/users admin route for an employee', async () => {
    await makeUser({ email: 'employee@example.com', role: ROLES.USER });
    const employee = await loginAs(app, 'employee@example.com');

    const list = await request(app)
      .get('/api/users')
      .set('Cookie', employee.cookieHeader);
    const create = await request(app)
      .post('/api/users')
      .set('Cookie', employee.cookieHeader)
      .send({ email: 'x@example.com', password: NEW_PASSWORD, role: 'user' });
    const role = await request(app)
      .patch('/api/users/64b000000000000000000001/role')
      .set('Cookie', employee.cookieHeader)
      .send({ role: 'admin' });

    expect([list.status, create.status, role.status]).toEqual([403, 403, 403]);
    expect(list.body.error.code).toBe('FORBIDDEN');
  });

  it('prevents demoting or deactivating the last active admin', async () => {
    const admin = await adminLogin();
    const adminUser = await User.findOne({ email: 'admin@example.com' });

    const demote = await request(app)
      .patch(`/api/users/${adminUser._id}/role`)
      .set('Cookie', admin.cookieHeader)
      .send({ role: ROLES.USER });

    const deactivate = await request(app)
      .patch(`/api/users/${adminUser._id}/status`)
      .set('Cookie', admin.cookieHeader)
      .send({ isActive: false });

    expect(demote.status).toBe(409);
    expect(demote.body.error.code).toBe('LAST_ADMIN');
    expect(deactivate.status).toBe(409);
    expect(deactivate.body.error.code).toBe('LAST_ADMIN');
  });

  it('allows demoting an admin when another active admin remains and writes audit', async () => {
    const admin = await adminLogin();
    const second = await makeUser({
      email: 'second-admin@example.com',
      role: ROLES.ADMIN,
      mustChangePassword: false,
    });

    const response = await request(app)
      .patch(`/api/users/${second._id}/role`)
      .set('Cookie', admin.cookieHeader)
      .send({ role: ROLES.USER });

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe('user');

    const audit = await AuditLog.findOne({
      action: 'user.role.update',
      entityId: second._id,
    });
    expect(audit).not.toBeNull();
    expect(audit.before).toMatchObject({ role: 'admin' });
    expect(audit.after).toMatchObject({ role: 'user' });
  });

  it('rejects unsupported fields on the self profile endpoint', async () => {
    const admin = await adminLogin();

    const response = await request(app)
      .patch('/api/users/me')
      .set('Cookie', admin.cookieHeader)
      .send({ role: 'admin' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
