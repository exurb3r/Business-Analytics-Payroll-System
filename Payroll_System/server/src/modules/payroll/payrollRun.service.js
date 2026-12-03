import mongoose from 'mongoose';
import { PayPeriod, periodDateKey } from './payPeriod.model.js';
import { PayrollRun } from './payrollRun.model.js';
import { Payslip } from './payslip.model.js';
import { Adjustment } from './adjustment.model.js';
import { Attendance } from '../attendance/attendance.model.js';
import { Employee } from '../employees/employee.model.js';
import { resolveSettings } from '../settings/settings.service.js';
import { calculatePayroll } from './payroll.calculator.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import {
  EDITABLE_PAYROLL_STATUSES,
  PAYROLL_STATUS,
} from '../../shared/constants/payrollStatus.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { dateKeyOf } from '../../shared/utils/dates.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
  };
}

function totalsOf(payslips) {
  return payslips.reduce(
    (acc, slip) => ({
      grossMinor: acc.grossMinor + slip.grossMinor,
      deductionsMinor: acc.deductionsMinor + slip.deductionsMinor,
      netMinor: acc.netMinor + slip.netMinor,
      employeeCount: acc.employeeCount + 1,
    }),
    { grossMinor: 0, deductionsMinor: 0, netMinor: 0, employeeCount: 0 }
  );
}

function periodSummary(period) {
  if (!period) return null;
  return {
    id: String(period._id),
    label: period.label,
    startDate: periodDateKey(period.startDate),
    endDate: periodDateKey(period.endDate),
    payDate: periodDateKey(period.payDate),
    status: period.status,
  };
}

export function runDto(run, { payslipCount, warningsCount } = {}) {
  const period = run.periodId && run.periodId.label ? run.periodId : null;
  return {
    id: String(run._id),
    periodId: String(period?._id ?? run.periodId),
    period: periodSummary(period),
    status: run.status,
    totals: {
      grossMinor: run.totals?.grossMinor ?? 0,
      deductionsMinor: run.totals?.deductionsMinor ?? 0,
      netMinor: run.totals?.netMinor ?? 0,
      employeeCount: run.totals?.employeeCount ?? 0,
    },
    createdBy: String(run.createdBy),
    calculatedAt: run.calculatedAt ?? null,
    approvedBy: run.approvedBy ? String(run.approvedBy) : null,
    approvedAt: run.approvedAt ?? null,
    paidAt: run.paidAt ?? null,
    createdAt: run.createdAt ?? null,
    updatedAt: run.updatedAt ?? null,
    ...(payslipCount === undefined ? {} : { payslipCount }),
    ...(warningsCount === undefined ? {} : { warningsCount }),
  };
}

export async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (String(error?.message ?? '').includes('Transaction numbers are only allowed')) {
      throw new Error(
        'MongoDB transactions require a replica set. Start the compose rs0 service or use the test replica set.'
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function loadRun(id) {
  const run = await PayrollRun.findById(id).populate(
    'periodId',
    'label startDate endDate payDate status'
  );
  if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  return run;
}

export async function createRun(input, actor) {
  const period = await PayPeriod.findById(input.periodId).lean();
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');
  if (period.status === 'closed') {
    throw conflict('INVALID_STATE', 'A closed period cannot start a payroll run');
  }
  if (await PayrollRun.exists({ periodId: period._id })) {
    throw conflict('DUPLICATE', 'A payroll run already exists for this period');
  }

  let run;
  try {
    run = await PayrollRun.create({
      periodId: period._id,
      status: PAYROLL_STATUS.DRAFT,
      createdBy: actor.actorId,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw conflict('DUPLICATE', 'A payroll run already exists for this period');
    }
    throw error;
  }

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.PAYROLL_CREATE,
    entity: 'payrollRuns',
    entityId: run._id,
    after: { periodId: String(period._id), status: run.status },
  });

  return getRun(run._id);
}

export async function listRuns(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};
  if (query.periodId) filter.periodId = query.periodId;
  if (query.status) filter.status = query.status;

  const [items, total] = await Promise.all([
    PayrollRun.find(filter)
      .populate('periodId', 'label startDate endDate payDate status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PayrollRun.countDocuments(filter),
  ]);

  return {
    items: items.map((run) => runDto(run)),
    meta: buildMeta(total, page, limit),
  };
}

export async function getRun(id) {
  const run = await loadRun(id);
  const [payslipCount, warningsCount] = await Promise.all([
    Payslip.countDocuments({ runId: run._id }),
    Payslip.countDocuments({ runId: run._id, 'warnings.0': { $exists: true } }),
  ]);
  return runDto(run, { payslipCount, warningsCount });
}

async function loadInputs(period) {
  const startKey = dateKeyOf(period.startDate);
  const endKey = dateKeyOf(period.endDate);

  const attendance = await Attendance.find({
    dateKey: { $gte: startKey, $lte: endKey },
    status: 'approved',
  }).lean();

  const attendanceEmployeeIds = attendance.map((row) => row.employeeId);
  const [employees, adjustments, resolved] = await Promise.all([
    Employee.find({
      $or: [
        { status: 'active' },
        { _id: { $in: attendanceEmployeeIds } },
      ],
    }).lean(),
    Adjustment.find({
      periodId: period._id,
      status: { $in: ['pending', 'applied'] },
    }).lean(),
    resolveSettings(endKey),
  ]);

  return {
    attendance,
    employees,
    adjustments,
    settings: { ...resolved.values, versions: resolved.versions },
  };
}

export async function calculateRun({
  runId,
  actor,
  calculate = calculatePayroll,
}) {
  const run = await loadRun(runId);
  if (!EDITABLE_PAYROLL_STATUSES.includes(run.status)) {
    throw conflict('PAYROLL_LOCKED', 'Approved or paid runs cannot be recalculated');
  }

  const periodId = run.periodId?._id ?? run.periodId;
  const period = await PayPeriod.findById(periodId).lean();
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');

  const { attendance, employees, adjustments, settings } = await loadInputs(period);

  // Calculation is pure and runs before the transaction. A thrown calculator
  // leaves the run and its payslips untouched.
  const results = employees.map((employee) => {
    const employeeKey = String(employee._id);
    return calculate({
      employee,
      period,
      attendance: attendance.filter(
        (row) => String(row.employeeId) === employeeKey
      ),
      adjustments: adjustments.filter(
        (row) => String(row.employeeId) === employeeKey
      ),
      settings,
    });
  });

  const totals = totalsOf(results);
  const includedEmployeeIds = new Set(
    employees.map((employee) => String(employee._id))
  );

  await withTransaction(async (session) => {
    const fresh = await PayrollRun.findById(runId).session(session);
    if (!fresh) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
    if (!EDITABLE_PAYROLL_STATUSES.includes(fresh.status)) {
      throw conflict('PAYROLL_LOCKED', 'Approved or paid runs cannot be recalculated');
    }

    await Payslip.deleteMany({ runId: fresh._id }, { session });

    if (results.length > 0) {
      await Payslip.insertMany(
        results.map((slip) => ({
          runId: fresh._id,
          employeeId: slip.employeeId,
          periodId: period._id,
          periodStartDate: period.startDate,
          earnings: slip.earnings,
          deductions: slip.deductions,
          grossMinor: slip.grossMinor,
          deductionsMinor: slip.deductionsMinor,
          netMinor: slip.netMinor,
          warnings: slip.warnings,
          snapshot: slip.snapshot,
        })),
        { session, ordered: true }
      );
    }

    const consumedAdjustmentIds = adjustments
      .filter(
        (row) =>
          row.status === 'pending' &&
          includedEmployeeIds.has(String(row.employeeId))
      )
      .map((row) => row._id);

    if (consumedAdjustmentIds.length > 0) {
      await Adjustment.updateMany(
        { _id: { $in: consumedAdjustmentIds }, status: 'pending' },
        { $set: { status: 'applied' } },
        { session }
      );
    }

    fresh.status = PAYROLL_STATUS.CALCULATED;
    fresh.totals = totals;
    fresh.calculatedAt = new Date();
    await fresh.save({ session });

    await writeAudit({
      ...auditFields(actor),
      action: AUDIT_ACTIONS.PAYROLL_CALCULATE,
      entity: 'payrollRuns',
      entityId: fresh._id,
      after: {
        status: fresh.status,
        totals,
        adjustmentCount: consumedAdjustmentIds.length,
      },
      session,
    });
  });

  return getRun(runId);
}

function assertPayslipAmounts(slips) {
  for (const slip of slips) {
    for (const value of [slip.grossMinor, slip.deductionsMinor, slip.netMinor]) {
      if (!Number.isSafeInteger(value) || value < 0) {
        throw conflict(
          'INVALID_STATE',
          'A payslip contains a non-integer or negative amount'
        );
      }
    }
    for (const line of [...(slip.earnings ?? []), ...(slip.deductions ?? [])]) {
      if (!Number.isSafeInteger(line.amountMinor) || line.amountMinor < 0) {
        throw conflict(
          'INVALID_STATE',
          'A payslip line contains a non-integer or negative amount'
        );
      }
    }
  }
}

export async function approveRun(runId, actor) {
  await withTransaction(async (session) => {
    const run = await PayrollRun.findById(runId).session(session);
    if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
    if (run.status !== PAYROLL_STATUS.CALCULATED) {
      throw conflict('INVALID_STATE', 'Only calculated runs can be approved');
    }

    const slips = await Payslip.find({ runId: run._id })
      .session(session)
      .lean();
    if (slips.length === 0) {
      throw conflict('INVALID_STATE', 'A run needs at least one payslip to approve');
    }
    assertPayslipAmounts(slips);

    const totals = totalsOf(slips);
    if (
      totals.grossMinor !== run.totals.grossMinor ||
      totals.deductionsMinor !== run.totals.deductionsMinor ||
      totals.netMinor !== run.totals.netMinor ||
      totals.employeeCount !== run.totals.employeeCount
    ) {
      throw conflict(
        'INVALID_STATE',
        'Run totals do not match its payslips; recalculate first'
      );
    }

    run.status = PAYROLL_STATUS.APPROVED;
    run.approvedBy = actor.actorId;
    run.approvedAt = new Date();
    await run.save({ session });

    await writeAudit({
      ...auditFields(actor),
      action: AUDIT_ACTIONS.PAYROLL_APPROVE,
      entity: 'payrollRuns',
      entityId: run._id,
      after: { status: run.status, totals: run.totals },
      session,
    });
  });

  return getRun(runId);
}

export async function payRun(runId, actor) {
  await withTransaction(async (session) => {
    const run = await PayrollRun.findById(runId).session(session);
    if (!run) throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
    if (run.status !== PAYROLL_STATUS.APPROVED) {
      throw conflict('INVALID_STATE', 'Only approved runs can be marked paid');
    }

    run.status = PAYROLL_STATUS.PAID;
    run.paidAt = new Date();
    await run.save({ session });

    await writeAudit({
      ...auditFields(actor),
      action: AUDIT_ACTIONS.PAYROLL_PAY,
      entity: 'payrollRuns',
      entityId: run._id,
      after: { status: run.status, paidAt: run.paidAt },
      session,
    });
  });

  return getRun(runId);
}
