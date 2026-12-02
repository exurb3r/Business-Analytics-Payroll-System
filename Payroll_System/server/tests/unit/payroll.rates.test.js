import { describe, expect, it } from 'vitest';
import {
  computeDayPay,
  resolveRates,
} from '../../src/modules/payroll/payroll.calculator.js';
import {
  makeAttendance,
  makeEmployee,
} from '../fixtures/payroll.fixture.js';

describe('payroll rates and day pay', () => {
  it('resolves monthly, daily, and hourly rates', () => {
    const monthly = resolveRates(makeEmployee());
    const daily = resolveRates(
      makeEmployee({ payType: 'daily', baseRateMinor: 120_000 })
    );
    const hourly = resolveRates(
      makeEmployee({ payType: 'hourly', baseRateMinor: 15_000 })
    );

    expect(monthly.monthlyDays).toBeCloseTo(21.6667, 4);
    expect(monthly.dailyRateMinor).toBe(120_000);
    expect(monthly.hourlyRateMinor).toBe(15_000);
    expect(daily.dailyRateMinor).toBe(120_000);
    expect(hourly.dailyRateMinor).toBe(120_000);
  });

  it('splits a holiday into regular base and premium', () => {
    const day = computeDayPay({
      attendance: makeAttendance({
        lateMinutes: 0,
        overtimeMinutes: 0,
        dayType: 'regular_holiday',
        dayMultiplier: 2,
      }),
      dailyRateMinor: 120_000,
      hoursPerDay: 8,
      dayMultiplier: 2,
    });

    expect(day.basePayMinor).toBe(120_000);
    expect(day.premiumMinor).toBe(120_000);
    expect(day.earningsMinor).toBe(240_000);
  });

  it('computes overtime, night diff, and late lines once', () => {
    const day = computeDayPay({
      attendance: makeAttendance({ nightDiffMinutes: 480 }),
      dailyRateMinor: 120_000,
      hoursPerDay: 8,
      dayMultiplier: 1,
      overtimeMultiplier: 1.25,
      nightDiffMultiplier: 0.1,
    });

    expect(day.overtimeMinor).toBe(18_750);
    expect(day.nightDiffMinor).toBe(12_000);
    expect(day.lateMinor).toBe(2_500);
  });

  it('caps late and undertime at the day penalty cap', () => {
    const day = computeDayPay({
      attendance: makeAttendance({
        lateMinutes: 10_000,
        undertimeMinutes: 10_000,
        overtimeMinutes: 0,
        nightDiffMinutes: 0,
      }),
      dailyRateMinor: 120_000,
      hoursPerDay: 8,
      dayMultiplier: 1,
    });

    expect(day.lateMinor).toBe(120_000);
    expect(day.undertimeMinor).toBe(0);
  });

  it('rounds each line to the nearest centavo', () => {
    const day = computeDayPay({
      attendance: makeAttendance({
        lateMinutes: 0,
        overtimeMinutes: 1,
        nightDiffMinutes: 0,
      }),
      dailyRateMinor: 120_000,
      hoursPerDay: 8,
      dayMultiplier: 1,
    });

    expect(day.overtimeMinor).toBe(313);
  });

  it('rejects a day multiplier below one', () => {
    expect(() =>
      computeDayPay({
        attendance: makeAttendance({ dayMultiplier: 0.5 }),
        dailyRateMinor: 120_000,
        hoursPerDay: 8,
        dayMultiplier: 0.5,
      })
    ).toThrow(/at least 1/);
  });
});
