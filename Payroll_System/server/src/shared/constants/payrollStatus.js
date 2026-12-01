export const PAYROLL_STATUS = Object.freeze({
  DRAFT: 'draft',
  CALCULATED: 'calculated',
  APPROVED: 'approved',
  PAID: 'paid',
});

export const ALL_PAYROLL_STATUSES = Object.freeze(Object.values(PAYROLL_STATUS));

export const EDITABLE_PAYROLL_STATUSES = Object.freeze([
  PAYROLL_STATUS.DRAFT,
  PAYROLL_STATUS.CALCULATED,
]);

export const LOCKING_PAYROLL_STATUSES = Object.freeze([
  PAYROLL_STATUS.CALCULATED,
  PAYROLL_STATUS.APPROVED,
  PAYROLL_STATUS.PAID,
]);
