import { describe, expect, it } from 'vitest';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
  updateOwnContactSchema,
} from '../../src/modules/employees/employee.validation.js';
import { todayKey } from '../../src/shared/utils/dates.js';

function payload(overrides = {}) {
  return {
    email: 'juan@example.com',
    password: 'temporary-1234',
    employeeNo: 'EMP-0001',
    firstName: 'Juan',
    lastName: 'Dela Cruz',
    department: 'Finance',
    position: 'Payroll Officer',
    employmentType: 'full-time',
    dateHired: '2026-01-15',
    payType: 'monthly',
    baseRateMinor: 2600000,
    schedule: {
      workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      hoursPerDay: 8,
      nightShift: false,
    },
    ...overrides,
  };
}

function futureDateKey() {
  const [year, month, day] = todayKey().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 2)).toISOString().slice(0, 10);
}

describe('employee validation', () => {
  it('accepts a valid create payload', () => {
    expect(createEmployeeSchema.safeParse(payload()).success).toBe(true);
  });

  it('accepts linking an existing user without email or password', () => {
    const { email, password, ...rest } = payload();
    const result = createEmployeeSchema.safeParse({
      ...rest,
      userId: '64b000000000000000000001',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an empty work week', () => {
    const input = payload();
    const result = createEmployeeSchema.safeParse({
      ...input,
      schedule: { ...input.schedule, workDays: [] },
    });

    expect(result.success).toBe(false);
  });

  it('rejects an invalid time', () => {
    const input = payload();
    const result = createEmployeeSchema.safeParse({
      ...input,
      schedule: { ...input.schedule, startTime: '8:00' },
    });

    expect(result.success).toBe(false);
  });

  it('rejects a fractional base rate', () => {
    expect(createEmployeeSchema.safeParse(payload({ baseRateMinor: 1234.56 })).success).toBe(
      false
    );
  });

  it('rejects an unknown role key', () => {
    expect(createEmployeeSchema.safeParse(payload({ role: 'admin' })).success).toBe(false);
  });

  it('rejects email and password together with userId', () => {
    const result = createEmployeeSchema.safeParse({
      ...payload(),
      userId: '64b000000000000000000001',
    });

    expect(result.success).toBe(false);
  });

  it('rejects a create without a password when no userId is supplied', () => {
    const { password, ...rest } = payload();
    expect(createEmployeeSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects an email change through the update schema', () => {
    expect(updateEmployeeSchema.safeParse({ email: 'other@example.com' }).success).toBe(
      false
    );
  });

  it('rejects a future effective date', () => {
    const result = updateEmployeeSchema.safeParse({
      baseRateMinor: 2900000,
      effectiveFrom: futureDateKey(),
    });

    expect(result.success).toBe(false);
  });

  it('accepts a valid partial update and contact-only self update', () => {
    expect(updateEmployeeSchema.safeParse({ position: 'Senior Officer' }).success).toBe(true);
    expect(
      updateOwnContactSchema.safeParse({ contact: { phone: '0917 555 0100' } }).success
    ).toBe(true);
  });

  it('rejects protected fields on the self contact schema', () => {
    expect(
      updateOwnContactSchema.safeParse({ contact: { phone: '0917 555 0100' }, salary: 1 })
        .success
    ).toBe(false);
  });
});
