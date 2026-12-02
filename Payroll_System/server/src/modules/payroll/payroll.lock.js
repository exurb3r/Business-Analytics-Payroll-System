import { PayPeriod } from './payPeriod.model.js';
import { PayrollRun } from './payrollRun.model.js';
import { LOCKING_PAYROLL_STATUSES } from '../../shared/constants/payrollStatus.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { utcMidnight } from '../../shared/utils/dates.js';

function closedError() {
  return conflict(
    'INVALID_STATE',
    'Pay period is closed (PERIOD_CLOSED); its inputs cannot change'
  );
}

function lockedError() {
  return conflict(
    'PAYROLL_LOCKED',
    'Payroll has been calculated for this period; its inputs are locked'
  );
}

export async function findPeriodForDate(dateKey) {
  const date = utcMidnight(dateKey);
  return PayPeriod.findOne({
    startDate: { $lte: date },
    endDate: { $gte: date },
  }).lean();
}

export async function assertPeriodWritableById(periodId) {
  const period = await PayPeriod.findById(periodId).lean();
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');
  if (period.status === 'closed') throw closedError();

  const run = await PayrollRun.findOne({
    periodId: period._id,
    status: { $in: LOCKING_PAYROLL_STATUSES },
  }).lean();
  if (run) throw lockedError();
  return period;
}

/**
 * Throw when the date belongs to a closed or calculated/approved/paid period.
 * Dates outside every period remain editable (for example future attendance).
 */
export async function assertPeriodEditable(dateKey) {
  const period = await findPeriodForDate(dateKey);
  if (!period) return null;
  return assertPeriodWritableById(period._id);
}
