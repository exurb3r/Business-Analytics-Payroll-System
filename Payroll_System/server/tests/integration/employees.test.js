import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { AuditLog } from '../../src/modules/audit/auditLog.model.js';
import { signAccessToken } from '../../src/modules/auth/auth.tokens.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import { todayKey } from '../../src/shared/utils/dates.js';
import { startTestMongo, stopTestMongo } from '../setup/mongo.js';
import {
  DEFAULT_PASSWORD,
  hasPasswordHash,
  loginAs,
  makeUser,
} from './authTestUtils.js';

const EMPLOYEE_PASSWORD = 'temporary-1234';
const BANK_ACCOUNT_NUMBER = '1234567890';

beforeAll(async () => {
  const uri = await startTestMongo();
  await mongoose.connect(uri);
  await Promise.all([User.init(), Employee.init(), AuditLog.init()]);
}, 240000);

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await stopTestMongo();
});

function employeePayload(overrides = {}) {
  return {
    email: 'juan@example.com',
    password: EMPLOYEE_PASSWORD,
    employeeNo: 'EMP-0001',
    firstName: 'Juan',
    middleName: 'Santos',
    lastName: 'Dela Cruz',
    department: 'Finance',
    position: 'Payroll Officer',
    employmentType: 'full-time',
    dateHired: '2026-01-15',
    payType: 'monthly',
    baseRateMinor: 2600000,
    schedule: {
      workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      hoursPerDay: 8,
      nightShift: false,
    },
    ...overrides,
  };
}

function bearerFor(user) {
  return `Bearer ${signAccessToken(user)}`;
}

async function adminSession() {
  const user = await makeUser({
    email: 'admin@example.com',
    role: ROLES.ADMIN,
    mustChangePassword: false,
  });
  return { user, header: bearerFor(user) };
}

function createEmployee(admin, overrides = {}) {
  return request(app)
    .post('/api/employees')
    .set('Authorization', admin.header)
    .send(employeePayload(overrides));
}

async function createdEmployee(admin) {
  const response = await createEmployee(admin);
  expect(response.status).toBe(201);
  return response.body.data;
}

function patchEmployee(admin, id, body) {
  return request(app)
    .patch(`/api/employees/${id}`)
    .set('Authorization', admin.header)
    .send(body);
}

describe('employee administration', () => {
  it('creates the login and employee record together without secrets', async () => {
    const admin = await adminSession();
    const response = await createEmployee(admin);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      email: 'juan@example.com',
      employeeNo: 'EMP-0001',
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      department: 'Finance',
      position: 'Payroll Officer',
      employmentType: 'full-time',
      dateHired: '2026-01-15',
      payType: 'monthly',
      baseRateMinor: 2600000,
      status: 'active',
      contact: { phone: '', address: '' },
    });
    expect(hasPasswordHash(response.body)).toBe(false);
    expect(JSON.stringify(response.body)).not.toContain('accountNumber');

    const user = await User.findOne({ email: 'juan@example.com' }).select(
      '+passwordHash'
    );
    expect(user.role).toBe(ROLES.USER);
    expect(user.mustChangePassword).toBe(true);
    expect(user.isActive).toBe(true);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$/);

    const employee = await Employee.findOne({ employeeNo: 'EMP-0001' });
    expect(String(employee.userId)).toBe(String(user._id));

    const audit = await AuditLog.findOne({ action: 'employee.create' });
    expect(audit).not.toBeNull();
    expect(String(audit.actorId)).toBe(String(admin.user._id));
    expect(audit.entity).toBe('employees');
    expect(String(audit.entityId)).toBe(String(employee._id));
  });

  it('rejects a duplicate email', async () => {
    const admin = await adminSession();
    await createEmployee(admin);

    const duplicate = await createEmployee(admin, { employeeNo: 'EMP-0002' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');
    expect(duplicate.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'email', message: 'already exists' }])
    );
  });

  it('rejects a duplicate employee number and rolls the new login back', async () => {
    const admin = await adminSession();
    await createEmployee(admin);

    const duplicate = await createEmployee(admin, {
      email: 'other@example.com',
      employeeNo: 'EMP-0001',
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');
    expect(await User.exists({ email: 'other@example.com' })).toBeNull();
  });

  it('rejects an empty work week', async () => {
    const admin = await adminSession();
    const input = employeePayload();

    const response = await createEmployee(admin, {
      schedule: { ...input.schedule, workDays: [] },
    });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a fractional base rate', async () => {
    const admin = await adminSession();
    const response = await createEmployee(admin, { baseRateMinor: 1234.56 });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects an unknown role key', async () => {
    const admin = await adminSession();
    const response = await createEmployee(admin, { role: 'admin' });

    expect(response.status).toBe(422);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'role', message: 'Unknown field' }])
    );
  });

  it('lists and reads employees without bank data or password hashes', async () => {
    const admin = await adminSession();
    const created = await createdEmployee(admin);

    const bank = await patchEmployee(admin, created.id, {
      bank: {
        bankName: 'BPI',
        accountName: 'Juan Dela Cruz',
        accountNumber: BANK_ACCOUNT_NUMBER,
      },
    });
    expect(bank.status).toBe(200);

    const list = await request(app)
      .get('/api/employees?q=EMP-0001&status=active&page=1&limit=10')
      .set('Authorization', admin.header);

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].email).toBe('juan@example.com');
    expect(list.body.meta).toMatchObject({ page: 1, limit: 10, total: 1 });

    const byEmail = await request(app)
      .get('/api/employees?q=juan%40example.com')
      .set('Authorization', admin.header);
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.data).toHaveLength(1);

    const detail = await request(app)
      .get(`/api/employees/${created.id}`)
      .set('Authorization', admin.header);
    expect(detail.status).toBe(200);

    for (const response of [list, byEmail, detail]) {
      const serialized = JSON.stringify(response.body);
      expect(serialized).not.toContain('accountNumberEncrypted');
      expect(serialized).not.toContain('passwordHash');
      expect(serialized).not.toContain(BANK_ACCOUNT_NUMBER);
    }
  });

  it('reveals bank details to admins only and writes one masked audit row', async () => {
    const admin = await adminSession();
    const created = await createdEmployee(admin);

    await patchEmployee(admin, created.id, {
      bank: {
        bankName: 'BPI',
        accountName: 'Juan Dela Cruz',
        accountNumber: BANK_ACCOUNT_NUMBER,
      },
    });

    // Omitting accountNumber must keep the encrypted value.
    await patchEmployee(admin, created.id, {
      bank: { bankName: 'BPI', accountName: 'Juan Dela Cruz' },
    });

    const stored = await Employee.findById(created.id).select('+bank');
    expect(stored.bank.accountNumberEncrypted).toMatch(/^v1:/);
    expect(stored.bank.accountNumberEncrypted).not.toContain(BANK_ACCOUNT_NUMBER);

    const reveal = await request(app)
      .get(`/api/employees/${created.id}/bank`)
      .set('Authorization', admin.header);
    expect(reveal.status).toBe(200);
    expect(reveal.body.data).toEqual({
      bankName: 'BPI',
      accountName: 'Juan Dela Cruz',
      accountNumber: BANK_ACCOUNT_NUMBER,
    });
    expect(reveal.headers['cache-control']).toContain('no-store');

    const employeeUser = await User.findOne({ email: 'juan@example.com' });
    const forbidden = await request(app)
      .get(`/api/employees/${created.id}/bank`)
      .set('Authorization', bearerFor(employeeUser));
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const audits = await AuditLog.find({ action: 'employee.bank.reveal' });
    expect(audits).toHaveLength(1);
    expect(String(audits[0].actorId)).toBe(String(admin.user._id));
    expect(audits[0].after.accountNumber).toBe('•••• 7890');
    expect(JSON.stringify(audits[0].toObject())).not.toContain(BANK_ACCOUNT_NUMBER);
  });

  it('applies salary changes immediately and audits the effective date', async () => {
    const admin = await adminSession();
    const created = await createdEmployee(admin);

    const emailChange = await patchEmployee(admin, created.id, {
      email: 'other@example.com',
    });
    expect(emailChange.status).toBe(422);

    const response = await patchEmployee(admin, created.id, {
      baseRateMinor: 3000000,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.baseRateMinor).toBe(3000000);

    const audit = await AuditLog.findOne({ action: 'employee.salary.update' });
    expect(audit).not.toBeNull();
    expect(String(audit.actorId)).toBe(String(admin.user._id));
    expect(audit.before.baseRateMinor).toBe(2600000);
    expect(audit.after.baseRateMinor).toBe(3000000);
    expect(audit.after.effectiveFrom).toBe(todayKey());

    const [year, month, day] = todayKey().split('-').map(Number);
    const future = new Date(Date.UTC(year, month - 1, day + 2))
      .toISOString()
      .slice(0, 10);
    const rejected = await patchEmployee(admin, created.id, {
      baseRateMinor: 3500000,
      effectiveFrom: future,
    });
    expect(rejected.status).toBe(422);
    expect(rejected.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'effectiveFrom', message: expect.any(String) }])
    );

    const stored = await Employee.findById(created.id);
    expect(stored.baseRateMinor).toBe(3000000);
  });

  it('disables the linked login when the employee is deactivated', async () => {
    const admin = await adminSession();
    const created = await createdEmployee(admin);

    const before = await loginAs(app, 'juan@example.com', EMPLOYEE_PASSWORD);
    expect(before.response.status).toBe(200);

    const response = await patchEmployee(admin, created.id, { status: 'inactive' });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('inactive');

    const blocked = await loginAs(app, 'juan@example.com', EMPLOYEE_PASSWORD);
    expect(blocked.response.status).toBe(401);

    const user = await User.findOne({ email: 'juan@example.com' });
    expect(user.isActive).toBe(false);

    const audit = await AuditLog.findOne({ action: 'employee.status.update' });
    expect(audit).not.toBeNull();
    expect(audit.after).toMatchObject({ status: 'inactive', userActive: false });

    const reactivated = await patchEmployee(admin, created.id, { status: 'active' });
    expect(reactivated.status).toBe(200);

    const stillBlocked = await loginAs(app, 'juan@example.com', EMPLOYEE_PASSWORD);
    expect(stillBlocked.response.status).toBe(401);
  });

  it('serves the linked employee self profile and allows contact edits only', async () => {
    const admin = await adminSession();
    const created = await createdEmployee(admin);
    const user = await User.findOne({ email: 'juan@example.com' });
    const header = bearerFor(user);

    const me = await request(app)
      .get('/api/employees/me')
      .set('Authorization', header);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(created.id);
    expect(me.body.data.contact).toEqual({ phone: '', address: '' });

    const contact = await request(app)
      .patch('/api/employees/me')
      .set('Authorization', header)
      .send({ contact: { phone: '0917 555 0100', address: 'Manila' } });
    expect(contact.status).toBe(200);
    expect(contact.body.data.contact).toEqual({
      phone: '0917 555 0100',
      address: 'Manila',
    });

    const salary = await request(app)
      .patch('/api/employees/me')
      .set('Authorization', header)
      .send({ baseRateMinor: 1 });
    expect(salary.status).toBe(422);

    const adminMe = await request(app)
      .get('/api/employees/me')
      .set('Authorization', admin.header);
    expect(adminMe.status).toBe(404);
    expect(adminMe.body.error.code).toBe('NOT_FOUND');
  });

  it('links an existing user account without creating a second login', async () => {
    const admin = await adminSession();
    const user = await makeUser({
      email: 'linked@example.com',
      role: ROLES.USER,
    });
    const { email, password, ...rest } = employeePayload({ employeeNo: 'EMP-0009' });

    const response = await request(app)
      .post('/api/employees')
      .set('Authorization', admin.header)
      .send({ ...rest, userId: String(user._id) });

    expect(response.status).toBe(201);
    expect(response.body.data.userId).toBe(String(user._id));
    expect(response.body.data.email).toBe('linked@example.com');

    const storedUser = await User.findOne({ email: 'linked@example.com' });
    expect(storedUser.mustChangePassword).toBe(false);
    expect(await User.countDocuments({ email: 'linked@example.com' })).toBe(1);

    const duplicate = await request(app)
      .post('/api/employees')
      .set('Authorization', admin.header)
      .send({ ...rest, employeeNo: 'EMP-0010', userId: String(user._id) });
    expect(duplicate.status).toBe(409);
  });

  it('validates the employee id and requires authentication', async () => {
    const admin = await adminSession();

    const unauthenticated = await request(app).get('/api/employees');
    expect(unauthenticated.status).toBe(401);

    const invalid = await request(app)
      .get('/api/employees/not-an-id')
      .set('Authorization', admin.header);
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});
