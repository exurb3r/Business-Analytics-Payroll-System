import { Payslip } from '../payroll/payslip.model.js';
import { PayrollRun } from '../payroll/payrollRun.model.js';
import { PayPeriod } from '../payroll/payPeriod.model.js';
import { payslipDto } from './payslip.dto.js';
import { ROLES } from '../../shared/constants/roles.js';
import { notFound } from '../../shared/errors/AppError.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';

function payslipQuery(filter) {
  return Payslip.find(filter)
    .populate('periodId', 'label startDate endDate')
    .populate('runId', 'status');
}

async function loadOne(filter) {
  const slip = await Payslip.findOne(filter).lean();
  if (!slip) return null;
  const [period, run] = await Promise.all([
    PayPeriod.findById(slip.periodId).lean(),
    PayrollRun.findById(slip.runId).lean(),
  ]);
  return { ...slip, periodId: period, runId: run };
}

async function paginate(filter, query) {
  const { page, limit, skip } = parsePagination(query);
  const [items, total] = await Promise.all([
    payslipQuery(filter)
      .sort({ periodStartDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payslip.countDocuments(filter),
  ]);
  return {
    items: items.map(payslipDto),
    meta: buildMeta(total, page, limit),
  };
}

function isAdmin(actor) {
  return actor.role === ROLES.ADMIN;
}

function employeeFilter(actor) {
  if (!actor.employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }
  return { employeeId: actor.employeeId };
}

export async function listMine(actor, query) {
  return paginate(employeeFilter(actor), query);
}

export async function listAll(query) {
  const filter = {};
  if (query.runId) filter.runId = query.runId;
  if (query.employeeId) filter.employeeId = query.employeeId;
  return paginate(filter, query);
}

export async function listForRun(runId, query) {
  if (!(await PayrollRun.exists({ _id: runId }))) {
    throw notFound('PAYROLL_RUN_NOT_FOUND', 'Payroll run not found');
  }
  return paginate({ runId }, query);
}

export async function getPayslip(id, actor) {
  const slip = await loadOne({ _id: id });
  if (!slip) throw notFound('NOT_FOUND', 'Payslip not found');
  if (!isAdmin(actor) && String(slip.employeeId) !== actor.employeeId) {
    throw notFound('NOT_FOUND', 'Payslip not found');
  }
  return payslipDto(slip);
}

export async function getPayslipForPdf(id, actor) {
  const slip = await loadOne({ _id: id });
  if (!slip) throw notFound('NOT_FOUND', 'Payslip not found');
  if (!isAdmin(actor) && String(slip.employeeId) !== actor.employeeId) {
    throw notFound('NOT_FOUND', 'Payslip not found');
  }
  return slip;
}
