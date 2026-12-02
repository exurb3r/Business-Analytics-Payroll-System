import mongoose from 'mongoose';
import { User } from '../users/user.model.js';
import { hashPassword } from '../auth/auth.password.js';
import { normalizeEmail } from '../auth/auth.service.js';
import { writeAudit } from '../audit/audit.service.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import { ROLES } from '../../shared/constants/roles.js';
import { conflict, notFound, unprocessable } from '../../shared/errors/AppError.js';
import { dateKeyOf, todayKey, utcMidnight } from '../../shared/utils/dates.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';
import { employeeDto } from './employee.dto.js';
import * as repository from './employee.repository.js';
import {
  decryptBankDetails,
  encryptBankUpdate,
  hasBankDetails,
  maskAccountNumber,
} from './bank.service.js';

const SCALAR_FIELDS = [
  'firstName',
  'middleName',
  'lastName',
  'department',
  'position',
  'employmentType',
  'payType',
  'baseRateMinor',
  'status',
  'taxStatus',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function auditFields(actor) {
  return {
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
  };
}

function duplicateError(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? error.keyValue ?? {});
  return conflict(
    'DUPLICATE',
    'An employee or account with this value already exists',
    fields.map((field) => ({ field, message: 'already exists' }))
  );
}

function bankSnapshot(bank = {}) {
  return {
    bankName: bank.bankName ?? '',
    accountName: bank.accountName ?? '',
    accountNumber: bank.accountNumberEncrypted ? '••••' : '',
  };
}

function profileSnapshot(employee) {
  return {
    employeeNo: employee.employeeNo,
    firstName: employee.firstName,
    middleName: employee.middleName ?? '',
    lastName: employee.lastName,
    department: employee.department,
    position: employee.position,
    employmentType: employee.employmentType,
    dateHired: dateKeyOf(employee.dateHired),
    schedule: {
      workDays: [...(employee.schedule?.workDays ?? [])],
      startTime: employee.schedule?.startTime ?? '',
      endTime: employee.schedule?.endTime ?? '',
      breakMinutes: employee.schedule?.breakMinutes ?? 0,
      hoursPerDay: employee.schedule?.hoursPerDay ?? 0,
      nightShift: Boolean(employee.schedule?.nightShift),
    },
    contact: {
      phone: employee.contact?.phone ?? '',
      address: employee.contact?.address ?? '',
    },
    taxStatus: employee.taxStatus,
    bank: bankSnapshot(employee.bank ?? {}),
  };
}

function employeeDocument(input, userId) {
  return {
    userId,
    employeeNo: input.employeeNo,
    firstName: input.firstName,
    middleName: input.middleName ?? '',
    lastName: input.lastName,
    department: input.department,
    position: input.position,
    employmentType: input.employmentType,
    dateHired: utcMidnight(input.dateHired),
    payType: input.payType,
    baseRateMinor: input.baseRateMinor,
    schedule: {
      workDays: input.schedule.workDays,
      startTime: input.schedule.startTime,
      endTime: input.schedule.endTime,
      breakMinutes: input.schedule.breakMinutes,
      hoursPerDay: input.schedule.hoursPerDay,
      nightShift: input.schedule.nightShift,
    },
    contact: {
      phone: input.contact?.phone ?? '',
      address: input.contact?.address ?? '',
    },
    status: 'active',
  };
}

function applyEmployeeUpdate(employee, input) {
  for (const field of SCALAR_FIELDS) {
    if (input[field] !== undefined) employee[field] = input[field];
  }

  if (input.dateHired !== undefined) employee.dateHired = utcMidnight(input.dateHired);

  if (input.schedule !== undefined) {
    employee.schedule = {
      workDays: input.schedule.workDays,
      startTime: input.schedule.startTime,
      endTime: input.schedule.endTime,
      breakMinutes: input.schedule.breakMinutes,
      hoursPerDay: input.schedule.hoursPerDay,
      nightShift: input.schedule.nightShift,
    };
  }

  if (input.contact !== undefined) {
    employee.contact = {
      phone:
        input.contact.phone !== undefined
          ? input.contact.phone
          : employee.contact?.phone ?? '',
      address:
        input.contact.address !== undefined
          ? input.contact.address
          : employee.contact?.address ?? '',
    };
  }

  if (input.bank !== undefined) {
    employee.bank = encryptBankUpdate(input.bank, employee.bank ?? {});
  }
}

export async function createEmployee(input, actor) {
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      let linkedUser;

      if (input.userId) {
        linkedUser = await User.findById(input.userId).session(session);
        if (!linkedUser) throw notFound('NOT_FOUND', 'User not found');

        if (await repository.existsByUserId(input.userId, session)) {
          throw conflict('DUPLICATE', 'This user already has an employee profile', [
            { field: 'userId', message: 'already linked' },
          ]);
        }
      } else {
        const email = normalizeEmail(input.email);
        if (await User.exists({ email }).session(session)) {
          throw conflict('DUPLICATE', 'An account with this email already exists', [
            { field: 'email', message: 'already exists' },
          ]);
        }

        [linkedUser] = await User.create(
          [
            {
              email,
              passwordHash,
              role: ROLES.USER,
              mustChangePassword: true,
            },
          ],
          { session }
        );
      }

      if (await repository.existsByEmployeeNo(input.employeeNo, session)) {
        throw conflict('DUPLICATE', 'This employee number already exists', [
          { field: 'employeeNo', message: 'already exists' },
        ]);
      }

      const employee = await repository.createEmployee(
        employeeDocument(input, linkedUser._id),
        session
      );

      await writeAudit(
        {
          ...auditFields(actor),
          action: AUDIT_ACTIONS.EMPLOYEE_CREATE,
          entity: 'employees',
          entityId: employee._id,
          after: {
            employeeNo: employee.employeeNo,
            userId: String(employee.userId),
            status: employee.status,
            payType: employee.payType,
            baseRateMinor: employee.baseRateMinor,
          },
        },
        { session }
      );

      return { employee, user: linkedUser };
    });

    return employeeDto(result.employee, result.user);
  } catch (error) {
    throw duplicateError(error) ?? error;
  } finally {
    await session.endSession();
  }
}

export async function listEmployees(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.status) filter.status = query.status;

  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    const search = [
      { employeeNo: regex },
      { firstName: regex },
      { lastName: regex },
    ];

    if (query.q.includes('@')) {
      const user = await User.findOne({ email: normalizeEmail(query.q) })
        .select('_id')
        .lean();
      if (user) search.push({ userId: user._id });
    }

    filter.$or = search;
  }

  const [items, total] = await Promise.all([
    repository.listEmployees(filter, { skip, limit }),
    repository.countEmployees(filter),
  ]);

  return {
    items: items.map((employee) => employeeDto(employee)),
    meta: buildMeta(total, page, limit),
  };
}

export async function getEmployee(id) {
  const employee = await repository.findById(id);
  if (!employee) throw notFound('NOT_FOUND', 'Employee not found');
  return employeeDto(employee);
}

export async function updateEmployee(id, input, actor) {
  if (input.effectiveFrom && input.effectiveFrom > todayKey()) {
    throw unprocessable([
      { field: 'effectiveFrom', message: 'Future effective dates are not supported' },
    ]);
  }

  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      const employee = await repository.findRawById(id, session);
      if (!employee) throw notFound('NOT_FOUND', 'Employee not found');

      const linkedUser = await User.findById(employee.userId)
        .select('email isActive')
        .session(session);
      if (!linkedUser) throw notFound('NOT_FOUND', 'Linked user account not found');

      const beforeProfile = profileSnapshot(employee);
      const beforeStatus = employee.status;
      const beforeSalary = {
        payType: employee.payType,
        baseRateMinor: employee.baseRateMinor,
      };
      const beforeUserActive = Boolean(linkedUser.isActive);
      const beforeBankState = JSON.stringify({
        bankName: employee.bank?.bankName ?? '',
        accountName: employee.bank?.accountName ?? '',
        accountNumberEncrypted: employee.bank?.accountNumberEncrypted ?? '',
      });

      applyEmployeeUpdate(employee, input);
      await employee.save({ session });

      const statusChanged = employee.status !== beforeStatus;
      if (statusChanged && employee.status !== 'active' && linkedUser.isActive) {
        linkedUser.isActive = false;
        await linkedUser.save({ session });
      }

      const salaryChanged =
        employee.payType !== beforeSalary.payType ||
        employee.baseRateMinor !== beforeSalary.baseRateMinor;
      const profileChanged =
        JSON.stringify(profileSnapshot(employee)) !== JSON.stringify(beforeProfile);
      const bankChanged =
        JSON.stringify({
          bankName: employee.bank?.bankName ?? '',
          accountName: employee.bank?.accountName ?? '',
          accountNumberEncrypted: employee.bank?.accountNumberEncrypted ?? '',
        }) !== beforeBankState;

      if (salaryChanged) {
        await writeAudit(
          {
            ...auditFields(actor),
            action: AUDIT_ACTIONS.EMPLOYEE_SALARY_UPDATE,
            entity: 'employees',
            entityId: employee._id,
            before: { ...beforeSalary, effectiveFrom: todayKey() },
            after: {
              payType: employee.payType,
              baseRateMinor: employee.baseRateMinor,
              effectiveFrom: todayKey(),
            },
          },
          { session }
        );
      }

      if (statusChanged) {
        await writeAudit(
          {
            ...auditFields(actor),
            action: AUDIT_ACTIONS.EMPLOYEE_STATUS_UPDATE,
            entity: 'employees',
            entityId: employee._id,
            before: { status: beforeStatus, userActive: beforeUserActive },
            after: {
              status: employee.status,
              userActive: Boolean(linkedUser.isActive),
            },
          },
          { session }
        );
      }

      if (profileChanged || bankChanged) {
        await writeAudit(
          {
            ...auditFields(actor),
            action: AUDIT_ACTIONS.EMPLOYEE_UPDATE,
            entity: 'employees',
            entityId: employee._id,
            before: beforeProfile,
            after: profileSnapshot(employee),
          },
          { session }
        );
      }

      return { employee, user: linkedUser };
    });

    return employeeDto(result.employee, result.user);
  } catch (error) {
    throw duplicateError(error) ?? error;
  } finally {
    await session.endSession();
  }
}

export async function getMyProfile(employeeId) {
  if (!employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }
  return getEmployee(employeeId);
}

export async function updateMyContact(employeeId, input, actor) {
  if (!employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }

  const employee = await repository.findRawById(employeeId);
  if (!employee) throw notFound('NOT_FOUND', 'Employee profile not found');

  const before = {
    phone: employee.contact?.phone ?? '',
    address: employee.contact?.address ?? '',
  };

  employee.contact = {
    phone: input.contact.phone !== undefined ? input.contact.phone : before.phone,
    address: input.contact.address !== undefined ? input.contact.address : before.address,
  };
  await employee.save();

  const after = {
    phone: employee.contact.phone,
    address: employee.contact.address,
  };

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.EMPLOYEE_UPDATE,
    entity: 'employees',
    entityId: employee._id,
    before: { contact: before },
    after: { contact: after },
  });

  const user = await User.findById(employee.userId).select('email').lean();
  return employeeDto(employee, user);
}

export async function revealBank(id, actor) {
  const employee = await repository.findRawById(id);
  if (!employee) throw notFound('NOT_FOUND', 'Employee not found');
  if (!hasBankDetails(employee.bank)) {
    throw notFound('NOT_FOUND', 'No bank details on file');
  }

  const bank = decryptBankDetails(employee);

  await writeAudit({
    ...auditFields(actor),
    action: AUDIT_ACTIONS.EMPLOYEE_BANK_REVEAL,
    entity: 'employees',
    entityId: employee._id,
    after: {
      bankName: bank.bankName,
      accountName: bank.accountName,
      accountNumber: maskAccountNumber(bank.accountNumber),
    },
  });

  return bank;
}
