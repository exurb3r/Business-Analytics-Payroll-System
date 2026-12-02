import { dateKeyOf } from '../../shared/utils/dates.js';

function objectIdString(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return String(value._id);
  return String(value);
}

export function employeeDto(employee, user = null) {
  const populatedUser =
    employee.userId && typeof employee.userId === 'object' && employee.userId.email
      ? employee.userId
      : null;
  const email = user?.email ?? populatedUser?.email ?? null;

  const schedule = employee.schedule ?? {};
  const contact = employee.contact ?? {};

  return {
    id: String(employee._id),
    userId: objectIdString(populatedUser?._id ?? employee.userId),
    ...(email ? { email } : {}),
    employeeNo: employee.employeeNo,
    firstName: employee.firstName,
    middleName: employee.middleName ?? '',
    lastName: employee.lastName,
    department: employee.department,
    position: employee.position,
    employmentType: employee.employmentType,
    dateHired: dateKeyOf(employee.dateHired),
    payType: employee.payType,
    baseRateMinor: employee.baseRateMinor,
    schedule: {
      workDays: schedule.workDays ?? [],
      startTime: schedule.startTime ?? '',
      endTime: schedule.endTime ?? '',
      breakMinutes: schedule.breakMinutes ?? 0,
      hoursPerDay: schedule.hoursPerDay ?? 0,
      nightShift: Boolean(schedule.nightShift),
    },
    contact: {
      phone: contact.phone ?? '',
      address: contact.address ?? '',
    },
    status: employee.status,
    taxStatus: employee.taxStatus,
    createdAt: employee.createdAt ?? null,
    updatedAt: employee.updatedAt ?? null,
  };
}
