export const EMPLOYEE_ID = '65f000000000000000000001';

export const PERIOD = {
  _id: '65f000000000000000000099',
  label: '2026-12',
  startDate: new Date('2026-12-01T00:00:00.000Z'),
  endDate: new Date('2026-12-31T00:00:00.000Z'),
};

export const ZERO_SETTINGS = Object.freeze({
  payFrequency: { type: 'monthly', periodsPerMonth: 1 },
  dayMultipliers: {
    regular: 1,
    rest_day: 1.3,
    special_working: 1,
    special_non_working: 1.3,
    regular_holiday: 2,
  },
  overtimeMultiplier: 1.25,
  nightDiffMultiplier: 0.1,
  sss: {
    type: 'table',
    brackets: [{ minMinor: 0, maxMinor: null, employeeMinor: 0 }],
  },
  philhealth: {
    rate: 0,
    employeeShare: 0.5,
    floorMinor: 0,
    ceilingMinor: 0,
  },
  hdmf: { rate: 0, baseCapMinor: 0, amountCapMinor: 0 },
  withholdingTax: {
    type: 'progressive',
    brackets: [{ minMinor: 0, maxMinor: null, baseMinor: 0, rate: 0 }],
  },
  holidays: [],
  versions: {
    payFrequency: 1,
    dayMultipliers: 1,
    overtimeMultiplier: 1,
    nightDiffMultiplier: 1,
    sss: 1,
    philhealth: 1,
    hdmf: 1,
    withholdingTax: 1,
    holidays: 1,
  },
});

export function makeEmployee(overrides = {}) {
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

export function makeAttendance(overrides = {}) {
  return {
    employeeId: EMPLOYEE_ID,
    dateKey: '2026-12-01',
    status: 'approved',
    isAbsent: false,
    timeIn: '08:10',
    timeOut: '18:00',
    breakMinutes: 60,
    minutesWorked: 530,
    lateMinutes: 10,
    undertimeMinutes: 0,
    overtimeMinutes: 60,
    nightDiffMinutes: 0,
    dayType: 'regular',
    dayMultiplier: 1,
    ...overrides,
  };
}

export function earningsByCode(result) {
  return Object.fromEntries(
    result.earnings.map((line) => [line.code, line.amountMinor])
  );
}

export function deductionsByCode(result) {
  return Object.fromEntries(
    result.deductions.map((line) => [line.code, line.amountMinor])
  );
}

export function warningCodes(result) {
  return result.warnings.map((warning) => warning.code);
}
