import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../src/app.js';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { Attendance } from '../../src/modules/attendance/attendance.model.js';
import { AuditLog } from '../../src/modules/audit/auditLog.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { PayPeriod } from '../../src/modules/payroll/payPeriod.model.js';
import { PayrollRun } from '../../src/modules/payroll/payrollRun.model.js';
import { Payslip } from '../../src/modules/payroll/payslip.model.js';
import { Adjustment } from '../../src/modules/payroll/adjustment.model.js';
import { seedSettings } from '../../src/modules/settings/settings.seed.js';
import { signAccessToken } from '../../src/modules/auth/auth.tokens.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import { utcMidnight } from '../../src/shared/utils/dates.js';
import { startTestMongo, stopTestMongo } from '../setup/mongo.js';
import { makeUser } from './authTestUtils.js';

export async function startPayrollDb() {
  const uri = await startTestMongo();
  await mongoose.connect(uri);
  await Promise.all([
    User.init(),
    Employee.init(),
    Attendance.init(),
    AuditLog.init(),
    Settings.init(),
    PayPeriod.init(),
    PayrollRun.init(),
    Payslip.init(),
    Adjustment.init(),
  ]);
  await seedSettings();
}

export async function stopPayrollDb() {
  await mongoose.disconnect();
  await stopTestMongo();
}

export async function clearPayrollDb() {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
  await seedSettings();
}

export function bearerFor(user) {
  return `Bearer ${signAccessToken(user)}`;
}

export async function adminSession(email = 'admin@example.com') {
  const user = await makeUser({
    email,
    role: ROLES.ADMIN,
    mustChangePassword: false,
  });
  return { user, header: bearerFor(user) };
}

export async function employeeSession(email = 'employee@example.com') {
  const user = await makeUser({
    email,
    role: ROLES.USER,
    mustChangePassword: false,
  });
  return { user, header: bearerFor(user) };
}

export function employeePayload({
  userId,
  employeeNo = 'EMP-0001',
  firstName = 'Juan',
  lastName = 'Dela Cruz',
  baseRateMinor = 2_600_000,
  status = 'active',
  workDays = ['mon', 'tue', 'wed', 'thu', 'fri'],
  hoursPerDay = 8,
} = {}) {
  return {
    userId,
    employeeNo,
    firstName,
    middleName: '',
    lastName,
    department: 'Finance',
    position: 'Analyst',
    employmentType: 'full-time',
    dateHired: utcMidnight('2026-01-01'),
    payType: 'monthly',
    baseRateMinor,
    schedule: {
      workDays,
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      hoursPerDay,
      nightShift: false,
    },
    status,
  };
}

export async function makeEmployee(options = {}) {
  const user = options.user ?? (await employeeSession(
    options.email ?? `employee-${new mongoose.Types.ObjectId()}@example.com`
  )).user;
  const employee = await Employee.create(
    employeePayload({ ...options, userId: user._id })
  );
  return { user, employee };
}

export function actorFor(user) {
  return { actorId: user._id, role: ROLES.ADMIN, ip: '', requestId: '' };
}

export function periodPayload(overrides = {}) {
  return {
    label: '2026-12',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    payDate: '2027-01-05',
    ...overrides,
  };
}

export function createPeriod(admin, overrides = {}) {
  return request(app)
    .post('/api/pay-periods')
    .set('Authorization', admin.header)
    .send(periodPayload(overrides));
}

export async function createdPeriod(admin, overrides = {}) {
  const response = await createPeriod(admin, overrides);
  if (response.status !== 201) {
    throw new Error(
      `Period create failed: ${response.status} ${JSON.stringify(response.body)}`
    );
  }
  return response.body.data;
}

export async function attendanceRow({
  employee,
  dateKey = '2026-12-01',
  status = 'approved',
  lateMinutes = 0,
  overtimeMinutes = 0,
  approvedBy = null,
} = {}) {
  return Attendance.create({
    employeeId: employee._id,
    dateKey,
    date: utcMidnight(dateKey),
    timeIn: '08:00',
    timeOut: '17:00',
    breakMinutes: 60,
    isAbsent: false,
    minutesWorked: 480,
    lateMinutes,
    undertimeMinutes: 0,
    overtimeMinutes,
    nightDiffMinutes: 0,
    dayType: 'regular',
    dayMultiplier: 1,
    status,
    source: 'admin',
    approvedBy,
    approvedAt: status === 'approved' ? new Date() : null,
  });
}

export function createRun(admin, periodId) {
  return request(app)
    .post('/api/payroll/runs')
    .set('Authorization', admin.header)
    .send({ periodId });
}

export async function calculatedRun(admin, periodId) {
  const created = await createRun(admin, periodId);
  if (created.status !== 201) {
    throw new Error(
      `Run create failed: ${created.status} ${JSON.stringify(created.body)}`
    );
  }
  const response = await request(app)
    .post(`/api/payroll/runs/${created.body.data.id}/calculate`)
    .set('Authorization', admin.header);
  if (response.status !== 200) {
    throw new Error(
      `Calculate failed: ${response.status} ${JSON.stringify(response.body)}`
    );
  }
  return response.body.data;
}

export function payslipList(admin, runId) {
  return request(app)
    .get(`/api/payroll/runs/${runId}/payslips`)
    .set('Authorization', admin.header);
}

export { app, mongoose, User, Employee, Attendance, Settings, PayPeriod, PayrollRun, Payslip, Adjustment, AuditLog };
