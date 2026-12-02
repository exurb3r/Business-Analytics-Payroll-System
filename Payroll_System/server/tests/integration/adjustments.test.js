import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  employeeSession,
  createdPeriod,
  makeEmployee,
  Adjustment,
  PayrollRun,
  PayPeriod,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

function createAdjustment(admin, body) {
  return request(app)
    .post('/api/payroll/adjustments')
    .set('Authorization', admin.header)
    .send(body);
}

describe('payroll adjustments', () => {
  it('creates, lists, and cancels a pending adjustment', async () => {
    const admin = await adminSession();
    const period = await createdPeriod(admin);
    const { employee } = await makeEmployee();

    const created = await createAdjustment(admin, {
      employeeId: String(employee._id),
      periodId: period.id,
      type: 'allowance',
      amountMinor: 5000,
      reason: 'Transport',
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      type: 'allowance',
      amountMinor: 5000,
      status: 'pending',
      reason: 'Transport',
    });

    const list = await request(app)
      .get(`/api/payroll/adjustments?periodId=${period.id}`)
      .set('Authorization', admin.header);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);

    const cancelled = await request(app)
      .patch(`/api/payroll/adjustments/${created.body.data.id}/cancel`)
      .set('Authorization', admin.header);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('cancelled');

    const again = await request(app)
      .patch(`/api/payroll/adjustments/${created.body.data.id}/cancel`)
      .set('Authorization', admin.header);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_STATE');
  });

  it('rejects protected fields, zero amounts, and applied cancellation', async () => {
    const admin = await adminSession();
    const period = await createdPeriod(admin);
    const { employee } = await makeEmployee();

    const zero = await createAdjustment(admin, {
      employeeId: String(employee._id),
      periodId: period.id,
      type: 'bonus',
      amountMinor: 0,
      reason: 'Zero',
    });
    expect(zero.status).toBe(422);

    const protectedField = await createAdjustment(admin, {
      employeeId: String(employee._id),
      periodId: period.id,
      type: 'bonus',
      amountMinor: 100,
      reason: 'Bonus',
      status: 'applied',
    });
    expect(protectedField.status).toBe(422);

    const applied = await Adjustment.create({
      employeeId: employee._id,
      periodId: period.id,
      type: 'loan',
      amountMinor: 1000,
      reason: 'Advance',
      status: 'applied',
      createdBy: admin.user._id,
    });
    const cancelApplied = await request(app)
      .patch(`/api/payroll/adjustments/${applied._id}/cancel`)
      .set('Authorization', admin.header);
    expect(cancelApplied.status).toBe(409);
    expect(cancelApplied.body.error.code).toBe('INVALID_STATE');
  });

  it('locks adjustments once a run is calculated or the period is closed', async () => {
    const admin = await adminSession();
    const period = await createdPeriod(admin);
    const { employee } = await makeEmployee();
    await PayrollRun.create({
      periodId: period.id,
      status: 'calculated',
      createdBy: admin.user._id,
    });

    const locked = await createAdjustment(admin, {
      employeeId: String(employee._id),
      periodId: period.id,
      type: 'bonus',
      amountMinor: 100,
      reason: 'Late bonus',
    });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('PAYROLL_LOCKED');

    const january = await createdPeriod(admin, {
      label: '2027-01',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      payDate: '2027-02-05',
    });
    await PayPeriod.updateOne({ _id: january.id }, { $set: { status: 'closed' } });
    const closed = await createAdjustment(admin, {
      employeeId: String(employee._id),
      periodId: january.id,
      type: 'bonus',
      amountMinor: 100,
      reason: 'Closed',
    });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('INVALID_STATE');
  });

  it('returns 403 to employees', async () => {
    const employee = await employeeSession();
    const response = await request(app)
      .get('/api/payroll/adjustments')
      .set('Authorization', employee.header);
    expect(response.status).toBe(403);
  });
});
