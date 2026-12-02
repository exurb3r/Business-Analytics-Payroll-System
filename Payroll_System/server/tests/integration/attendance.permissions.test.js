import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import app from '../../src/app.js';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { Attendance } from '../../src/modules/attendance/attendance.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { seedSettings } from '../../src/modules/settings/settings.seed.js';
import { signAccessToken } from '../../src/modules/auth/auth.tokens.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Promise.all([
    User.init(),
    Employee.init(),
    Attendance.init(),
    Settings.init(),
  ]);
}, 120000);

beforeEach(async () => {
  await seedSettings();
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

const schedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: false,
};

function bearerFor(user) {
  return `Bearer ${signAccessToken(user)}`;
}

async function makeAccount({ email, role = ROLES.USER }) {
  const user = await User.create({
    email,
    passwordHash: 'test-hash',
    role,
  });
  return { user, header: bearerFor(user) };
}

async function makeEmployee({ email, employeeNo }) {
  const account = await makeAccount({ email });
  const employee = await Employee.create({
    userId: account.user._id,
    employeeNo,
    firstName: 'Test',
    lastName: employeeNo,
    department: 'Operations',
    position: 'Staff',
    employmentType: 'full-time',
    dateHired: new Date('2026-01-01T00:00:00.000Z'),
    payType: 'monthly',
    baseRateMinor: 2600000,
    schedule,
  });
  return { ...account, employee };
}

function body(overrides = {}) {
  return {
    date: '2026-12-01',
    timeIn: '08:00',
    timeOut: '17:00',
    breakMinutes: 60,
    isAbsent: false,
    note: '',
    ...overrides,
  };
}

async function submit(header, overrides = {}) {
  return request(app)
    .post('/api/attendance/me')
    .set('Authorization', header)
    .send(body(overrides));
}

describe('attendance permissions', () => {
  it('scopes the employee list to the caller', async () => {
    const first = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const second = await makeEmployee({
      email: 'b@example.com',
      employeeNo: 'EMP-B',
    });

    await submit(first.header);
    await submit(second.header, { date: '2026-12-02' });

    const list = await request(app)
      .get('/api/attendance/me?from=2026-12-01&to=2026-12-31')
      .set('Authorization', first.header);

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].employeeId).toBe(String(first.employee._id));
  });

  it('returns 404 when an employee edits another employee record', async () => {
    const first = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const second = await makeEmployee({
      email: 'b@example.com',
      employeeNo: 'EMP-B',
    });

    const secondRow = await submit(second.header);
    const response = await request(app)
      .patch(`/api/attendance/me/${secondRow.body.data.id}`)
      .set('Authorization', first.header)
      .send({ note: 'Not mine' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');

    const stored = await Attendance.findById(secondRow.body.data.id);
    expect(stored.status).toBe('pending');
    expect(stored.note).toBe('');
  });

  it('rejects an employee-supplied employeeId', async () => {
    const first = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const second = await makeEmployee({
      email: 'b@example.com',
      employeeNo: 'EMP-B',
    });

    const response = await submit(first.header, {
      employeeId: String(second.employee._id),
    });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'employeeId', message: 'Unknown field' }])
    );
  });

  it('lets an employee edit only their own pending row', async () => {
    const admin = await makeAccount({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const submitted = await submit(employee.header);
    const id = submitted.body.data.id;

    const edited = await request(app)
      .patch(`/api/attendance/me/${id}`)
      .set('Authorization', employee.header)
      .send({ timeIn: '08:15', note: 'Traffic' });

    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({
      timeIn: '08:15',
      lateMinutes: 15,
      note: 'Traffic',
    });

    await request(app)
      .patch(`/api/attendance/${id}/approve`)
      .set('Authorization', admin.header)
      .send({});

    const locked = await request(app)
      .patch(`/api/attendance/me/${id}`)
      .set('Authorization', employee.header)
      .send({ note: 'Too late' });

    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('INVALID_STATE');
  });

  it('returns 404 for unlinked accounts on self routes', async () => {
    const unlinked = await makeAccount({ email: 'unlinked@example.com' });

    const list = await request(app)
      .get('/api/attendance/me')
      .set('Authorization', unlinked.header);
    const submitResponse = await request(app)
      .post('/api/attendance/me')
      .set('Authorization', unlinked.header)
      .send(body());

    expect(list.status).toBe(404);
    expect(submitResponse.status).toBe(404);
    expect(list.body.error.code).toBe('NOT_FOUND');
  });

  it('blocks employees from admin attendance routes', async () => {
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const submitted = await submit(employee.header);
    const id = submitted.body.data.id;

    const list = await request(app)
      .get('/api/attendance')
      .set('Authorization', employee.header);
    const create = await request(app)
      .post('/api/attendance')
      .set('Authorization', employee.header)
      .send({ employeeId: String(employee.employee._id), ...body() });
    const approve = await request(app)
      .patch(`/api/attendance/${id}/approve`)
      .set('Authorization', employee.header)
      .send({});

    expect([list.status, create.status, approve.status]).toEqual([403, 403, 403]);
    expect(list.body.error.code).toBe('FORBIDDEN');
  });

  it('requires authentication on attendance routes', async () => {
    const list = await request(app).get('/api/attendance');
    const mine = await request(app).get('/api/attendance/me');

    expect([list.status, mine.status]).toEqual([401, 401]);
    expect(list.body.error.code).toBe('UNAUTHENTICATED');
  });
});
