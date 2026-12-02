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
import { AuditLog } from '../../src/modules/audit/auditLog.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { seedSettings } from '../../src/modules/settings/settings.seed.js';
import { signAccessToken } from '../../src/modules/auth/auth.tokens.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import { todayKey } from '../../src/shared/utils/dates.js';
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

const daySchedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: false,
};

const nightSchedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '22:00',
  endTime: '06:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: true,
};

function bearerFor(user) {
  return `Bearer ${signAccessToken(user)}`;
}

async function makeTokenUser({ email, role = ROLES.USER }) {
  const user = await User.create({
    email,
    passwordHash: 'test-hash',
    role,
  });
  return { user, header: bearerFor(user) };
}

async function makeEmployee({
  email,
  employeeNo,
  schedule = daySchedule,
}) {
  const { user, header } = await makeTokenUser({ email });
  const employee = await Employee.create({
    userId: user._id,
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
  return { user, employee, header };
}

function submit(header, body) {
  return request(app)
    .post('/api/attendance/me')
    .set('Authorization', header)
    .send(body);
}

function adminCreate(header, body) {
  return request(app)
    .post('/api/attendance')
    .set('Authorization', header)
    .send(body);
}

function attendanceBody(overrides = {}) {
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

describe('attendance workflow', () => {
  it('submits once and resubmits the pending row in place', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });

    const first = await submit(employee.header, attendanceBody());
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      date: '2026-12-01',
      minutesWorked: 480,
      lateMinutes: 0,
      overtimeMinutes: 0,
      status: 'pending',
      source: 'self',
    });

    const second = await submit(
      employee.header,
      attendanceBody({ timeIn: '08:10', timeOut: '18:00' })
    );
    expect(second.status).toBe(200);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(second.body.data).toMatchObject({
      lateMinutes: 10,
      overtimeMinutes: 60,
    });
    expect(await Attendance.countDocuments({ employeeId: employee.employee._id })).toBe(
      1
    );

    const list = await request(app)
      .get('/api/attendance/me?from=2026-12-01&to=2026-12-31')
      .set('Authorization', employee.header);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);
    expect(admin.user).toBeTruthy();
  });

  it('approves a pending row and records the approver', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const submitted = await submit(employee.header, attendanceBody());
    const id = submitted.body.data.id;

    const approved = await request(app)
      .patch(`/api/attendance/${id}/approve`)
      .set('Authorization', admin.header)
      .send({});

    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');
    expect(approved.body.data.approvedBy).toBe(String(admin.user._id));
    expect(approved.body.data.approvedAt).toBeTruthy();

    const audit = await AuditLog.findOne({ action: 'attendance.approve' });
    expect(audit).not.toBeNull();
    expect(audit.after.status).toBe('approved');

    const resubmit = await submit(employee.header, attendanceBody());
    expect(resubmit.status).toBe(409);
    expect(resubmit.body.error.code).toBe('INVALID_STATE');

    const secondApprove = await request(app)
      .patch(`/api/attendance/${id}/approve`)
      .set('Authorization', admin.header)
      .send({});
    expect(secondApprove.status).toBe(409);
  });

  it('rejects with a required note and keeps the row visible', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const submitted = await submit(employee.header, attendanceBody());
    const id = submitted.body.data.id;

    const missingNote = await request(app)
      .patch(`/api/attendance/${id}/reject`)
      .set('Authorization', admin.header)
      .send({});
    expect(missingNote.status).toBe(422);

    const rejected = await request(app)
      .patch(`/api/attendance/${id}/reject`)
      .set('Authorization', admin.header)
      .send({ note: 'Missing time-out' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data).toMatchObject({
      status: 'rejected',
      note: 'Missing time-out',
      approvedBy: null,
    });

    const audit = await AuditLog.findOne({ action: 'attendance.reject' });
    expect(audit).not.toBeNull();

    const resubmit = await submit(employee.header, attendanceBody());
    expect(resubmit.status).toBe(409);

    const list = await request(app)
      .get('/api/attendance/me?from=2026-12-01&to=2026-12-31')
      .set('Authorization', employee.header);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].status).toBe('rejected');
  });

  it('accepts overnight rows only for night-shift schedules', async () => {
    const dayEmployee = await makeEmployee({
      email: 'day@example.com',
      employeeNo: 'EMP-DAY',
    });
    const nightEmployee = await makeEmployee({
      email: 'night@example.com',
      employeeNo: 'EMP-NIGHT',
      schedule: nightSchedule,
    });

    const rejected = await submit(
      dayEmployee.header,
      attendanceBody({ date: '2026-12-02', timeIn: '22:00', timeOut: '06:00' })
    );
    expect(rejected.status).toBe(422);
    expect(rejected.body.error.code).toBe('VALIDATION_ERROR');

    const overnight = await submit(
      nightEmployee.header,
      attendanceBody({ date: '2026-12-02', timeIn: '22:00', timeOut: '06:00' })
    );
    expect(overnight.status).toBe(201);
    expect(overnight.body.data).toMatchObject({
      minutesWorked: 420,
      overtimeMinutes: 0,
      nightDiffMinutes: 480,
    });

    const earlyMorning = await submit(
      nightEmployee.header,
      attendanceBody({ date: '2026-11-30', timeIn: '02:00', timeOut: '10:00' })
    );
    expect(earlyMorning.status).toBe(201);
    expect(earlyMorning.body.data.nightDiffMinutes).toBe(240);
  });

  it('rejects a future employee date but allows an admin entry', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });

    const [year, month, day] = todayKey().split('-').map(Number);
    const future = new Date(Date.UTC(year, month - 1, day + 2))
      .toISOString()
      .slice(0, 10);

    const employeeFuture = await submit(
      employee.header,
      attendanceBody({ date: future })
    );
    expect(employeeFuture.status).toBe(422);

    const adminFuture = await adminCreate(admin.header, {
      employeeId: String(employee.employee._id),
      ...attendanceBody({ date: future }),
    });
    expect(adminFuture.status).toBe(201);
    expect(adminFuture.body.data).toMatchObject({
      status: 'approved',
      source: 'admin',
      approvedBy: String(admin.user._id),
    });

    const duplicate = await adminCreate(admin.header, {
      employeeId: String(employee.employee._id),
      ...attendanceBody({ date: future }),
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');

    const audit = await AuditLog.findOne({ action: 'attendance.create' });
    expect(audit).not.toBeNull();
  });

  it('lists admin attendance with filters and pagination metadata', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const first = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });
    const second = await makeEmployee({
      email: 'b@example.com',
      employeeNo: 'EMP-B',
    });

    for (const date of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      const response = await adminCreate(admin.header, {
        employeeId: String(first.employee._id),
        ...attendanceBody({ date }),
      });
      expect(response.status).toBe(201);
    }
    await adminCreate(admin.header, {
      employeeId: String(second.employee._id),
      ...attendanceBody({ date: '2026-12-04' }),
    });

    const pageOne = await request(app)
      .get(
        `/api/attendance?employeeId=${first.employee._id}&from=2026-12-01&to=2026-12-31&page=1&limit=2`
      )
      .set('Authorization', admin.header);
    expect(pageOne.status).toBe(200);
    expect(pageOne.body.data).toHaveLength(2);
    expect(pageOne.body.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const pageTwo = await request(app)
      .get(
        `/api/attendance?employeeId=${first.employee._id}&from=2026-12-01&to=2026-12-31&page=2&limit=2`
      )
      .set('Authorization', admin.header);
    expect(pageTwo.body.data).toHaveLength(1);

    const byDate = await request(app)
      .get('/api/attendance?date=2026-12-02')
      .set('Authorization', admin.header);
    expect(byDate.body.data).toHaveLength(1);

    const approvedOnly = await request(app)
      .get('/api/attendance?status=approved&from=2026-12-01&to=2026-12-31')
      .set('Authorization', admin.header);
    expect(approvedOnly.body.meta.total).toBe(4);
  });

  it('normalizes an absent row and lets an admin override it', async () => {
    const admin = await makeTokenUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
    });
    const employee = await makeEmployee({
      email: 'a@example.com',
      employeeNo: 'EMP-A',
    });

    const absent = await submit(
      employee.header,
      attendanceBody({
        date: '2026-11-29',
        timeIn: undefined,
        timeOut: undefined,
        isAbsent: true,
        note: 'Sick leave',
      })
    );
    expect(absent.status).toBe(201);
    expect(absent.body.data).toMatchObject({
      isAbsent: true,
      timeIn: null,
      timeOut: null,
      minutesWorked: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
    });

    const overridden = await request(app)
      .patch(`/api/attendance/${absent.body.data.id}`)
      .set('Authorization', admin.header)
      .send({
        isAbsent: false,
        timeIn: '08:30',
        timeOut: '17:30',
        dayType: 'special_working',
        dayMultiplier: 1.3,
      });

    expect(overridden.status).toBe(200);
    expect(overridden.body.data).toMatchObject({
      isAbsent: false,
      timeIn: '08:30',
      timeOut: '17:30',
      minutesWorked: 480,
      lateMinutes: 30,
      overtimeMinutes: 30,
      dayType: 'special_working',
      dayMultiplier: 1.3,
      status: 'approved',
      source: 'admin',
    });

    const audit = await AuditLog.findOne({ action: 'attendance.override' });
    expect(audit).not.toBeNull();
    expect(audit.before.minutesWorked).toBe(0);
    expect(audit.after.lateMinutes).toBe(30);
  });
});
