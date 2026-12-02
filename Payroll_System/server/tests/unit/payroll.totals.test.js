import { describe, expect, it } from 'vitest';
import { calculatePayroll } from '../../src/modules/payroll/payroll.calculator.js';
import {
  ZERO_SETTINGS,
  deductionsByCode,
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

describe('payroll totals', () => {
  it('computes tax after SSS, PhilHealth, and HDMF', () => {
    const settings = {
      ...ZERO_SETTINGS,
      sss: {
        type: 'table',
        brackets: [{ minMinor: 0, maxMinor: null, employeeMinor: 100_000 }],
      },
      withholdingTax: {
        type: 'progressive',
        brackets: [{ minMinor: 0, maxMinor: null, baseMinor: 0, rate: 0.1 }],
      },
    };

    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 1_000_000 }),
      attendance: [onTime],
      settings,
    });

    expect(result.grossMinor).toBe(1_000_000);
    expect(deductionsByCode(result).SSS).toBe(100_000);
    expect(deductionsByCode(result).WITHHOLDING_TAX).toBe(90_000);
    expect(result.netMinor).toBe(810_000);
  });

  it('monthlyizes a semi-monthly period before contributions and tax', () => {
    const settings = {
      ...ZERO_SETTINGS,
      payFrequency: { type: 'monthly', periodsPerMonth: 2 },
      sss: {
        type: 'table',
        brackets: [{ minMinor: 0, maxMinor: null, employeeMinor: 100_000 }],
      },
      withholdingTax: {
        type: 'progressive',
        brackets: [{ minMinor: 0, maxMinor: null, baseMinor: 0, rate: 0.1 }],
      },
    };

    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 500_000 }),
      attendance: [onTime],
      settings,
    });

    expect(result.monthlyEquivalentMinor).toBe(1_000_000);
    expect(deductionsByCode(result).SSS).toBe(50_000);
    expect(deductionsByCode(result).WITHHOLDING_TAX).toBe(45_000);
    expect(result.netMinor).toBe(405_000);
  });

  it('adds allowance and bonus and subtracts deduction and loan', () => {
    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 120_000 }),
      attendance: [onTime],
      settings: ZERO_SETTINGS,
      adjustments: [
        { type: 'allowance', amountMinor: 50_000, status: 'pending' },
        { type: 'bonus', amountMinor: 20_000, status: 'pending' },
        { type: 'deduction', amountMinor: 25_000, status: 'pending' },
        { type: 'loan', amountMinor: 15_000, status: 'pending' },
      ],
    });

    expect(result.grossMinor).toBe(190_000);
    expect(result.deductionsMinor).toBe(40_000);
    expect(result.netMinor).toBe(150_000);
  });

  it('clamps a negative net and records the shortfall', () => {
    const result = calculatePayroll({
      employee: makeEmployee({ payType: 'daily', baseRateMinor: 120_000 }),
      attendance: [onTime],
      settings: ZERO_SETTINGS,
      adjustments: [{ type: 'loan', amountMinor: 500_000, status: 'pending' }],
    });

    expect(result.netMinor).toBe(0);
    expect(warningCodes(result)).toContain('NET_CLAMPED');
    expect(result.warnings.find((warning) => warning.code === 'NET_CLAMPED')).toMatchObject(
      { shortfallMinor: 380_000 }
    );
  });

  it('returns zero pay and warnings with no approved attendance', () => {
    const result = calculatePayroll({
      employee: makeEmployee(),
      attendance: [],
      settings: ZERO_SETTINGS,
    });

    expect(result.grossMinor).toBe(0);
    expect(result.netMinor).toBe(0);
    expect(warningCodes(result)).toEqual(
      expect.arrayContaining(['NO_ATTENDANCE', 'ZERO_PAY'])
    );
  });
});
