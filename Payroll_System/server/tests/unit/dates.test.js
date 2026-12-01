import { describe, expect, it } from 'vitest';
import {
  assertDateKey,
  dateKeyOf,
  dayOfWeekKey,
  eachDateKey,
  fromMinutes,
  periodKeyOf,
  toMinutes,
  utcMidnight,
} from '../../src/shared/utils/dates.js';

describe('date helpers', () => {
  it('formats business dates in Asia/Manila', () => {
    expect(dateKeyOf(new Date('2026-11-30T15:30:00Z'))).toBe('2026-11-30');
    expect(dateKeyOf(new Date('2026-11-30T16:30:00Z'))).toBe('2026-12-01');
  });

  it('validates real calendar dates only', () => {
    expect(assertDateKey('2026-12-01')).toBe('2026-12-01');
    expect(() => assertDateKey('2026-02-30')).toThrow(/real calendar date/);
    expect(() => assertDateKey('12-01-2026')).toThrow(/YYYY-MM-DD/);
    expect(() => assertDateKey('2026-1-1')).toThrow(/YYYY-MM-DD/);
  });

  it('stores UTC midnight for a date key', () => {
    const date = utcMidnight('2026-12-01');
    expect(date.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('derives period and weekday keys', () => {
    expect(periodKeyOf('2026-12-01')).toBe('2026-12');
    expect(dayOfWeekKey('2026-12-01')).toBe('tue');
    expect(dayOfWeekKey('2026-12-06')).toBe('sun');
  });

  it('converts between HH:mm and minute offsets', () => {
    expect(toMinutes('08:05')).toBe(485);
    expect(fromMinutes(485)).toBe('08:05');
    expect(fromMinutes(1445)).toBe('00:05');
    expect(() => toMinutes('24:00')).toThrow(/HH:mm/);
  });

  it('iterates inclusive date ranges', () => {
    expect(eachDateKey('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});
