import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  makeEmployee,
  attendanceRow,
  bearerFor,
  createdPeriod,
  calculatedRun,
  PayPeriod,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

async function setupCalculated(admin) {
  const period = await createdPeriod(admin);
  const { user, employee } = await makeEmployee();
  const attendance = await attendanceRow({
    employee,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });
  const run = await calculatedRun(admin, period.id);
  return { period, user, employee, attendance, run };
}

describe('payroll lock', () => {
  it('locks attendance and settings after calculation', async () => {
    const admin = await adminSession();
    const { user, employee, attendance } = await setupCalculated(admin);

    const override = await request(app)
      .patch(`/api/attendance/${attendance._id}`)
      .set('Authorization', admin.header)
      .send({ breakMinutes: 30 });
    expect(override.status).toBe(409);
    expect(override.body.error.code).toBe('PAYROLL_LOCKED');

    const selfSubmit = await request(app)
      .post('/api/attendance/me')
      .set('Authorization', bearerFor(user))
      .send({ date: '2026-12-02', timeIn: '08:00', timeOut: '17:00' });
    expect(selfSubmit.status).toBe(409);
    expect(selfSubmit.body.error.code).toBe('PAYROLL_LOCKED');

    const adminCreate = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId: String(employee._id),
        date: '2026-12-03',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(adminCreate.status).toBe(409);

    const settings = await request(app)
      .patch('/api/settings/overtimeMultiplier')
      .set('Authorization', admin.header)
      .send({ value: 1.5, effectiveFrom: '2026-12-01' });
    expect(settings.status).toBe(409);
    expect(settings.body.error.code).toBe('PAYROLL_LOCKED');
  }, 30_000);

  it('keeps unrelated dates editable and blocks a closed period', async () => {
    const admin = await adminSession();
    const { user, employee } = await setupCalculated(admin);

    const earlierAdmin = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId: String(employee._id),
        date: '2026-11-30',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(earlierAdmin.status).toBe(201);

    const earlierSelf = await request(app)
      .post('/api/attendance/me')
      .set('Authorization', bearerFor(user))
      .send({ date: '2026-11-27', timeIn: '08:00', timeOut: '17:00' });
    expect(earlierSelf.status).toBe(201);

    const february = await createdPeriod(admin, {
      label: '2027-02',
      startDate: '2027-02-01',
      endDate: '2027-02-28',
      payDate: '2027-03-05',
    });
    await PayPeriod.updateOne({ _id: february.id }, { $set: { status: 'closed' } });

    const closed = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId: String(employee._id),
        date: '2027-02-01',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('INVALID_STATE');
    expect(closed.body.error.message).toContain('PERIOD_CLOSED');
  }, 30_000);

  it('keeps the lock after approval and payment', async () => {
    const admin = await adminSession();
    const { period, employee } = await setupCalculated(admin);
    const run = await request(app)
      .get('/api/payroll/runs?periodId=' + period.id)
      .set('Authorization', admin.header);
    const runId = run.body.data[0].id;

    await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    const approvedLock = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId: String(employee._id),
        date: '2026-12-04',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(approvedLock.status).toBe(409);

    await request(app)
      .post(`/api/payroll/runs/${runId}/pay`)
      .set('Authorization', admin.header);
    const paidLock = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId: String(employee._id),
        date: '2026-12-04',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(paidLock.status).toBe(409);
  }, 30_000);
});
