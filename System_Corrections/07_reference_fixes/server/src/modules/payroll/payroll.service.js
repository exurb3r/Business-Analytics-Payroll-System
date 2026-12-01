import mongoose from 'mongoose';
import { Attendance } from '../attendance/attendance.model.js';
import { Employee } from '../employees/employee.model.js';
import { PayPeriod } from './payPeriod.model.js';
import { PayrollRun } from './payrollRun.model.js';
import { Payslip } from './payslip.model.js';
import { Adjustment } from './adjustment.model.js';
import { Settings } from '../settings/settings.model.js';
import { DEFAULT_SETTINGS } from '../settings/settings.seed.js';
import { calculatePayroll } from './payroll.calculator.js';
import { writeAudit } from '../audit/audit.service.js';
import {
  EDITABLE_PAYROLL_STATUSES,
  LOCKED_PAYROLL_STATUSES,
  PAYROLL_STATUS,
} from '../../shared/constants/payrollStatus.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { dateKeyOf, utcMidnight } from '../../shared/utils/dates.js';

async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    if (String(err?.message || '').includes('Transaction numbers are only allowed')) {
      throw new Error(
        'MongoDB transactions require a replica set. Start a single-node replica set for local development (see 03_backend_rebuild_guide.md).'
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function loadSettingsForPeriod(period) {
  const docs = await Settings.find({
    effectiveFrom: { $lte: period.endDate },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: period.startDate } }],
  }).sort({ effectiveFrom: -1 });

  const byKey = {};
  const versions = { ...DEFAULT_SETTINGS.versions };

  for (const doc of docs) {
    if (!byKey[doc.key]) {
      byKey[doc.key] = doc.value;
      versions[doc.key] = doc.version;
    }
  }

  return {
    ...DEFAULT_SETTINGS,
    ...byKey,
    versions,
  };
}

async function loadApprovedAttendance(employeeIds, period) {
  return Attendance.find({
    employeeId: { $in: employeeIds },
    dateKey: {
      $gte: dateKeyOf(period.startDate),
      $lte: dateKeyOf(period.endDate),
    },
    status: 'approved',
  }).lean();
}

async function loadAdjustments(periodId) {
  return Adjustment.find({
    periodId,
    status: { $ne: 'cancelled' },
  }).lean();
}

export async function createRun({ periodId, actorId }) {
  const period = await PayPeriod.findById(periodId);
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');

  const existing = await PayrollRun.findOne({ periodId: period._id });
  if (existing) throw conflict('DUPLICATE', 'A payroll run already exists for this period');

  const run = await PayrollRun.create({
    periodId: period._id,
    status: PAYROLL_STATUS.DRAFT,
    createdBy: actorId,
  });

  return run;
}

export async function calculateRun({ runId, actorId, ip = '', requestId = '' }) {
  const run = await PayrollRun.findById(runId);
  if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  if (!EDITABLE_PAYROLL_STATUSES.includes(run.status)) {
    throw conflict('PAYROLL_LOCKED', 'Approved or paid runs cannot be recalculated');
  }

  const period = await PayPeriod.findById(run.periodId);
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');

  const employees = await Employee.find({ status: 'active' }).lean();
  const settings = await loadSettingsForPeriod(period);
  const attendance = await loadApprovedAttendance(employees.map((e) => e._id), period);
  const adjustments = await loadAdjustments(period._id);

  const results = employees.map((employee) => {
    const employeeAttendance = attendance.filter(
      (row) => row.employeeId.toString() === employee._id.toString()
    );
    const employeeAdjustments = adjustments.filter(
      (row) => row.employeeId.toString() === employee._id.toString()
    );

    return calculatePayroll({
      employee,
      period,
      attendance: employeeAttendance,
      settings,
      adjustments: employeeAdjustments,
    });
  });

  const totals = results.reduce(
    (acc, slip) => {
      acc.grossMinor += slip.grossMinor;
      acc.deductionsMinor += slip.deductionsMinor;
      acc.netMinor += slip.netMinor;
      acc.employeeCount += 1;
      return acc;
    },
    { grossMinor: 0, deductionsMinor: 0, netMinor: 0, employeeCount: 0 }
  );

  await withTransaction(async (session) => {
    await Payslip.deleteMany({ runId: run._id }, { session });

    if (results.length > 0) {
      await Payslip.insertMany(
        results.map((slip) => ({
          runId: run._id,
          employeeId: slip.employeeId,
          periodId: period._id,
          earnings: slip.earnings,
          deductions: slip.deductions,
          grossMinor: slip.grossMinor,
          netMinor: slip.netMinor,
          snapshot: slip.snapshot,
        })),
        { session }
      );
    }

    await Adjustment.updateMany(
      { periodId: period._id, status: 'pending' },
      { $set: { status: 'applied' } },
      { session }
    );

    run.status = PAYROLL_STATUS.CALCULATED;
    run.totals = totals;
    run.calculatedAt = new Date();
    await run.save({ session });

    await writeAudit({
      actorId,
      action: 'payroll.calculate',
      entity: 'PayrollRun',
      entityId: run._id,
      after: { totals },
      ip,
      requestId,
      session,
    });
  });

  return { run, results, totals };
}

export async function approveRun({ runId, actorId, ip = '', requestId = '' }) {
  const run = await PayrollRun.findById(runId);
  if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  if (run.status !== PAYROLL_STATUS.CALCULATED) {
    throw conflict('INVALID_STATE', 'Only calculated runs can be approved');
  }

  const payslipCount = await Payslip.countDocuments({ runId: run._id });
  if (payslipCount !== run.totals.employeeCount) {
    throw conflict('INVALID_STATE', 'Payslip count does not match run totals; recalculate first');
  }

  await withTransaction(async (session) => {
    run.status = PAYROLL_STATUS.APPROVED;
    run.approvedBy = actorId;
    run.approvedAt = new Date();
    await run.save({ session });

    await writeAudit({
      actorId,
      action: 'payroll.approve',
      entity: 'PayrollRun',
      entityId: run._id,
      after: { totals: run.totals },
      ip,
      requestId,
      session,
    });
  });

  return run;
}

export async function payRun({ runId, actorId, ip = '', requestId = '' }) {
  const run = await PayrollRun.findById(runId);
  if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  if (run.status !== PAYROLL_STATUS.APPROVED) {
    throw conflict('INVALID_STATE', 'Only approved runs can be marked paid');
  }

  await withTransaction(async (session) => {
    run.status = PAYROLL_STATUS.PAID;
    run.paidAt = new Date();
    await run.save({ session });

    await writeAudit({
      actorId,
      action: 'payroll.pay',
      entity: 'PayrollRun',
      entityId: run._id,
      after: { paidAt: run.paidAt },
      ip,
      requestId,
      session,
    });
  });

  return run;
}

export async function assertAttendanceMutable(employeeId, dateKey) {
  const date = utcMidnight(dateKey);
  const period = await PayPeriod.findOne({
    startDate: { $lte: date },
    endDate: { $gte: date },
  });
  if (!period) return;

  const lockedRun = await PayrollRun.findOne({
    periodId: period._id,
    status: { $in: LOCKED_PAYROLL_STATUSES },
  });
  if (lockedRun) {
    throw conflict(
      'PAYROLL_LOCKED',
      'Attendance cannot change for an approved or paid payroll period'
    );
  }
}

export async function getRunWithPayslips(runId) {
  const run = await PayrollRun.findById(runId).populate('periodId').lean();
  if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  const payslips = await Payslip.find({ runId }).lean();
  return { run, payslips };
}
