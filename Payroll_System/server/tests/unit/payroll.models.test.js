import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PayPeriod } from '../../src/modules/payroll/payPeriod.model.js';
import { PayrollRun } from '../../src/modules/payroll/payrollRun.model.js';
import { Payslip } from '../../src/modules/payroll/payslip.model.js';
import { Adjustment } from '../../src/modules/payroll/adjustment.model.js';
import { connectTestDb, disconnectTestDb, clearTestDb } from '../setup/memoryServer.js';

const oid = () => new mongoose.Types.ObjectId();

beforeAll(async () => {
  await connectTestDb();
  await Promise.all([
    PayPeriod.init(),
    PayrollRun.init(),
    Payslip.init(),
    Adjustment.init(),
  ]);
}, 120000);

afterEach(clearTestDb);
afterAll(disconnectTestDb);

async function makePeriod(overrides = {}) {
  return PayPeriod.create({
    label: '2026-12',
    startDate: new Date(Date.UTC(2026, 11, 1)),
    endDate: new Date(Date.UTC(2026, 11, 31)),
    payDate: new Date(Date.UTC(2027, 0, 5)),
    createdBy: oid(),
    ...overrides,
  });
}

describe('payroll models', () => {
  it('enforces one run per period and one payslip per employee per run', async () => {
    const period = await makePeriod();
    const run = await PayrollRun.create({
      periodId: period._id,
      createdBy: oid(),
    });

    await expect(
      PayrollRun.create({ periodId: period._id, createdBy: oid() })
    ).rejects.toMatchObject({ code: 11000 });

    const slip = {
      runId: run._id,
      employeeId: oid(),
      periodId: period._id,
      grossMinor: 100,
      deductionsMinor: 0,
      netMinor: 100,
      snapshot: { employeeNo: 'EMP-0001', employeeName: 'Juan Dela Cruz' },
    };
    await Payslip.create(slip);
    await expect(Payslip.create(slip)).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects negative or fractional money and defaults warnings to []', async () => {
    const period = await makePeriod();
    const run = await PayrollRun.create({
      periodId: period._id,
      createdBy: oid(),
    });

    await expect(
      Payslip.create({
        runId: run._id,
        employeeId: oid(),
        periodId: period._id,
        grossMinor: -1,
        deductionsMinor: 0,
        netMinor: 0,
      })
    ).rejects.toThrow();

    await expect(
      Payslip.create({
        runId: run._id,
        employeeId: oid(),
        periodId: period._id,
        grossMinor: 1.5,
        deductionsMinor: 0,
        netMinor: 0,
      })
    ).rejects.toThrow();

    const slip = await Payslip.create({
      runId: run._id,
      employeeId: oid(),
      periodId: period._id,
      grossMinor: 0,
      deductionsMinor: 0,
      netMinor: 0,
    });
    expect(slip.warnings).toEqual([]);
  });

  it('requires positive adjustment amounts and rejects duplicate labels', async () => {
    const period = await makePeriod();
    await expect(
      makePeriod({
        startDate: new Date(Date.UTC(2027, 11, 1)),
        endDate: new Date(Date.UTC(2027, 11, 31)),
        payDate: new Date(Date.UTC(2028, 0, 5)),
      })
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      Adjustment.create({
        employeeId: oid(),
        periodId: period._id,
        type: 'bonus',
        amountMinor: 0,
        reason: 'Zero',
        createdBy: oid(),
      })
    ).rejects.toThrow();

    const adjustment = await Adjustment.create({
      employeeId: oid(),
      periodId: period._id,
      type: 'allowance',
      amountMinor: 5000,
      reason: 'Transport',
      createdBy: oid(),
    });
    expect(adjustment.status).toBe('pending');
  });
});
