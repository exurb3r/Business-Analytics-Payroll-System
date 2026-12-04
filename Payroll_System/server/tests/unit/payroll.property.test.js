import { describe, expect, it } from 'vitest';
import { calculatePayroll } from '../../src/modules/payroll/payroll.calculator.js';
import {
  PERIOD,
  ZERO_SETTINGS,
  makeAttendance,
  makeEmployee,
} from '../fixtures/payroll.fixture.js';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_TYPES = [
  'regular',
  'rest_day',
  'special_working',
  'special_non_working',
  'regular_holiday',
];
const ADJUSTMENT_TYPES = ['allowance', 'bonus', 'deduction', 'loan'];

function mulberry32(seed) {
  return function random() {
    let value = (seed += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

function pick(random, values) {
  return values[between(random, 0, values.length - 1)];
}

function randomCase(random, index) {
  const payType = pick(random, ['monthly', 'daily', 'hourly']);
  const employee = makeEmployee({
    _id: `65f0000000000000000${String(index).padStart(4, '0')}`,
    payType,
    baseRateMinor: between(random, 100_000, 5_000_000),
    schedule: {
      workDays: DAY_KEYS.slice(0, between(random, 1, 7)),
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      hoursPerDay: between(random, 1, 12),
      nightShift: false,
    },
  });

  const attendance = Array.from(
    { length: between(random, 0, 31) },
    (_, dayIndex) => {
      const absent = random() < 0.1;
      return makeAttendance({
        employeeId: employee._id,
        dateKey: `2026-12-${String(dayIndex + 1).padStart(2, '0')}`,
        status: 'approved',
        isAbsent: absent,
        timeIn: absent ? null : '08:00',
        timeOut: absent ? null : '17:00',
        breakMinutes: absent ? 0 : 60,
        lateMinutes: absent ? 0 : between(random, 0, 120),
        undertimeMinutes: absent ? 0 : between(random, 0, 120),
        overtimeMinutes: absent ? 0 : between(random, 0, 120),
        nightDiffMinutes: absent ? 0 : between(random, 0, 120),
        dayType: pick(random, DAY_TYPES),
        dayMultiplier: undefined,
      });
    }
  );

  if (random() < 0.3) {
    attendance.push(
      makeAttendance({
        employeeId: '65f000000000000000009999',
        dateKey: '2026-12-15',
      })
    );
  }

  const adjustments = Array.from(
    { length: between(random, 0, 4) },
    () => ({
      type: pick(random, ADJUSTMENT_TYPES),
      amountMinor: between(random, 0, 1_000_000),
      status: random() < 0.2 ? 'cancelled' : 'pending',
    })
  );

  return { employee, attendance, adjustments };
}

function expectSafeMinor(value) {
  expect(Number.isSafeInteger(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(0);
}

describe('payroll calculator properties', () => {
  it('keeps net between zero and gross and every amount a safe integer', () => {
    const random = mulberry32(20261204);

    for (let index = 0; index < 100; index += 1) {
      const { employee, attendance, adjustments } = randomCase(random, index);
      const result = calculatePayroll({
        employee,
        period: PERIOD,
        attendance,
        settings: ZERO_SETTINGS,
        adjustments,
      });

      expectSafeMinor(result.grossMinor);
      expectSafeMinor(result.deductionsMinor);
      expectSafeMinor(result.netMinor);
      expectSafeMinor(result.attendanceDeductionsMinor);
      expectSafeMinor(result.taxableGrossMinor);
      expectSafeMinor(result.monthlyEquivalentMinor);
      expectSafeMinor(result.statutory.sssMinor);
      expectSafeMinor(result.statutory.philHealthMinor);
      expectSafeMinor(result.statutory.hdmfMinor);
      expectSafeMinor(result.statutory.taxMinor);
      expectSafeMinor(result.statutory.taxableMonthlyMinor);
      for (const monthlyAmount of Object.values(result.statutory.monthly)) {
        expectSafeMinor(monthlyAmount);
      }
      expectSafeMinor(result.snapshot.baseRateMinor);
      expectSafeMinor(result.snapshot.dailyRateMinor);
      expectSafeMinor(result.snapshot.hourlyRateMinor);

      expect(result.netMinor).toBeLessThanOrEqual(result.grossMinor);
      expect(result.netMinor).toBeGreaterThanOrEqual(0);
      expect(result.grossMinor).toBe(
        result.earnings.reduce((sum, line) => sum + line.amountMinor, 0)
      );
      expect(result.deductionsMinor).toBe(
        result.deductions.reduce((sum, line) => sum + line.amountMinor, 0)
      );

      for (const line of [...result.earnings, ...result.deductions]) {
        expectSafeMinor(line.amountMinor);
        expect(line.amountMinor).toBeGreaterThan(0);
      }

      for (const warning of result.warnings) {
        if (warning.shortfallMinor !== undefined) {
          expectSafeMinor(warning.shortfallMinor);
        }
      }

      expect(Number.isSafeInteger(result.daysWorked)).toBe(true);
      expect(Number.isSafeInteger(result.daysAbsent)).toBe(true);
      expect(result.daysWorked + result.daysAbsent).toBeLessThanOrEqual(
        attendance.length
      );
    }
  });
});
