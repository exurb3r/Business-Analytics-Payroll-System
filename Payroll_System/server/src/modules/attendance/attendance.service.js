import { Attendance } from './attendance.model.js';
import { Employee } from '../employees/employee.model.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import {
  ATTENDANCE_STATUS,
} from '../../shared/constants/attendanceStatus.js';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../shared/errors/AppError.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';
import { computeMinutes } from './attendance.calculator.js';
import { resolveDayType } from '../settings/holiday.service.js';
import { assertPeriodEditable } from '../payroll/payroll.lock.js';
import * as repository from './attendance.repository.js';

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
  };
}

function attendanceDto(record) {
  return {
    id: String(record._id),
    employeeId: String(record.employeeId),
    date: record.dateKey,
    timeIn: record.timeIn ?? null,
    timeOut: record.timeOut ?? null,
    breakMinutes: record.breakMinutes,
    isAbsent: Boolean(record.isAbsent),
    minutesWorked: record.minutesWorked,
    lateMinutes: record.lateMinutes,
    undertimeMinutes: record.undertimeMinutes,
    overtimeMinutes: record.overtimeMinutes,
    nightDiffMinutes: record.nightDiffMinutes,
    dayType: record.dayType,
    dayMultiplier: record.dayMultiplier,
    status: record.status,
    source: record.source,
    approvedBy: record.approvedBy ? String(record.approvedBy) : null,
    approvedAt: record.approvedAt ?? null,
    note: record.note ?? '',
    createdAt: record.createdAt ?? null,
    updatedAt: record.updatedAt ?? null,
  };
}

function auditSnapshot(record) {
  return {
    employeeId: String(record.employeeId),
    date: record.dateKey,
    status: record.status,
    minutesWorked: record.minutesWorked,
    lateMinutes: record.lateMinutes,
    undertimeMinutes: record.undertimeMinutes,
    overtimeMinutes: record.overtimeMinutes,
    nightDiffMinutes: record.nightDiffMinutes,
  };
}

function duplicateError(error) {
  if (error?.code !== 11000) return null;
  return conflict(
    'DUPLICATE',
    'Attendance already exists for this employee and date',
    [{ field: 'date', message: 'already exists for this employee' }]
  );
}

async function loadEmployee(employeeId) {
  if (!employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }
  const employee = await Employee.findById(employeeId).lean();
  if (!employee) throw notFound('NOT_FOUND', 'Employee not found');
  return employee;
}

function calculateMinutes(employee, { timeIn, timeOut, breakMinutes, isAbsent }) {
  if (!isAbsent && (!timeIn || !timeOut)) {
    throw unprocessable([
      { field: 'timeIn', message: 'timeIn and timeOut are required unless absent' },
    ]);
  }

  try {
    return computeMinutes({
      schedule: employee.schedule,
      timeIn,
      timeOut,
      breakMinutes,
      isAbsent,
    });
  } catch (error) {
    throw unprocessable([{ field: 'timeOut', message: error.message }]);
  }
}

function applyInput(record, input, employee) {
  const isAbsent =
    input.isAbsent !== undefined ? input.isAbsent : Boolean(record.isAbsent);
  const timeIn = isAbsent
    ? null
    : input.timeIn !== undefined
      ? input.timeIn
      : record.timeIn ?? null;
  const timeOut = isAbsent
    ? null
    : input.timeOut !== undefined
      ? input.timeOut
      : record.timeOut ?? null;
  const breakMinutes =
    input.breakMinutes !== undefined
      ? input.breakMinutes
      : record.breakMinutes ?? employee.schedule.breakMinutes;

  const minutes = calculateMinutes(employee, {
    timeIn,
    timeOut,
    breakMinutes,
    isAbsent,
  });

  record.timeIn = timeIn;
  record.timeOut = timeOut;
  record.isAbsent = isAbsent;
  record.breakMinutes = breakMinutes;
  Object.assign(record, minutes);

  if (input.note !== undefined) record.note = input.note;
  if (input.dayType !== undefined) record.dayType = input.dayType;
  if (input.dayMultiplier !== undefined) record.dayMultiplier = input.dayMultiplier;
}

async function writeAttendanceAudit(action, record, actor, before = null) {
  await writeAudit({
    ...auditFields(actor),
    action,
    entity: 'attendance',
    entityId: record._id,
    before,
    after: auditSnapshot(record),
  });
}

async function applyResolvedDayType(record, employee) {
  if (record.dayType !== 'regular' || Number(record.dayMultiplier) !== 1) return;

  const resolved = await resolveDayType({
    dateKey: record.dateKey,
    schedule: employee.schedule,
  });
  record.dayType = resolved.dayType;
  record.dayMultiplier = resolved.dayMultiplier;
}

export async function submitOwn(actor, input) {
  await assertPeriodEditable(input.date);
  const employee = await loadEmployee(actor.employeeId);
  const existing = await repository.findByEmployeeAndDateKey(
    actor.employeeId,
    input.date
  );

  if (existing && existing.status !== ATTENDANCE_STATUS.PENDING) {
    throw conflict(
      'INVALID_STATE',
      'Only pending attendance can be resubmitted'
    );
  }

  let record;
  let created = false;

  if (existing) {
    record = existing;
  } else {
    record = new Attendance({
      employeeId: actor.employeeId,
      dateKey: input.date,
      date: input.date,
      breakMinutes: input.breakMinutes ?? employee.schedule.breakMinutes,
      status: ATTENDANCE_STATUS.PENDING,
      source: 'self',
    });
    created = true;
  }

  record.status = ATTENDANCE_STATUS.PENDING;
  record.source = 'self';
  record.approvedBy = null;
  record.approvedAt = null;
  applyInput(record, input, employee);

  try {
    await record.save();
  } catch (error) {
    throw duplicateError(error) ?? error;
  }

  return { record: attendanceDto(record), created };
}

export async function updateOwn(actor, id, input) {
  const record = await repository.findById(id);
  if (
    !record ||
    !actor.employeeId ||
    String(record.employeeId) !== actor.employeeId
  ) {
    throw notFound('NOT_FOUND', 'Attendance not found');
  }

  if (record.status !== ATTENDANCE_STATUS.PENDING) {
    throw conflict('INVALID_STATE', 'Only pending attendance can be edited');
  }
  await assertPeriodEditable(record.dateKey);

  const employee = await loadEmployee(actor.employeeId);
  applyInput(record, input, employee);
  await record.save();

  return attendanceDto(record);
}

export async function listMine(actor, query) {
  if (!actor.employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }

  const { page, limit, skip } = parsePagination(query);
  const filter = {
    employeeId: actor.employeeId,
    dateKey: { $gte: query.from, $lte: query.to },
  };

  const [items, total] = await Promise.all([
    repository.listAttendance(filter, { skip, limit }),
    repository.countAttendance(filter),
  ]);

  return {
    items: items.map(attendanceDto),
    meta: buildMeta(total, page, limit),
  };
}

export async function listAll(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.date) {
    filter.dateKey = query.date;
  } else {
    filter.dateKey = { $gte: query.from, $lte: query.to };
  }
  if (query.employeeId) filter.employeeId = query.employeeId;
  if (query.status) filter.status = query.status;

  const [items, total] = await Promise.all([
    repository.listAttendance(filter, { skip, limit }),
    repository.countAttendance(filter),
  ]);

  return {
    items: items.map(attendanceDto),
    meta: buildMeta(total, page, limit),
  };
}

export async function createForEmployee(input, actor) {
  await assertPeriodEditable(input.date);
  const employee = await loadEmployee(input.employeeId);

  const existing = await repository.findByEmployeeAndDateKey(
    input.employeeId,
    input.date
  );
  if (existing) {
    throw conflict(
      'DUPLICATE',
      'Attendance already exists for this employee and date',
      [{ field: 'date', message: 'already exists for this employee' }]
    );
  }

  const record = new Attendance({
    employeeId: input.employeeId,
    dateKey: input.date,
    date: input.date,
    breakMinutes: input.breakMinutes ?? employee.schedule.breakMinutes,
    status: ATTENDANCE_STATUS.APPROVED,
    source: 'admin',
    approvedBy: actor.actorId,
    approvedAt: new Date(),
  });
  applyInput(record, input, employee);
  await applyResolvedDayType(record, employee);

  try {
    await record.save();
  } catch (error) {
    throw duplicateError(error) ?? error;
  }

  await writeAttendanceAudit(
    AUDIT_ACTIONS.ATTENDANCE_CREATE,
    record,
    actor
  );

  return attendanceDto(record);
}

export async function override(id, input, actor) {
  const record = await repository.findById(id);
  if (!record) throw notFound('NOT_FOUND', 'Attendance not found');
  await assertPeriodEditable(record.dateKey);

  const employee = await loadEmployee(record.employeeId);
  const before = auditSnapshot(record);

  applyInput(record, input, employee);
  if (input.dayType === undefined && input.dayMultiplier === undefined) {
    await applyResolvedDayType(record, employee);
  }
  record.status = ATTENDANCE_STATUS.APPROVED;
  record.source = 'admin';
  record.approvedBy = actor.actorId;
  record.approvedAt = new Date();
  await record.save();

  await writeAttendanceAudit(
    AUDIT_ACTIONS.ATTENDANCE_OVERRIDE,
    record,
    actor,
    before
  );

  return attendanceDto(record);
}

export async function approve(id, actor) {
  const record = await repository.findById(id);
  if (!record) throw notFound('NOT_FOUND', 'Attendance not found');

  if (
    record.status !== ATTENDANCE_STATUS.PENDING &&
    record.status !== ATTENDANCE_STATUS.REJECTED
  ) {
    throw conflict(
      'INVALID_STATE',
      'Only pending or rejected attendance can be approved'
    );
  }
  await assertPeriodEditable(record.dateKey);

  const before = auditSnapshot(record);
  const employee = await loadEmployee(record.employeeId);
  await applyResolvedDayType(record, employee);
  record.status = ATTENDANCE_STATUS.APPROVED;
  record.approvedBy = actor.actorId;
  record.approvedAt = new Date();
  await record.save();

  await writeAttendanceAudit(
    AUDIT_ACTIONS.ATTENDANCE_APPROVE,
    record,
    actor,
    before
  );

  return attendanceDto(record);
}

export async function reject(id, note, actor) {
  const record = await repository.findById(id);
  if (!record) throw notFound('NOT_FOUND', 'Attendance not found');

  if (
    record.status !== ATTENDANCE_STATUS.PENDING &&
    record.status !== ATTENDANCE_STATUS.APPROVED
  ) {
    throw conflict(
      'INVALID_STATE',
      'Only pending or approved attendance can be rejected'
    );
  }
  await assertPeriodEditable(record.dateKey);

  const before = auditSnapshot(record);
  record.status = ATTENDANCE_STATUS.REJECTED;
  record.note = note;
  record.approvedBy = null;
  record.approvedAt = null;
  await record.save();

  await writeAttendanceAudit(
    AUDIT_ACTIONS.ATTENDANCE_REJECT,
    record,
    actor,
    before
  );

  return attendanceDto(record);
}
