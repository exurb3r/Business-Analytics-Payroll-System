import { PayPeriod, periodDateKey } from './payPeriod.model.js';
import { PayrollRun } from './payrollRun.model.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { dateKeyOf, utcMidnight } from '../../shared/utils/dates.js';

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
  };
}

export function payPeriodDto(period) {
  return {
    id: String(period._id),
    label: period.label,
    startDate: periodDateKey(period.startDate),
    endDate: periodDateKey(period.endDate),
    payDate: periodDateKey(period.payDate),
    status: period.status,
    createdBy: String(period.createdBy),
    createdAt: period.createdAt ?? null,
    updatedAt: period.updatedAt ?? null,
  };
}

function duplicateError(error) {
  if (error?.code !== 11000) return null;
  return conflict('DUPLICATE', 'A pay period with this label or date range already exists');
}

async function findOverlap(startDate, endDate, excludeId = null) {
  const filter = {
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  };
  if (excludeId) filter._id = { $ne: excludeId };
  return PayPeriod.findOne(filter).lean();
}

export async function createPayPeriod(input, actor) {
  const startDate = utcMidnight(input.startDate);
  const endDate = utcMidnight(input.endDate);
  const payDate = utcMidnight(input.payDate);

  if (await findOverlap(startDate, endDate)) {
    throw conflict('DUPLICATE', 'A pay period already covers part of this range');
  }
  if (await PayPeriod.exists({ label: input.label })) {
    throw conflict('DUPLICATE', 'A pay period with this label already exists');
  }

  let period;
  try {
    period = await PayPeriod.create({
      label: input.label,
      startDate,
      endDate,
      payDate,
      createdBy: actor.actorId,
    });
  } catch (error) {
    throw duplicateError(error) ?? error;
  }

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.PAYROLL_PERIOD_CREATE,
    entity: 'payPeriods',
    entityId: period._id,
    after: payPeriodDto(period),
  });

  return payPeriodDto(period);
}

export async function listPayPeriods(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.year) {
    const start = new Date(Date.UTC(query.year, 0, 1));
    const end = new Date(Date.UTC(query.year, 11, 31));
    filter.startDate = { $lte: end };
    filter.endDate = { $gte: start };
  }

  const periods = await PayPeriod.find(filter).sort({ startDate: -1 }).lean();
  return periods.map(payPeriodDto);
}

export async function getPayPeriod(id) {
  const period = await PayPeriod.findById(id).lean();
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');
  return payPeriodDto(period);
}

export async function updatePayPeriod(id, input, actor) {
  const period = await PayPeriod.findById(id);
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');

  const run = await PayrollRun.findOne({ periodId: period._id }).lean();

  if (input.payDate !== undefined) {
    const nextPayDate = utcMidnight(input.payDate);
    if (nextPayDate < period.endDate) {
      throw conflict('INVALID_STATE', 'payDate must be on or after endDate');
    }
    if (run && nextPayDate.getTime() !== period.payDate.getTime()) {
      throw conflict('INVALID_STATE', 'Dates cannot change after a payroll run exists');
    }
    period.payDate = nextPayDate;
  }

  if (input.status !== undefined) {
    if (input.status === 'open' && period.status === 'closed') {
      throw conflict('INVALID_STATE', 'Closed periods cannot be reopened');
    }
    if (input.status === 'closed' && period.status !== 'closed') {
      if (run && run.status !== 'paid') {
        throw conflict(
          'INVALID_STATE',
          'A period can close only when it has no run or the run is paid'
        );
      }
      period.status = 'closed';
      await period.save();
      await writeAudit({
        ...auditFields(actor),
        action: AUDIT_ACTIONS.PAYROLL_PERIOD_CLOSE,
        entity: 'payPeriods',
        entityId: period._id,
        before: { status: 'open' },
        after: { status: 'closed', runStatus: run?.status ?? null },
      });
      return payPeriodDto(period);
    }
  }

  await period.save();
  return payPeriodDto(period);
}

export async function todayPeriod() {
  const today = utcMidnight(dateKeyOf(new Date()));
  return PayPeriod.findOne({
    startDate: { $lte: today },
    endDate: { $gte: today },
  }).lean();
}
