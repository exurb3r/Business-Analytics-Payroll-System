import { describe, expect, it } from 'vitest';
import { calculatePayroll } from '../../src/modules/payroll/payroll.calculator.js';
import {
  PERIOD,
  ZERO_SETTINGS,
  deductionsByCode,
  earningsByCode,
  makeAttendance,
  makeEmployee,
  warningCodes,
} from '../fixtures/payroll.fixture.js';

const onTime = makeAttendance({
  timeIn: '08:00',
  timeOut: '17:00',
  lateMinutes: 0,
  overtimeMinutes: 0,
});

function calculate(overrides = {}) {
  return calculatePayroll({
    employee: makeEmployee(),
    period: PERIOD,
    attendance: [makeAttendance()],
    settings: ZERO_SETTINGS,
    ...overrides,
  });
}

describe('payroll calculator fixtures', () => {
  it('computes the canonical monthly regular day', () => {
    const result = calculate();

    expect(result.snapshot.dailyRateMinor).toBe(120_000);
    expect(earningsByCode(result).BASE_PAY).toBe(120_000);
    expect(earningsByCode(result).OVERTIME).toBe(18_750);
    expect(result.grossMinor).toBe(138_750);
    expect(deductionsByCode(result).LATE).toBe(2_500);
    expect(result.deductionsMinor).toBe(2_500);
    expect(result.netMinor).toBe(136_250);
    expect(result.daysWorked).toBe(1);
  });

  it('gives the same day result for a daily rate', () => {
    const result = calculate({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 120_000 }),
    });

    expect(result.snapshot.dailyRateMinor).toBe(120_000);
    expect(result.grossMinor).toBe(138_750);
    expect(result.netMinor).toBe(136_250);
  });

  it('derives an hourly rate of 15000 from 120000 per day', () => {
    const result = calculate({
      employee: makeEmployee({ payType: 'hourly', baseRateMinor: 15_000 }),
      attendance: [onTime],
    });

    expect(result.snapshot.dailyRateMinor).toBe(120_000);
    expect(result.snapshot.hourlyRateMinor).toBe(15_000);
    expect(result.grossMinor).toBe(120_000);
  });

  it('pays only the 10 days worked in a partial period', () => {
    const attendance = Array.from({ length: 10 }, (_, index) =>
      makeAttendance({
        ...onTime,
        dateKey: `2026-12-${String(index + 1).padStart(2, '0')}`,
      })
    );

    const result = calculate({ attendance });

    expect(result.daysWorked).toBe(10);
    expect(earningsByCode(result).BASE_PAY).toBe(1_200_000);
    expect(result.grossMinor).toBe(1_200_000);
  });

  it('returns zero pay and warnings with no attendance', () => {
    const result = calculate({ attendance: [] });

    expect(result.grossMinor).toBe(0);
    expect(result.netMinor).toBe(0);
    expect(result.deductions).toHaveLength(0);
    expect(warningCodes(result)).toEqual(
      expect.arrayContaining(['NO_ATTENDANCE', 'ZERO_PAY'])
    );
  });

  it('pays nothing for an absent day', () => {
    const result = calculate({
      attendance: [
        makeAttendance({
          isAbsent: true,
          timeIn: null,
          timeOut: null,
          lateMinutes: 0,
          overtimeMinutes: 0,
          nightDiffMinutes: 0,
        }),
      ],
    });

    expect(result.grossMinor).toBe(0);
    expect(result.daysAbsent).toBe(1);
    expect(warningCodes(result)).toContain('ZERO_PAY');
  });

  it('reduces overtime by a 30-minute break overrun', () => {
    const result = calculate({
      attendance: [
        makeAttendance({
          timeIn: '08:00',
          timeOut: '18:00',
          breakMinutes: 90,
          lateMinutes: 0,
          overtimeMinutes: 30,
        }),
      ],
    });

    expect(result.overtimeMinutes).toBe(30);
    expect(earningsByCode(result).OVERTIME).toBe(9_375);
    expect(result.grossMinor).toBe(129_375);
  });

  it('computes 480 night-diff minutes as 12000', () => {
    const employee = makeEmployee({
      schedule: {
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
        startTime: '22:00',
        endTime: '06:00',
        breakMinutes: 0,
        hoursPerDay: 8,
        nightShift: true,
      },
    });

    const result = calculate({
      employee,
      attendance: [
        makeAttendance({
          timeIn: '22:00',
          timeOut: '06:00',
          breakMinutes: 0,
          lateMinutes: 0,
          overtimeMinutes: 0,
          nightDiffMinutes: 480,
        }),
      ],
    });

    expect(result.nightDiffMinutes).toBe(480);
    expect(earningsByCode(result).NIGHT_DIFF).toBe(12_000);
    expect(result.grossMinor).toBe(132_000);
  });

  it('splits a regular holiday into base and premium', () => {
    const result = calculate({
      attendance: [
        makeAttendance({
          timeIn: '08:00',
          timeOut: '17:00',
          lateMinutes: 0,
          overtimeMinutes: 0,
          dayType: 'regular_holiday',
          dayMultiplier: 2,
        }),
      ],
    });

    expect(earningsByCode(result).BASE_PAY).toBe(120_000);
    expect(earningsByCode(result)['HOLIDAY_PREMIUM']).toBe(120_000);
    expect(result.grossMinor).toBe(240_000);
  });

  it('applies adjustments as earnings and deductions', () => {
    const result = calculate({
      attendance: [onTime],
      adjustments: [
        { type: 'allowance', amountMinor: 50_000, status: 'pending' },
        { type: 'bonus', amountMinor: 20_000, status: 'pending' },
        { type: 'deduction', amountMinor: 25_000, status: 'pending' },
        { type: 'loan', amountMinor: 15_000, status: 'pending' },
      ],
    });

    expect(result.grossMinor).toBe(190_000);
    expect(earningsByCode(result).ALLOWANCE).toBe(50_000);
    expect(earningsByCode(result).BONUS).toBe(20_000);
    expect(deductionsByCode(result).OTHER_DEDUCTION).toBe(25_000);
    expect(deductionsByCode(result).LOAN).toBe(15_000);
    expect(result.netMinor).toBe(150_000);
  });

  it('clamps a negative net and reports the shortfall', () => {
    const result = calculate({
      attendance: [onTime],
      adjustments: [{ type: 'loan', amountMinor: 500_000, status: 'pending' }],
    });

    expect(result.netMinor).toBe(0);
    expect(warningCodes(result)).toContain('NET_CLAMPED');
    expect(
      result.warnings.find((warning) => warning.code === 'NET_CLAMPED')
        .shortfallMinor
    ).toBe(380_000);
  });

  it('ignores pending and rejected attendance', () => {
    const result = calculate({
      attendance: [
        makeAttendance({ status: 'pending', dateKey: '2026-12-01' }),
        makeAttendance({ status: 'rejected', dateKey: '2026-12-02' }),
        makeAttendance({ ...onTime, dateKey: '2026-12-03' }),
      ],
    });

    expect(result.daysWorked).toBe(1);
    expect(result.grossMinor).toBe(120_000);
  });

  it('rounds each line and sums the rounded amounts', () => {
    const result = calculate({
      attendance: [
        makeAttendance({
          lateMinutes: 0,
          overtimeMinutes: 1,
          nightDiffMinutes: 0,
        }),
      ],
    });

    expect(earningsByCode(result).OVERTIME).toBe(313);
    expect(result.grossMinor).toBe(120_313);
  });
});
