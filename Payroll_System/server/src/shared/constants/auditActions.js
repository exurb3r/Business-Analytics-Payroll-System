export const AUDIT_ACTIONS = Object.freeze({
  USER_ROLE_UPDATE: 'user.role.update',
  USER_STATUS_UPDATE: 'user.status.update',

  EMPLOYEE_CREATE: 'employee.create',
  EMPLOYEE_UPDATE: 'employee.update',
  EMPLOYEE_SALARY_UPDATE: 'employee.salary.update',
  EMPLOYEE_STATUS_UPDATE: 'employee.status.update',
  EMPLOYEE_BANK_REVEAL: 'employee.bank.reveal',

  ATTENDANCE_CREATE: 'attendance.create',
  ATTENDANCE_APPROVE: 'attendance.approve',
  ATTENDANCE_REJECT: 'attendance.reject',
  ATTENDANCE_OVERRIDE: 'attendance.override',

  PAYROLL_PERIOD_CREATE: 'payroll.period.create',
  PAYROLL_PERIOD_CLOSE: 'payroll.period.close',
  PAYROLL_CREATE: 'payroll.create',
  PAYROLL_CALCULATE: 'payroll.calculate',
  PAYROLL_APPROVE: 'payroll.approve',
  PAYROLL_PAY: 'payroll.pay',
  PAYROLL_ADJUSTMENT_CREATE: 'payroll.adjustment.create',
  PAYROLL_ADJUSTMENT_CANCEL: 'payroll.adjustment.cancel',

  SETTINGS_UPDATE: 'settings.update',
});
