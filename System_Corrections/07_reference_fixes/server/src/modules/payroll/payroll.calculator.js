import { DEFAULT_SETTINGS } from '../settings/settings.seed.js';
import { clampNumber, roundMinor } from '../../shared/utils/money.js';
import { toMinutes } from '../../shared/utils/dates.js';

// ---------------------------------------------------------------------------
// Pure payroll calculator.
// No database imports, no Express, no side effects. Input and output amounts
// are integer minor units (centavos).
// ---------------------------------------------------------------------------

function assertNumber(value, field) {
  if (!Number.isFinite(value)) throw new Error(`${field} must be a number`);
  return value;
}

export function monthlyWorkDays(workDaysPerWeek) {
  assertNumber(workDaysPerWeek, 'workDaysPerWeek');
  return (workDaysPerWeek * 52) / 12;
}

export function resolveRates(employee) {
  const schedule = employee?.schedule || {};
  const workDaysPerWeek = Array.isArray(schedule.workDays) && schedule.workDays.length > 0
    ? schedule.workDays.length
    : 5;
  const hoursPerDay = Number(schedule.hoursPerDay || 8);
  const monthlyDays = monthlyWorkDays(workDaysPerWeek);
  const baseRateMinor = Number(employee?.baseRateMinor);

  if (!Number.isSafeInteger(baseRateMinor) || baseRateMinor <= 0) {
    throw new Error('employee.baseRateMinor must be a positive integer minor unit');
  }

  let monthlyRateMinor;
  if (employee.payType === 'monthly') {
    monthlyRateMinor = baseRateMinor;
  } else if (employee.payType === 'daily') {
    monthlyRateMinor = roundMinor(baseRateMinor * monthlyDays);
  } else if (employee.payType === 'hourly') {
    monthlyRateMinor = roundMinor(baseRateMinor * hoursPerDay * monthlyDays);
  } else {
    throw new Error(`Unsupported payType: ${employee.payType}`);
  }

  const dailyRateMinor = roundMinor(monthlyRateMinor / monthlyDays);
  const hourlyRateMinor = roundMinor(dailyRateMinor / hoursPerDay);

  return {
    workDaysPerWeek,
    monthlyDays,
    hoursPerDay,
    monthlyRateMinor,
    dailyRateMinor,
    hourlyRateMinor,
    perMinute: dailyRateMinor / (hoursPerDay * 60),
  };
}

function overlapMinutes(startA, endA, startB, endB) {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function nightDiffMinutes(start, end) {
  // Night window is 22:00–06:00, including a shift that crosses midnight.
  let total = 0;
  const firstDay = Math.floor(start / 1440) - 1;
  const lastDay = Math.floor(end / 1440) + 1;
  for (let day = firstDay; day <= lastDay; day += 1) {
    total += overlapMinutes(start, end, 1320 + day * 1440, 1800 + day * 1440);
  }
  return total;
}

export function deriveDayMinutes({ attendance, schedule }) {
  if (!attendance || attendance.isAbsent) {
    return {
      minutesWorked: 0,
      lateMinutes: 0,
      undertimeMinutes: 0,
      overtimeMinutes: 0,
      nightDiffMinutes: 0,
      warnings: [],
    };
  }

  if (!attendance.timeIn || !attendance.timeOut) {
    throw new Error('timeIn and timeOut are required for a non-absent attendance record');
  }

  const warnings = [];
  const nightShift = Boolean(schedule?.nightShift);
  const scheduledBreak = Number(schedule?.breakMinutes || 0);
  const actualBreak = Number(attendance.breakMinutes ?? scheduledBreak);

  const scheduledIn = toMinutes(schedule.startTime);
  const scheduledOutRaw = toMinutes(schedule.endTime);
  const scheduledOvernight = nightShift && scheduledOutRaw <= scheduledIn;
  const scheduledOut = scheduledOutRaw + (scheduledOvernight ? 1440 : 0);

  const actualIn = toMinutes(attendance.timeIn);
  const actualOutRaw = toMinutes(attendance.timeOut);
  const actualOvernight = actualOutRaw <= actualIn;
  if (actualOvernight && !nightShift) {
    warnings.push('OVERNIGHT_WITHOUT_NIGHT_SHIFT');
  }
  const actualOut = actualOutRaw + (actualOvernight ? 1440 : 0);

  const minutesWorked = Math.max(0, actualOut - actualIn - actualBreak);
  const lateMinutes = Math.max(0, actualIn - scheduledIn);
  const undertimeMinutes = Math.max(0, scheduledOut - actualOut);
  const rawOvertime = Math.max(0, actualOut - scheduledOut);
  const breakOverrun = Math.max(0, actualBreak - scheduledBreak);
  const overtimeMinutes = Math.max(0, rawOvertime - breakOverrun);
  const nightMinutes = nightDiffMinutes(actualIn, actualOut);

  return {
    minutesWorked,
    lateMinutes,
    undertimeMinutes,
    overtimeMinutes,
    nightDiffMinutes: nightMinutes,
    warnings,
  };
}

export function computeDayPay({
  attendance,
  dailyRateMinor,
  hoursPerDay,
  dayMultiplier = 1,
  overtimeMultiplier = 1.25,
  nightDiffMultiplier = 0.1,
  schedule,
}) {
  if (!attendance || attendance.status !== 'approved' || attendance.isAbsent) {
    return {
      baseMinor: 0,
      premiumMinor: 0,
      overtimeMinor: 0,
      nightDiffMinor: 0,
      lateMinor: 0,
      undertimeMinor: 0,
      dayEarningsMinor: 0,
      dayNetPreviewMinor: 0,
      minutes: {
        minutesWorked: 0,
        lateMinutes: 0,
        undertimeMinutes: 0,
        overtimeMinutes: 0,
        nightDiffMinutes: 0,
      },
      warnings: [],
    };
  }

  const minutes = deriveDayMinutes({ attendance, schedule });
  const perMinute = dailyRateMinor / (Number(hoursPerDay) * 60);
  const multiplier = Number(dayMultiplier || 1);

  const baseMinor = roundMinor(dailyRateMinor);
  const premiumMinor = roundMinor(dailyRateMinor * (multiplier - 1));
  const overtimeMinor = roundMinor(minutes.overtimeMinutes * perMinute * overtimeMultiplier);
  const nightDiffMinor = roundMinor(minutes.nightDiffMinutes * perMinute * nightDiffMultiplier);
  const lateMinor = roundMinor(minutes.lateMinutes * perMinute);
  const undertimeMinor = roundMinor(minutes.undertimeMinutes * perMinute);

  const dayEarningsMinor = baseMinor + premiumMinor + overtimeMinor + nightDiffMinor;
  const dayNetPreviewMinor = Math.max(0, dayEarningsMinor - lateMinor - undertimeMinor);

  return {
    baseMinor,
    premiumMinor,
    overtimeMinor,
    nightDiffMinor,
    lateMinor,
    undertimeMinor,
    dayEarningsMinor,
    dayNetPreviewMinor,
    minutes,
    warnings: minutes.warnings,
  };
}

export function resolveSss(monthlyMinor, table = []) {
  if (monthlyMinor <= 0 || !Array.isArray(table) || table.length === 0) return 0;
  const bracket = table.find(
    (row) =>
      monthlyMinor >= Number(row.minMinor) &&
      (row.maxMinor === null || monthlyMinor <= Number(row.maxMinor))
  );
  return bracket ? Math.max(0, Math.round(bracket.employeeMinor)) : 0;
}

export function resolvePhilHealth(monthlyMinor, config = {}) {
  if (monthlyMinor <= 0) return 0;
  const floor = Number(config.floorMinor || 0);
  const ceiling = Number(config.ceilingMinor || monthlyMinor);
  const base = clampNumber(monthlyMinor, floor, ceiling);
  return roundMinor(base * Number(config.rate || 0) * Number(config.employeeShare ?? 0.5));
}

export function resolveHdmf(monthlyMinor, config = {}) {
  if (monthlyMinor <= 0) return 0;
  const ceiling = Number(config.ceilingMinor || monthlyMinor);
  const base = clampNumber(monthlyMinor, 0, ceiling);
  const raw = roundMinor(base * Number(config.rate || 0));
  return Math.min(raw, Number(config.maxEmployeeMinor || raw));
}

export function resolveTax(monthlyTaxableMinor, table = []) {
  if (monthlyTaxableMinor <= 0 || !Array.isArray(table) || table.length === 0) return 0;
  const bracket = table.find(
    (row) => row.upToMinor === null || monthlyTaxableMinor <= Number(row.upToMinor)
  ) || table[table.length - 1];
  const over = Number(bracket.overMinor || 0);
  const base = Number(bracket.baseMinor || 0);
  const rate = Number(bracket.rate || 0);
  return Math.max(0, roundMinor(base + (monthlyTaxableMinor - over) * rate));
}

export function computeStatutory(monthlyEquivalentMinor, settings, periodsPerMonth = 1) {
  if (monthlyEquivalentMinor <= 0) {
    return {
      sssMinor: 0,
      philHealthMinor: 0,
      hdmfMinor: 0,
      taxMinor: 0,
      taxableMonthlyMinor: 0,
      monthly: { sssMinor: 0, philHealthMinor: 0, hdmfMinor: 0, taxMinor: 0 },
    };
  }

  const sssMonthly = resolveSss(monthlyEquivalentMinor, settings.sssTable);
  const philHealthMonthly = resolvePhilHealth(monthlyEquivalentMinor, settings.philHealth);
  const hdmfMonthly = resolveHdmf(monthlyEquivalentMinor, settings.hdmf);
  const taxableMonthly = Math.max(
    0,
    monthlyEquivalentMinor - sssMonthly - philHealthMonthly - hdmfMonthly
  );
  const taxMonthly = resolveTax(taxableMonthly, settings.taxTable);

  const share = (value) => roundMinor(value / periodsPerMonth);

  return {
    sssMinor: share(sssMonthly),
    philHealthMinor: share(philHealthMonthly),
    hdmfMinor: share(hdmfMonthly),
    taxMinor: share(taxMonthly),
    taxableMonthlyMinor: taxableMonthly,
    monthly: {
      sssMinor: sssMonthly,
      philHealthMinor: philHealthMonthly,
      hdmfMinor: hdmfMonthly,
      taxMinor: taxMonthly,
    },
  };
}

/**
 * Calculate one employee's payslip.
 *
 * @param {object} input
 * @param {object} input.employee   employee document/plain object
 * @param {object} input.period     { startDate, endDate, label }
 * @param {Array}  input.attendance approved attendance rows
 * @param {object} input.settings   effective settings (see settings.seed.js)
 * @param {Array}  input.adjustments pending/applied adjustments for the period
 * @returns {object} payslip-shaped result
 */
export function calculatePayroll({
  employee,
  period,
  attendance = [],
  settings = {},
  adjustments = [],
}) {
  const merged = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const periodsPerMonth = Number(merged.payFrequency?.periodsPerMonth || 1);
  const overtimeMultiplier = Number(merged.overtimeMultiplier ?? 1.25);
  const nightDiffMultiplier = Number(merged.nightDiffMultiplier ?? 0.1);
  const rates = resolveRates(employee);

  const approved = (attendance || []).filter((row) => {
    if (row.status !== 'approved') return false;
    if (!row.employeeId || !employee?._id) return true;
    return String(row.employeeId) === String(employee._id);
  });

  let baseMinor = 0;
  let premiumMinor = 0;
  let overtimeMinor = 0;
  let nightDiffMinor = 0;
  let lateMinor = 0;
  let undertimeMinor = 0;
  let daysWorked = 0;
  let daysAbsent = 0;
  let overtimeMinutes = 0;
  let nightDiffMinutesTotal = 0;
  const warnings = [];

  for (const row of approved) {
    if (row.isAbsent) {
      daysAbsent += 1;
      continue;
    }

    const day = computeDayPay({
      attendance: row,
      dailyRateMinor: rates.dailyRateMinor,
      hoursPerDay: rates.hoursPerDay,
      dayMultiplier: row.dayMultiplier ?? merged.holidayMultipliers?.[row.dayType] ?? 1,
      overtimeMultiplier,
      nightDiffMultiplier,
      schedule: employee.schedule,
    });

    baseMinor += day.baseMinor;
    premiumMinor += day.premiumMinor;
    overtimeMinor += day.overtimeMinor;
    nightDiffMinor += day.nightDiffMinor;
    lateMinor += day.lateMinor;
    undertimeMinor += day.undertimeMinor;
    daysWorked += 1;
    overtimeMinutes += day.minutes.overtimeMinutes;
    nightDiffMinutesTotal += day.minutes.nightDiffMinutes;
    warnings.push(...day.warnings);
  }

  let allowanceMinor = 0;
  let bonusMinor = 0;
  let loanMinor = 0;
  let otherDeductionMinor = 0;

  for (const adjustment of adjustments || []) {
    if (adjustment.status === 'cancelled') continue;
    const amount = Math.max(0, Math.round(Number(adjustment.amountMinor || 0)));
    if (adjustment.type === 'allowance') allowanceMinor += amount;
    else if (adjustment.type === 'bonus') bonusMinor += amount;
    else if (adjustment.type === 'loan') loanMinor += amount;
    else if (adjustment.type === 'deduction') otherDeductionMinor += amount;
  }

  const earnings = [];
  const pushEarning = (code, label, amountMinor, extra = {}) => {
    if (amountMinor > 0) earnings.push({ code, label, amountMinor, ...extra });
  };

  pushEarning('BASE_PAY', 'Basic pay', baseMinor);
  pushEarning('HOLIDAY_PREMIUM', 'Holiday/rest-day premium', premiumMinor);
  pushEarning('OVERTIME', 'Overtime', overtimeMinor, { minutes: overtimeMinutes });
  pushEarning('NIGHT_DIFF', 'Night differential', nightDiffMinor, { minutes: nightDiffMinutesTotal });
  pushEarning('ALLOWANCE', 'Allowance', allowanceMinor);
  pushEarning('BONUS', 'Bonus', bonusMinor);

  const grossMinor = earnings.reduce((sum, line) => sum + line.amountMinor, 0);
  const attendanceDeductionsMinor = lateMinor + undertimeMinor;
  const taxableGrossMinor = Math.max(0, grossMinor - attendanceDeductionsMinor);
  const monthlyEquivalentMinor = roundMinor(taxableGrossMinor * periodsPerMonth);
  const statutory = computeStatutory(monthlyEquivalentMinor, merged, periodsPerMonth);

  const deductions = [];
  const pushDeduction = (code, label, amountMinor) => {
    if (amountMinor > 0) deductions.push({ code, label, amountMinor });
  };

  pushDeduction('LATE', 'Late', lateMinor);
  pushDeduction('UNDERTIME', 'Undertime', undertimeMinor);
  pushDeduction('SSS', 'SSS', statutory.sssMinor);
  pushDeduction('PHILHEALTH', 'PhilHealth', statutory.philHealthMinor);
  pushDeduction('HDMF', 'Pag-IBIG/HDMF', statutory.hdmfMinor);
  pushDeduction('WITHHOLDING_TAX', 'Withholding tax', statutory.taxMinor);
  pushDeduction('LOAN', 'Loan/advance', loanMinor);
  pushDeduction('OTHER_DEDUCTION', 'Other deduction', otherDeductionMinor);

  const deductionsMinor = deductions.reduce((sum, line) => sum + line.amountMinor, 0);
  const netMinor = Math.max(0, grossMinor - deductionsMinor);

  if (approved.length === 0) warnings.push('NO_APPROVED_ATTENDANCE');
  if (grossMinor - deductionsMinor < 0) warnings.push('NET_CLAMPED_TO_ZERO');
  if (statutory.taxableMonthlyMinor < 0) warnings.push('NEGATIVE_TAXABLE_INCOME');
  if (monthlyEquivalentMinor === 0) warnings.push('NO_TAXABLE_INCOME');

  return {
    employeeId: employee?._id || employee?.id || null,
    periodId: period?._id || period?.id || null,
    periodLabel: period?.label || null,
    earnings,
    deductions,
    grossMinor,
    deductionsMinor,
    netMinor,
    attendanceDeductionsMinor,
    taxableGrossMinor,
    monthlyEquivalentMinor,
    statutory,
    daysWorked,
    daysAbsent,
    overtimeMinutes,
    nightDiffMinutes: nightDiffMinutesTotal,
    snapshot: {
      payType: employee.payType,
      baseRateMinor: employee.baseRateMinor,
      dailyRateMinor: rates.dailyRateMinor,
      hourlyRateMinor: rates.hourlyRateMinor,
      workDays: employee.schedule?.workDays || [],
      hoursPerDay: rates.hoursPerDay,
      periodsPerMonth,
      settingsVersions: merged.versions || {},
      employeeNo: employee.employeeNo,
      employeeName: [employee.firstName, employee.lastName].filter(Boolean).join(' '),
    },
    warnings: [...new Set(warnings)],
  };
}
