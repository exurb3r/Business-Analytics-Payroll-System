import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../../src/config/env.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  Employee,
  Payslip,
  app,
  attendanceRow,
  createRun,
  createdPeriod,
  employeePayload,
  makeEmployee,
  bearerFor,
  startPayrollDb,
  stopPayrollDb,
  adminSession,
} from './payrollTestUtils.js';
import { DEFAULT_PASSWORD, makeUser } from './authTestUtils.js';

beforeAll(async () => {
  await startPayrollDb();
}, 240000);

afterAll(stopPayrollDb);

let admin;
let userA;
let userAHeader;
let userBHeader;
let employeeA;
let employeeB;
let userB;
let adminEmployee;
let inactiveHeader;
let expiredHeader;
let passwordTarget;
let adminPasswordTarget;
let roleTarget;
let statusTarget;

let selfTarget;
let bSelfTarget;
let approveTarget;
let rejectTarget;
let overrideTarget;
let adminSelfTarget;

let periodMain;
let periodCalc;
let periodApprove;
let periodPay;
let periodRunFree;
let periodPatch;
let periodAdjust;
let runMain;
let runCalc;
let runApprove;
let runPay;
let payslipA;
let payslipB;
let adjustmentId;

const unique = Date.now();

function expectError(response, status, code) {
  expect(response.status).toBe(status);
  expect(response.body.success).toBe(false);
  expect(response.body.error?.code).toBe(code);
}

function resolvedBody(body) {
  return typeof body === 'function' ? body() : body;
}

function call(row, header) {
  const path = typeof row.path === 'function' ? row.path() : row.path;
  let ready = request(app)[row.method](path);
  if (header) ready = ready.set('Authorization', header);
  const body = resolvedBody(row.body);
  if (body !== undefined) ready = ready.send(body);
  return ready;
}

beforeAll(async () => {
  admin = await adminSession('matrix.admin@example.com');
  adminEmployee = await Employee.create(
    employeePayload({
      userId: admin.user._id,
      employeeNo: 'EMP-MTX-ADMIN',
      firstName: 'Matrix',
      lastName: 'Admin',
    })
  );

  ({ user: userA, employee: employeeA } = await makeEmployee({
    email: `matrix.a.${unique}@example.com`,
    employeeNo: 'EMP-MTX-A',
  }));
  ({ user: userB, employee: employeeB } = await makeEmployee({
    email: `matrix.b.${unique}@example.com`,
    employeeNo: 'EMP-MTX-B',
  }));

  userAHeader = bearerFor(userA);
  userBHeader = bearerFor(userB);

  const inactiveUser = await makeUser({
    email: `matrix.inactive.${unique}@example.com`,
    isActive: false,
  });
  inactiveHeader = `Bearer ${jwt.sign(
    {
      sub: String(inactiveUser._id),
      role: ROLES.USER,
      tokenVersion: 0,
      type: 'access',
    },
    env.accessTokenSecret,
    { expiresIn: '1h' }
  )}`;
  expiredHeader = `Bearer ${jwt.sign(
    {
      sub: String(admin.user._id),
      role: ROLES.ADMIN,
      tokenVersion: Number(admin.user.tokenVersion ?? 0),
      type: 'access',
    },
    env.accessTokenSecret,
    { expiresIn: -10 }
  )}`;

  passwordTarget = await makeUser({
    email: `matrix.password.${unique}@example.com`,
  });
  adminPasswordTarget = await makeUser({
    email: `matrix.admin-password.${unique}@example.com`,
    role: ROLES.ADMIN,
  });
  roleTarget = await makeUser({ email: `matrix.role.${unique}@example.com` });
  statusTarget = await makeUser({ email: `matrix.status.${unique}@example.com` });

  await attendanceRow({
    employee: employeeA,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });
  await attendanceRow({
    employee: employeeB,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });

  selfTarget = await attendanceRow({
    employee: employeeA,
    dateKey: '2026-11-16',
    status: 'pending',
  });
  bSelfTarget = await attendanceRow({
    employee: employeeB,
    dateKey: '2026-09-20',
    status: 'pending',
  });
  approveTarget = await attendanceRow({
    employee: employeeA,
    dateKey: '2026-09-11',
    status: 'pending',
  });
  rejectTarget = await attendanceRow({
    employee: employeeA,
    dateKey: '2026-09-12',
    status: 'pending',
  });
  overrideTarget = await attendanceRow({
    employee: employeeA,
    dateKey: '2026-09-13',
  });
  adminSelfTarget = await attendanceRow({
    employee: adminEmployee,
    dateKey: '2026-11-17',
    status: 'pending',
  });

  periodMain = await createdPeriod(admin);
  runMain = await request(app)
    .post(`/api/payroll/runs/${(await createRun(admin, periodMain.id)).body.data.id}/calculate`)
    .set('Authorization', admin.header)
    .then((response) => {
      expect(response.status).toBe(200);
      return response.body.data;
    });

  payslipA = await Payslip.findOne({
    runId: runMain.id,
    employeeId: employeeA._id,
  });
  payslipB = await Payslip.findOne({
    runId: runMain.id,
    employeeId: employeeB._id,
  });
  expect(payslipA).toBeTruthy();
  expect(payslipB).toBeTruthy();

  periodCalc = await createdPeriod(admin, {
    label: '2027-01',
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    payDate: '2027-02-05',
  });
  await attendanceRow({
    employee: employeeA,
    dateKey: '2027-01-04',
    approvedBy: admin.user._id,
  });
  runCalc = (await createRun(admin, periodCalc.id)).body.data;

  periodApprove = await createdPeriod(admin, {
    label: '2027-02',
    startDate: '2027-02-01',
    endDate: '2027-02-28',
    payDate: '2027-03-05',
  });
  await attendanceRow({
    employee: employeeA,
    dateKey: '2027-02-01',
    approvedBy: admin.user._id,
  });
  runApprove = await request(app)
    .post(`/api/payroll/runs/${(await createRun(admin, periodApprove.id)).body.data.id}/calculate`)
    .set('Authorization', admin.header)
    .then((response) => {
      expect(response.status).toBe(200);
      return response.body.data;
    });

  periodPay = await createdPeriod(admin, {
    label: '2027-03',
    startDate: '2027-03-01',
    endDate: '2027-03-31',
    payDate: '2027-04-05',
  });
  await attendanceRow({
    employee: employeeA,
    dateKey: '2027-03-01',
    approvedBy: admin.user._id,
  });
  runPay = await request(app)
    .post(`/api/payroll/runs/${(await createRun(admin, periodPay.id)).body.data.id}/calculate`)
    .set('Authorization', admin.header)
    .then((response) => {
      expect(response.status).toBe(200);
      return response.body.data;
    });
  const approved = await request(app)
    .post(`/api/payroll/runs/${runPay.id}/approve`)
    .set('Authorization', admin.header);
  expect(approved.status).toBe(200);

  periodRunFree = await createdPeriod(admin, {
    label: '2027-05',
    startDate: '2027-05-01',
    endDate: '2027-05-31',
    payDate: '2027-06-05',
  });
  periodPatch = await createdPeriod(admin, {
    label: '2027-07',
    startDate: '2027-07-01',
    endDate: '2027-07-31',
    payDate: '2027-08-05',
  });
  periodAdjust = await createdPeriod(admin, {
    label: '2027-06',
    startDate: '2027-06-01',
    endDate: '2027-06-30',
    payDate: '2027-07-05',
  });

  const adjustment = await request(app)
    .post('/api/payroll/adjustments')
    .set('Authorization', admin.header)
    .send({
      employeeId: String(employeeA._id),
      periodId: periodAdjust.id,
      type: 'allowance',
      amountMinor: 10000,
      reason: 'Matrix fixture',
    });
  expect(adjustment.status).toBe(201);
  adjustmentId = adjustment.body.data.id;

  const bank = await request(app)
    .patch(`/api/employees/${employeeA.id}`)
    .set('Authorization', admin.header)
    .send({
      bank: {
        bankName: 'Matrix Bank',
        accountName: 'Matrix Employee A',
        accountNumber: '1234567890',
      },
    });
  expect(bank.status).toBe(200);
}, 120000);

describe('permission matrix', () => {
  it('proves 401, 403, and 2xx for every protected route', async () => {
    const employeeCreateBody = {
      email: `matrix.employee.${unique}@example.com`,
      password: 'matrix-employee-1234',
      employeeNo: 'EMP-MTX-CREATED',
      firstName: 'Created',
      middleName: '',
      lastName: 'Employee',
      department: 'Operations',
      position: 'Analyst',
      employmentType: 'full-time',
      dateHired: '2026-01-01',
      payType: 'monthly',
      baseRateMinor: 2500000,
      schedule: {
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
        startTime: '08:00',
        endTime: '17:00',
        hoursPerDay: 8,
        breakMinutes: 60,
        nightShift: false,
      },
    };

    const rows = [
      // Users
      { label: 'GET /api/users/me (admin)', method: 'get', path: '/api/users/me', as: admin.header, status: 200 },
      { label: 'GET /api/users/me (employee)', method: 'get', path: '/api/users/me', as: userAHeader, status: 200 },
      { label: 'PATCH /api/users/me (admin)', method: 'patch', path: '/api/users/me', as: admin.header, body: {}, status: 200 },
      { label: 'PATCH /api/users/me (employee)', method: 'patch', path: '/api/users/me', as: userAHeader, body: {}, status: 200 },
      {
        label: 'PATCH /api/users/me/password (employee)',
        method: 'patch',
        path: '/api/users/me/password',
        as: `Bearer ${jwt.sign({ sub: String(passwordTarget._id), role: ROLES.USER, tokenVersion: 0, type: 'access' }, env.accessTokenSecret, { expiresIn: '1h' })}`,
        body: { currentPassword: DEFAULT_PASSWORD, newPassword: 'matrix-new-password-1234' },
        status: 200,
      },
      {
        label: 'PATCH /api/users/me/password (admin)',
        method: 'patch',
        path: '/api/users/me/password',
        as: bearerFor(adminPasswordTarget),
        body: { currentPassword: DEFAULT_PASSWORD, newPassword: 'matrix-admin-password-1234' },
        status: 200,
      },
      {
        label: 'GET /api/users',
        method: 'get',
        path: '/api/users',
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(JSON.stringify(response.body)).not.toContain('passwordHash'),
      },
      {
        label: 'POST /api/users',
        method: 'post',
        path: '/api/users',
        as: admin.header,
        denied: userAHeader,
        body: { email: `matrix.new.${unique}@example.com`, password: 'matrix-user-1234', role: ROLES.USER },
        status: 201,
      },
      {
        label: 'PATCH /api/users/:id/role',
        method: 'patch',
        path: () => `/api/users/${roleTarget._id}/role`,
        as: admin.header,
        denied: userAHeader,
        body: { role: ROLES.ADMIN },
        status: 200,
        check: (response) => expect(response.body.data.role).toBe(ROLES.ADMIN),
      },
      {
        label: 'PATCH /api/users/:id/status',
        method: 'patch',
        path: () => `/api/users/${statusTarget._id}/status`,
        as: admin.header,
        denied: userAHeader,
        body: { isActive: false },
        status: 200,
        check: (response) => expect(response.body.data.isActive).toBe(false),
      },

      // Employees
      { label: 'GET /api/employees/me (admin linked)', method: 'get', path: '/api/employees/me', as: admin.header, status: 200 },
      { label: 'GET /api/employees/me (employee)', method: 'get', path: '/api/employees/me', as: userAHeader, status: 200 },
      {
        label: 'PATCH /api/employees/me (employee)',
        method: 'patch',
        path: '/api/employees/me',
        as: userAHeader,
        body: { contact: { phone: '0917 000 0000', address: 'Matrix City' } },
        status: 200,
      },
      {
        label: 'PATCH /api/employees/me (admin linked)',
        method: 'patch',
        path: '/api/employees/me',
        as: admin.header,
        body: { contact: { phone: '0917 000 0001', address: 'Matrix Admin City' } },
        status: 200,
      },
      {
        label: 'GET /api/employees',
        method: 'get',
        path: '/api/employees',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'POST /api/employees',
        method: 'post',
        path: '/api/employees',
        as: admin.header,
        denied: userAHeader,
        body: employeeCreateBody,
        status: 201,
      },
      {
        label: 'GET /api/employees/:id',
        method: 'get',
        path: () => `/api/employees/${employeeA.id}`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'GET /api/employees/:id/bank',
        method: 'get',
        path: () => `/api/employees/${employeeA.id}/bank`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.accountNumber).toBe('1234567890'),
      },
      {
        label: 'PATCH /api/employees/:id',
        method: 'patch',
        path: () => `/api/employees/${employeeA.id}`,
        as: admin.header,
        denied: userAHeader,
        body: { position: 'Senior Analyst' },
        status: 200,
      },

      // Attendance
      { label: 'GET /api/attendance/me (admin linked)', method: 'get', path: '/api/attendance/me', as: admin.header, status: 200 },
      { label: 'GET /api/attendance/me (employee)', method: 'get', path: '/api/attendance/me', as: userAHeader, status: 200 },
      {
        label: 'POST /api/attendance/me (employee)',
        method: 'post',
        path: '/api/attendance/me',
        as: userAHeader,
        body: {
          date: '2026-11-01',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
          note: 'Matrix self submission',
        },
        status: 201,
      },
      {
        label: 'POST /api/attendance/me (admin linked)',
        method: 'post',
        path: '/api/attendance/me',
        as: admin.header,
        body: {
          date: '2026-11-02',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
          note: 'Matrix admin self submission',
        },
        status: 201,
      },
      {
        label: 'PATCH /api/attendance/me/:id (employee)',
        method: 'patch',
        path: () => `/api/attendance/me/${selfTarget._id}`,
        as: userAHeader,
        body: { note: 'Matrix self correction' },
        status: 200,
      },
      {
        label: 'PATCH /api/attendance/me/:id (admin linked)',
        method: 'patch',
        path: () => `/api/attendance/me/${adminSelfTarget._id}`,
        as: admin.header,
        body: { note: 'Matrix admin self correction' },
        status: 200,
      },
      {
        label: 'GET /api/attendance',
        method: 'get',
        path: '/api/attendance',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'POST /api/attendance',
        method: 'post',
        path: '/api/attendance',
        as: admin.header,
        denied: userAHeader,
        body: {
          employeeId: String(employeeA._id),
          date: '2026-09-14',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
        },
        status: 201,
      },
      {
        label: 'PATCH /api/attendance/:id/approve',
        method: 'patch',
        path: () => `/api/attendance/${approveTarget._id}/approve`,
        as: admin.header,
        denied: userAHeader,
        body: {},
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('approved'),
      },
      {
        label: 'PATCH /api/attendance/:id/reject',
        method: 'patch',
        path: () => `/api/attendance/${rejectTarget._id}/reject`,
        as: admin.header,
        denied: userAHeader,
        body: { note: 'Matrix rejection' },
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('rejected'),
      },
      {
        label: 'PATCH /api/attendance/:id',
        method: 'patch',
        path: () => `/api/attendance/${overrideTarget._id}`,
        as: admin.header,
        denied: userAHeader,
        body: { note: 'Matrix override' },
        status: 200,
      },

      // Settings and calendar
      {
        label: 'GET /api/settings',
        method: 'get',
        path: '/api/settings',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'GET /api/settings/:key',
        method: 'get',
        path: '/api/settings/overtimeMultiplier',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'PATCH /api/settings/:key',
        method: 'patch',
        path: '/api/settings/overtimeMultiplier',
        as: admin.header,
        denied: userAHeader,
        body: { value: 1.3, effectiveFrom: '2027-08-01' },
        status: 200,
      },
      {
        label: 'GET /api/calendar/holidays (admin)',
        method: 'get',
        path: '/api/calendar/holidays?year=2026',
        as: admin.header,
        status: 200,
      },
      {
        label: 'GET /api/calendar/holidays (employee)',
        method: 'get',
        path: '/api/calendar/holidays?year=2026',
        as: userAHeader,
        status: 200,
      },

      // Pay periods
      {
        label: 'GET /api/pay-periods',
        method: 'get',
        path: '/api/pay-periods',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'POST /api/pay-periods',
        method: 'post',
        path: '/api/pay-periods',
        as: admin.header,
        denied: userAHeader,
        body: {
          label: '2027-04',
          startDate: '2027-04-01',
          endDate: '2027-04-30',
          payDate: '2027-05-05',
        },
        status: 201,
      },
      {
        label: 'GET /api/pay-periods/:id',
        method: 'get',
        path: () => `/api/pay-periods/${periodMain.id}`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'PATCH /api/pay-periods/:id',
        method: 'patch',
        path: () => `/api/pay-periods/${periodPatch.id}`,
        as: admin.header,
        denied: userAHeader,
        body: { payDate: '2027-08-05' },
        status: 200,
      },

      // Payroll adjustments
      {
        label: 'GET /api/payroll/adjustments',
        method: 'get',
        path: '/api/payroll/adjustments',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'POST /api/payroll/adjustments',
        method: 'post',
        path: '/api/payroll/adjustments',
        as: admin.header,
        denied: userAHeader,
        body: {
          employeeId: String(employeeA._id),
          periodId: periodAdjust.id,
          type: 'bonus',
          amountMinor: 5000,
          reason: 'Matrix bonus',
        },
        status: 201,
      },
      {
        label: 'PATCH /api/payroll/adjustments/:id/cancel',
        method: 'patch',
        path: () => `/api/payroll/adjustments/${adjustmentId}/cancel`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('cancelled'),
      },

      // Payroll runs
      {
        label: 'GET /api/payroll/runs',
        method: 'get',
        path: '/api/payroll/runs',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'POST /api/payroll/runs',
        method: 'post',
        path: '/api/payroll/runs',
        as: admin.header,
        denied: userAHeader,
        body: { periodId: periodRunFree.id },
        status: 201,
        check: (response) => expect(response.body.data.status).toBe('draft'),
      },
      {
        label: 'GET /api/payroll/runs/:runId',
        method: 'get',
        path: () => `/api/payroll/runs/${runMain.id}`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'GET /api/payroll/runs/:runId/payslips',
        method: 'get',
        path: () => `/api/payroll/runs/${runMain.id}/payslips`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data).toHaveLength(3),
      },
      {
        label: 'POST /api/payroll/runs/:runId/calculate',
        method: 'post',
        path: () => `/api/payroll/runs/${runCalc.id}/calculate`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('calculated'),
      },
      {
        label: 'POST /api/payroll/runs/:runId/approve',
        method: 'post',
        path: () => `/api/payroll/runs/${runApprove.id}/approve`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('approved'),
      },
      {
        label: 'POST /api/payroll/runs/:runId/pay',
        method: 'post',
        path: () => `/api/payroll/runs/${runPay.id}/pay`,
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.status).toBe('paid'),
      },

      // Payslips
      {
        label: 'GET /api/payslips/me (employee)',
        method: 'get',
        path: '/api/payslips/me',
        as: userAHeader,
        status: 200,
      },
      {
        label: 'GET /api/payslips/me (admin linked)',
        method: 'get',
        path: '/api/payslips/me',
        as: admin.header,
        status: 200,
      },
      {
        label: 'GET /api/payslips/:id (owner)',
        method: 'get',
        path: () => `/api/payslips/${payslipA.id}`,
        as: userAHeader,
        status: 200,
        check: (response) => expect(response.body.data.id).toBe(payslipA.id),
      },
      {
        label: 'GET /api/payslips/:id (admin)',
        method: 'get',
        path: () => `/api/payslips/${payslipA.id}`,
        as: admin.header,
        status: 200,
      },
      {
        label: 'GET /api/payslips/:id/pdf (owner)',
        method: 'get',
        path: () => `/api/payslips/${payslipA.id}/pdf`,
        as: userAHeader,
        status: 200,
        check: (response) => expect(response.headers['content-type']).toContain('application/pdf'),
      },
      {
        label: 'GET /api/payslips/:id/pdf (admin)',
        method: 'get',
        path: () => `/api/payslips/${payslipA.id}/pdf`,
        as: admin.header,
        status: 200,
      },
      {
        label: 'GET /api/payslips',
        method: 'get',
        path: '/api/payslips',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },

      // Audit
      {
        label: 'GET /api/audit',
        method: 'get',
        path: '/api/audit',
        as: admin.header,
        denied: userAHeader,
        status: 200,
        check: (response) => expect(Array.isArray(response.body.data)).toBe(true),
      },

      // Dashboards
      {
        label: 'GET /api/dashboard/admin',
        method: 'get',
        path: '/api/dashboard/admin',
        as: admin.header,
        denied: userAHeader,
        status: 200,
      },
      {
        label: 'GET /api/dashboard/me (admin linked)',
        method: 'get',
        path: '/api/dashboard/me',
        as: admin.header,
        status: 200,
      },
      {
        label: 'GET /api/dashboard/me (employee)',
        method: 'get',
        path: '/api/dashboard/me',
        as: userAHeader,
        status: 200,
      },

      // Auth logout last: it revokes the admin token version.
      {
        label: 'POST /api/auth/logout (admin)',
        method: 'post',
        path: '/api/auth/logout',
        as: admin.header,
        status: 200,
      },
      {
        label: 'POST /api/auth/logout (employee)',
        method: 'post',
        path: '/api/auth/logout',
        as: userBHeader,
        status: 200,
      },
    ];

    for (const row of rows) {
      const anonymous = await call(row);
      expectError(anonymous, 401, 'UNAUTHENTICATED');

      const expired = await call(row, expiredHeader);
      expectError(expired, 401, 'TOKEN_EXPIRED');

      const inactive = await call(row, inactiveHeader);
      expectError(inactive, 401, 'UNAUTHENTICATED');

      if (row.denied) {
        const denied = await call(row, row.denied);
        expectError(denied, 403, 'FORBIDDEN');
      }

      const allowedHeader = typeof row.as === 'function' ? row.as() : row.as;
      const allowed = await call(row, allowedHeader);
      expect(allowed.status, row.label).toBe(row.status);
      row.check?.(allowed);
    }
  }, 30000);

  it('returns 404 or 403 for cross-employee access', async () => {
    const foreignPayslip = await request(app)
      .get(`/api/payslips/${payslipB.id}`)
      .set('Authorization', userAHeader);
    expectError(foreignPayslip, 404, 'NOT_FOUND');

    const foreignPdf = await request(app)
      .get(`/api/payslips/${payslipB.id}/pdf`)
      .set('Authorization', userAHeader);
    expectError(foreignPdf, 404, 'NOT_FOUND');

    const foreignAttendance = await request(app)
      .patch(`/api/attendance/me/${bSelfTarget._id}`)
      .set('Authorization', userAHeader)
      .send({ note: 'Should not apply' });
    expectError(foreignAttendance, 404, 'NOT_FOUND');

    const foreignEmployee = await request(app)
      .get(`/api/employees/${employeeB.id}`)
      .set('Authorization', userAHeader);
    expectError(foreignEmployee, 403, 'FORBIDDEN');

    const foreignBank = await request(app)
      .get(`/api/employees/${employeeB.id}/bank`)
      .set('Authorization', userAHeader);
    expectError(foreignBank, 403, 'FORBIDDEN');

    const foreignRun = await request(app)
      .get(`/api/payroll/runs/${runMain.id}`)
      .set('Authorization', userAHeader);
    expectError(foreignRun, 403, 'FORBIDDEN');

    const ownAttendance = await request(app)
      .get('/api/attendance/me')
      .set('Authorization', userAHeader);
    expect(ownAttendance.status).toBe(200);
    expect(
      ownAttendance.body.data.every((row) => String(row.employeeId) === String(employeeA._id))
    ).toBe(true);
  }, 15000);
});
