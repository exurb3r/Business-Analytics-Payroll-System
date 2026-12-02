import { Adjustment } from './adjustment.model.js';
import { PayPeriod } from './payPeriod.model.js';
import { Employee } from '../employees/employee.model.js';
import { assertPeriodWritableById } from './payroll.lock.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import { conflict, notFound } from '../../shared/errors/AppError.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
  };
}

export function adjustmentDto(row) {
  return {
    id: String(row._id),
    employeeId: String(row.employeeId),
    periodId: String(row.periodId),
    type: row.type,
    amountMinor: row.amountMinor,
    reason: row.reason,
    status: row.status,
    createdBy: String(row.createdBy),
    createdAt: row.createdAt ?? null,
    updatedAt: row.updatedAt ?? null,
  };
}

export async function createAdjustment(input, actor) {
  const [period, employee] = await Promise.all([
    PayPeriod.findById(input.periodId).lean(),
    Employee.findById(input.employeeId).lean(),
  ]);
  if (!period) throw notFound('PAY_PERIOD_NOT_FOUND', 'Pay period not found');
  if (!employee) throw notFound('EMPLOYEE_NOT_FOUND', 'Employee not found');

  await assertPeriodWritableById(period._id);

  const adjustment = await Adjustment.create({
    employeeId: employee._id,
    periodId: period._id,
    type: input.type,
    amountMinor: input.amountMinor,
    reason: input.reason,
    createdBy: actor.actorId,
  });

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.PAYROLL_ADJUSTMENT_CREATE,
    entity: 'adjustments',
    entityId: adjustment._id,
    after: adjustmentDto(adjustment),
  });

  return adjustmentDto(adjustment);
}

export async function cancelAdjustment(id, actor) {
  const adjustment = await Adjustment.findById(id);
  if (!adjustment) throw notFound('NOT_FOUND', 'Adjustment not found');
  if (adjustment.status !== 'pending') {
    throw conflict('INVALID_STATE', 'Only pending adjustments can be cancelled');
  }

  await assertPeriodWritableById(adjustment.periodId);

  const before = adjustmentDto(adjustment);
  adjustment.status = 'cancelled';
  await adjustment.save();

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.PAYROLL_ADJUSTMENT_CANCEL,
    entity: 'adjustments',
    entityId: adjustment._id,
    before,
    after: adjustmentDto(adjustment),
  });

  return adjustmentDto(adjustment);
}

export async function listAdjustments(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};
  if (query.periodId) filter.periodId = query.periodId;
  if (query.employeeId) filter.employeeId = query.employeeId;

  const [items, total] = await Promise.all([
    Adjustment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Adjustment.countDocuments(filter),
  ]);

  return {
    items: items.map(adjustmentDto),
    meta: buildMeta(total, page, limit),
  };
}
