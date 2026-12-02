import { describe, expect, it } from 'vitest';
import {
  adminAttendanceCreateSchema,
  adminAttendanceUpdateSchema,
  rejectAttendanceSchema,
  selfAttendanceCreateSchema,
  selfAttendanceQuerySchema,
  selfAttendanceUpdateSchema,
} from '../../src/modules/attendance/attendance.validation.js';
import { todayKey } from '../../src/shared/utils/dates.js';

function dateKeyOffset(days) {
  const [year, month, day] = todayKey().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function payload(overrides = {}) {
  return {
    date: dateKeyOffset(-1),
    timeIn: '08:00',
    timeOut: '17:00',
    breakMinutes: 60,
    isAbsent: false,
    note: '',
    ...overrides,
  };
}

describe('attendance validation', () => {
  it('accepts a valid self submission', () => {
    expect(selfAttendanceCreateSchema.safeParse(payload()).success).toBe(true);
  });

  it('rejects an absent row with times', () => {
    expect(
      selfAttendanceCreateSchema.safeParse(
        payload({ isAbsent: true, timeIn: '08:00', timeOut: '17:00' })
      ).success
    ).toBe(false);
  });

  it('rejects a missing timeOut', () => {
    expect(
      selfAttendanceCreateSchema.safeParse(payload({ timeOut: undefined })).success
    ).toBe(false);
  });

  it('rejects a future date for employees but allows it for admins', () => {
    const future = dateKeyOffset(2);
    expect(selfAttendanceCreateSchema.safeParse(payload({ date: future })).success).toBe(
      false
    );
    expect(
      adminAttendanceCreateSchema.safeParse({
        employeeId: '64b000000000000000000001',
        ...payload({ date: future }),
      }).success
    ).toBe(true);
  });

  it('rejects employee-supplied protected fields', () => {
    expect(
      selfAttendanceCreateSchema.safeParse({
        ...payload(),
        employeeId: '64b000000000000000000001',
      }).success
    ).toBe(false);
  });

  it('requires employeeId on an admin create', () => {
    expect(adminAttendanceCreateSchema.safeParse(payload()).success).toBe(false);
  });

  it('rejects a range longer than 366 days', () => {
    const result = selfAttendanceQuerySchema.safeParse({
      from: dateKeyOffset(-400),
      to: todayKey(),
    });

    expect(result.success).toBe(false);
  });

  it('defaults the query range to the current month', () => {
    const result = selfAttendanceQuerySchema.safeParse({});

    expect(result.success).toBe(true);
    expect(result.data.from).toBe(`${todayKey().slice(0, 7)}-01`);
    expect(result.data.to).toBe(todayKey());
  });

  it('allows admin override fields and rejects them on self edits', () => {
    expect(
      adminAttendanceUpdateSchema.safeParse({
        timeIn: '08:10',
        timeOut: '18:00',
        dayType: 'special_working',
        dayMultiplier: 1.3,
      }).success
    ).toBe(true);

    expect(
      selfAttendanceUpdateSchema.safeParse({
        dayType: 'special_working',
        dayMultiplier: 1.3,
      }).success
    ).toBe(false);
  });

  it('requires a rejection note', () => {
    expect(rejectAttendanceSchema.safeParse({ note: '' }).success).toBe(false);
    expect(rejectAttendanceSchema.safeParse({ note: 'Missing punch' }).success).toBe(
      true
    );
  });
});
