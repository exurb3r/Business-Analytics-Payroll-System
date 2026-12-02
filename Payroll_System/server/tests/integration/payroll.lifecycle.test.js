import mongoose from 'mongoose';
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
  actorFor,
  createdPeriod,
  createRun,
  payslipList,
  PayrollRun,
  Payslip,
  Adjustment,
  AuditLog,
} from './payrollTestUtils.js';
import { calculateRun } from '../../src/modules/payroll/payrollRun.service.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

async function setupRun(admin) {
  const period = await createdPeriod(admin);
  const { employee } = await makeEmployee();
  await attendanceRow({
    employee,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });
  const run = await createRun(admin, period.id);
  expect(run.status).toBe(201);
  return { period, employee, runId: run.body.data.id };
}

async function calculate(admin, runId) {
  const response = await request(app)
    .post(`/api/payroll/runs/${runId}/calculate`)
    .set('Authorization', admin.header);
  expect(response.status).toBe(200);
  return response.body.data;
}

describe('payroll lifecycle', () => {
  it('creates one draft, calculates approved rows only, and is idempotent', async () => {
    const admin = await adminSession();
    const { period, employee, runId } = await setupRun(admin);

    const duplicate = await createRun(admin, period.id);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');

    const pending = await attendanceRow({
      employee,
      dateKey: '2026-12-02',
      status: 'pending',
    });
    await Adjustment.create({
      employeeId: employee._id,
      periodId: period.id,
      type: 'bonus',
      amountMinor: 10_000,
      reason: 'Performance',
      createdBy: admin.user._id,
    });

    const first = await calculate(admin, runId);
    expect(first.status).toBe('calculated');
    expect(first.payslipCount).toBe(1);
    expect(first.period).toMatchObject({
      label: '2026-12',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });

    const detail = await request(app)
      .get(`/api/payroll/runs/${runId}`)
      .set('Authorization', admin.header);
    expect(detail.status).toBe(200);
    expect(detail.body.data.period.label).toBe('2026-12');
    expect(detail.body.data.payslipCount).toBe(1);

    const runList = await request(app)
      .get(`/api/payroll/runs?periodId=${period.id}&page=1&limit=1`)
      .set('Authorization', admin.header);
    expect(runList.status).toBe(200);
    expect(runList.body.data).toHaveLength(1);
    expect(runList.body.meta).toMatchObject({ page: 1, limit: 1, total: 1 });

    const slips = await payslipList(admin, runId);
    expect(slips.status).toBe(200);
    expect(slips.body.data).toHaveLength(1);
    const slip = slips.body.data[0];
    expect(slip).toMatchObject({
      employee: { id: String(employee._id), employeeNo: 'EMP-0001' },
      period: { label: '2026-12', startDate: '2026-12-01', endDate: '2026-12-31' },
      runStatus: 'calculated',
    });
    expect(slip.grossMinor).toBe(130_000);
    expect(slip.deductionsMinor).toBeGreaterThan(0);
    expect(slip.netMinor).toBe(slip.grossMinor - slip.deductionsMinor);
    expect(first.totals).toEqual({
      grossMinor: slip.grossMinor,
      deductionsMinor: slip.deductionsMinor,
      netMinor: slip.netMinor,
      employeeCount: 1,
    });
    expect(slip.earnings.some((line) => line.code === 'BONUS')).toBe(true);
    expect(slip.earnings.some((line) => line.minutes === 480)).toBe(false);

    const applied = await Adjustment.findOne({ periodId: period.id });
    expect(applied.status).toBe('applied');

    const second = await calculate(admin, runId);
    expect(second.totals).toEqual(first.totals);
    expect(await Payslip.countDocuments({ runId })).toBe(1);
    expect(await Adjustment.countDocuments({ periodId: period.id })).toBe(1);

    const pendingStored = await PayrollRun.findById(runId);
    expect(pendingStored.totals.employeeCount).toBe(1);
    expect(pending.status).toBe('pending');
  }, 30_000);

  it('approves and pays transactionally, and freezes the approved payslip', async () => {
    const admin = await adminSession();
    const { employee, runId } = await setupRun(admin);
    await calculate(admin, runId);

    const before = (await payslipList(admin, runId)).body.data[0];
    const storedBefore = await Payslip.findOne({ runId }).lean();

    const approved = await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');
    expect(approved.body.data.approvedAt).toBeTruthy();

    const twice = await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('INVALID_STATE');

    const salary = await request(app)
      .patch(`/api/employees/${employee._id}`)
      .set('Authorization', admin.header)
      .send({ baseRateMinor: 3_000_000 });
    expect(salary.status).toBe(200);

    const after = (await payslipList(admin, runId)).body.data[0];
    expect(after.grossMinor).toBe(before.grossMinor);
    expect(after.netMinor).toBe(before.netMinor);
    const storedAfter = await Payslip.findOne({ runId }).lean();
    expect(storedAfter.snapshot).toEqual(storedBefore.snapshot);

    const paid = await request(app)
      .post(`/api/payroll/runs/${runId}/pay`)
      .set('Authorization', admin.header);
    expect(paid.status).toBe(200);
    expect(paid.body.data.status).toBe('paid');
    expect(paid.body.data.paidAt).toBeTruthy();

    const payTwice = await request(app)
      .post(`/api/payroll/runs/${runId}/pay`)
      .set('Authorization', admin.header);
    expect(payTwice.status).toBe(409);

    const actions = await AuditLog.find({
      action: { $in: ['payroll.create', 'payroll.calculate', 'payroll.approve', 'payroll.pay'] },
    }).lean();
    expect(actions.map((row) => row.action).sort()).toEqual([
      'payroll.approve',
      'payroll.calculate',
      'payroll.create',
      'payroll.pay',
    ]);
  }, 30_000);

  it('includes a terminated employee who has approved attendance', async () => {
    const admin = await adminSession();
    const { runId } = await setupRun(admin);
    const terminated = await makeEmployee({
      email: 'terminated@example.com',
      employeeNo: 'EMP-0003',
      status: 'terminated',
    });
    await attendanceRow({
      employee: terminated.employee,
      dateKey: '2026-12-02',
      approvedBy: admin.user._id,
    });

    const calculated = await calculate(admin, runId);
    expect(calculated.totals.employeeCount).toBe(2);
    const slips = await payslipList(admin, runId);
    expect(slips.body.data.map((row) => row.employee.employeeNo).sort()).toEqual([
      'EMP-0001',
      'EMP-0003',
    ]);
  }, 30_000);

  it('refuses approval and keeps the run calculated when a payslip is invalid', async () => {
    const admin = await adminSession();
    const { runId } = await setupRun(admin);
    await calculate(admin, runId);

    await Payslip.collection.updateOne(
      { runId: new mongoose.Types.ObjectId(runId) },
      { $set: { grossMinor: 1.5 } }
    );

    const approve = await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    expect(approve.status).toBe(409);
    expect(approve.body.error.code).toBe('INVALID_STATE');

    const run = await PayrollRun.findById(runId).lean();
    expect(run.status).toBe('calculated');
    expect(run.approvedAt).toBeNull();
  }, 30_000);

  it('uses the new rate in a later period and leaves the calculated run on failure', async () => {
    const admin = await adminSession();
    const { employee, runId } = await setupRun(admin);
    await calculate(admin, runId);
    await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    await request(app)
      .post(`/api/payroll/runs/${runId}/pay`)
      .set('Authorization', admin.header);

    await request(app)
      .patch(`/api/employees/${employee._id}`)
      .set('Authorization', admin.header)
      .send({ baseRateMinor: 3_000_000 });

    const january = await createdPeriod(admin, {
      label: '2027-01',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      payDate: '2027-02-05',
    });
    await attendanceRow({
      employee,
      dateKey: '2027-01-04',
      approvedBy: admin.user._id,
    });
    const janRun = await createRun(admin, january.id);
    const janRunId = janRun.body.data.id;
    const janCalculated = await calculate(admin, janRunId);
    expect(janCalculated.totals.grossMinor).toBeGreaterThan(130_000);

    await expect(
      calculateRun({
        runId: janRunId,
        actor: actorFor(admin.user),
        calculate() {
          throw new Error('injected calculator failure');
        },
      })
    ).rejects.toThrow('injected calculator failure');

    const afterFailure = await PayrollRun.findById(janRunId).lean();
    expect(afterFailure.status).toBe('calculated');
    expect(afterFailure.totals).toEqual(janCalculated.totals);
    expect(await Payslip.countDocuments({ runId: janRunId })).toBe(1);
  }, 30_000);
});
