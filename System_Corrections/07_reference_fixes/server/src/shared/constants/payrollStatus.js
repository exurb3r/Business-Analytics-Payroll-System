export const PAYROLL_STATUS = Object.freeze({
  DRAFT: 'draft',
  CALCULATED: 'calculated',
  APPROVED: 'approved',
  PAID: 'paid',
});

export const EDITABLE_PAYROLL_STATUSES = [
  PAYROLL_STATUS.DRAFT,
  PAYROLL_STATUS.CALCULATED,
];

export const LOCKED_PAYROLL_STATUSES = [
  PAYROLL_STATUS.APPROVED,
  PAYROLL_STATUS.PAID,
];
