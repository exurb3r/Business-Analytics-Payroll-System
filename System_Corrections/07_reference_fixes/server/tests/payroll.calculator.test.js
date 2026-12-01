import { describe, expect, it } from 'vitest';
import { calculatePayroll, deriveDayMinutes, resolveRates } from '../src/modules/payroll/payroll.calculator.js';
import { DEFAULT_SETTINGS } from '../src/modules/settings/settings.seed.js';

const EMPLOYEE_ID = '65f000000000000000000001';

function makeEmployee(overrides = {}) {
  return {
    _id: EMPLOYEE_ID,
    employeeNo: 'EMP-0001',
    firstName: 'Juan',
    lastName: 'Dela Cruz',
    payType: 'monthly',
    baseRateMinor: 2_600_000,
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

function makeAttendance(overrides = {}) {
  return {
    employeeId: EMPLOYEE_ID,
    dateKey: '2026-12-01',
    status: 'approved',
    isAbsent: false,
    timeIn: '08:10',
    timeOut: '18:00',
    breakMinutes: 60,
    dayType: 'regular',
    dayMultiplier: 1,
    ...overrides,
  };
}

function totals(result) {
  return Object.fromEntries(result.earnings.map((line) => [line.code, line.amountMinor]));
}

function deductions(result) {
  return Object.fromEntries(result.deductions.map((line) => [line.code, line.amountMinor]));
}

const period = {
  _id: '65f000000000000000000099',
  label: '2026-12',
  startDate: new Date('2026-12-01T00:00:00.000Z'),
  endDate: new Date('2026-12-31T00:00:00.000Z'),
};

describe('payroll.calculator', () => {
  it('computes the canonical monthly regular-day example', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance: [makeAttendance()],
      settings: DEFAULT_SETTINGS,
    });

    expect(result.snapshot.dailyRateMinor).toBe(120_000);
    expect(totals(result).BASE_PAY).toBe(120_000);
    expect(totals(result).OVERTIME).toBe(18_750);
    expect(deductions(result).LATE).toBe(2_500);
    expect(result.grossMinor).toBe(138_750);
    expect(result.attendanceDeductionsMinor).toBe(2_500);
    expect(result.daysWorked).toBe(1);
  });

  it('supports daily and hourly pay types', () => {
    const daily = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 120_000 }),
      period,
      attendance: [makeAttendance({ timeIn: '08:00', timeOut: '17:00' })],
      settings: DEFAULT_SETTINGS,
    });
    const hourly = calculatePayroll({
      employee: makeEmployee({ payType: 'hourly', baseRateMinor: 15_000 }),
      period,
      attendance: [makeAttendance({ timeIn: '08:00', timeOut: '17:00' })],
      settings: DEFAULT_SETTINGS,
    });

    expect(daily.snapshot.dailyRateMinor).toBe(120_000);
    expect(hourly.snapshot.dailyRateMinor).toBe(120_000);
    expect(daily.grossMinor).toBe(120_000);
    expect(hourly.grossMinor).toBe(120_000);
  });

  it('pays earned days, not a full month, for a partial period', () => {
    const attendance = Array.from({ length: 10 }, (_, index) =>
      makeAttendance({
        dateKey: `2026-12-${String(index + 1).padStart(2, '0')}`,
        timeIn: '08:00',
        timeOut: '17:00',
      })
    );

    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance,
      settings: DEFAULT_SETTINGS,
    });

    expect(result.daysWorked).toBe(10);
    expect(totals(result).BASE_PAY).toBe(1_200_000);
    expect(result.grossMinor).toBe(1_200_000);
  });

  it('returns zero pay and no statutory deductions when there is no attendance', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance: [],
      settings: DEFAULT_SETTINGS,
    });

    expect(result.grossMinor).toBe(0);
    expect(result.netMinor).toBe(0);
    expect(result.deductions).toHaveLength(0);
    expect(result.warnings).toContain('NO_APPROVED_ATTENDANCE');
  });

  it('pays zero for an absent day', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance: [makeAttendance({ isAbsent: true, timeIn: null, timeOut: null })],
      settings: DEFAULT_SETTINGS,
    });

    expect(result.grossMinor).toBe(0);
    expect(result.daysAbsent).toBe(1);
  });

  it('splits holiday base and premium without double counting', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance: [makeAttendance({
        timeIn: '08:00',
        timeOut: '17:00',
        dayType: 'regular_holiday',
        dayMultiplier: 2,
      })],
      settings: DEFAULT_SETTINGS,
    });

    expect(totals(result).BASE_PAY).toBe(120_000);
    expect(totals(result)['HOLIDAY_PREMIUM']).toBe(120_000);
    expect(result.grossMinor).toBe(240_000);
  });

  it('computes night differential from the actual 22:00–06:00 overlap', () => {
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

    const result = calculatePayroll({
      employee,
      period,
      attendance: [makeAttendance({
        timeIn: '22:00',
        timeOut: '06:00',
        breakMinutes: 0,
      })],
      settings: DEFAULT_SETTINGS,
    });

    expect(result.nightDiffMinutes).toBe(480);
    expect(totals(result).NIGHT_DIFF).toBe(12_000);
    expect(result.grossMinor).toBe(132_000);
  });

  it('reduces overtime by break overrun instead of double-deducting', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      period,
      attendance: [makeAttendance({
        timeIn: '08:00',
        timeOut: '18:00',
        breakMinutes: 90,
      })],
      settings: DEFAULT_SETTINGS,
    });

    expect(result.overtimeMinutes).toBe(30);
    expect(totals(result).OVERTIME).toBe(9_375);
    expect(result.grossMinor).toBe(129_375);
  });

  it('computes tax after mandatory contributions', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      payFrequency: { periodsPerMonth: 1 },
      sssTable: [{ minMinor: 0, maxMinor: null, employeeMinor: 100_000 }],
      philHealth: { floorMinor: 0, ceilingMinor: 0, rate: 0, employeeShare: 0.5 },
      hdmf: { ceilingMinor: 0, rate: 0, maxEmployeeMinor: 0 },
      taxTable: [{ upToMinor: null, baseMinor: 0, overMinor: 0, rate: 0.1 }],
    };

    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 1_000_000 }),
      period,
      attendance: [makeAttendance({ timeIn: '08:00', timeOut: '17:00' })],
      settings,
    });

    // gross 1,000,000 - SSS 100,000 = taxable 900,000; tax 90,000; net 810,000
    expect(result.grossMinor).toBe(1_000_000);
    expect(deductions(result).SSS).toBe(100_000);
    expect(deductions(result).WITHHOLDING_TAX).toBe(90_000);
    expect(result.netMinor).toBe(810_000);
  });

  it('clamps a negative net at zero and records a warning', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      payFrequency: { periodsPerMonth: 1 },
      sssTable: [{ minMinor: 0, maxMinor: null, employeeMinor: 2_000_000 }],
      philHealth: { floorMinor: 0, ceilingMinor: 0, rate: 0, employeeShare: 0.5 },
      hdmf: { ceilingMinor: 0, rate: 0, maxEmployeeMinor: 0 },
      taxTable: [{ upToMinor: null, baseMinor: 0, overMinor: 0, rate: 0 }],
    };

    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 1_000_000 }),
      period,
      attendance: [makeAttendance({ timeIn: '08:00', timeOut: '17:00' })],
      settings,
    });

    expect(result.netMinor).toBe(0);
    expect(result.warnings).toContain('NET_CLAMPED_TO_ZERO');
  });

  it('derives minute values from schedule and actual times', () => {
    const minutes = deriveDayMinutes({
      attendance: makeAttendance(),
      schedule: makeEmployee().schedule,
    });

    expect(minutes.lateMinutes).toBe(10);
    expect(minutes.undertimeMinutes).toBe(0);
    expect(minutes.overtimeMinutes).toBe(60);
    expect(minutes.minutesWorked).toBe(530);
  });

  it('resolves rates without database access', () => {
    const rates = resolveRates(makeEmployee());
    expect(rates.monthlyDays).toBeCloseTo(21.6667, 4);
    expect(rates.dailyRateMinor).toBe(120_000);
    expect(rates.hourlyRateMinor).toBe(15_000);
  });
});
