import { clampNumber, roundMinor } from '../../shared/utils/money.js';

// Pure payroll math. No Mongoose, Express, or service imports are allowed here.

function requiredSetting(settings, key) {
  const value = settings?.[key];
  if (value === undefined || value === null) {
    throw new Error(`Missing payroll setting: ${key}`);
  }
  return value;
}

export function monthlyWorkDays(workDaysPerWeek) {
  if (!Number.isFinite(workDaysPerWeek) || workDaysPerWeek <= 0) {
    throw new Error('workDaysPerWeek must be a positive number');
  }
  return (workDaysPerWeek * 52) / 12;
}

export function resolveRates(employee) {
  const schedule = employee?.schedule ?? {};
  const workDaysPerWeek = Array.isArray(schedule.workDays)
    ? schedule.workDays.length
    : 0;
  const hoursPerDay = Number(schedule.hoursPerDay);

  if (workDaysPerWeek < 1 || workDaysPerWeek > 7) {
    throw new Error('employee.schedule.workDays must contain 1-7 days');
  }
  if (!Number.isFinite(hoursPerDay) || hoursPerDay <= 0 || hoursPerDay > 24) {
    throw new Error('employee.schedule.hoursPerDay must be between 1 and 24');
  }

  const baseRateMinor = Number(employee?.baseRateMinor);
  if (!Number.isSafeInteger(baseRateMinor) || baseRateMinor <= 0) {
    throw new Error('employee.baseRateMinor must be a positive integer minor unit');
  }

  const monthlyDays = monthlyWorkDays(workDaysPerWeek);
  let monthlyRateMinor;

  if (employee.payType === 'monthly') {
    monthlyRateMinor = baseRateMinor;
  } else if (employee.payType === 'daily') {
    monthlyRateMinor = roundMinor(baseRateMinor * monthlyDays);
  } else if (employee.payType === 'hourly') {
    monthlyRateMinor = roundMinor(baseRateMinor * hoursPerDay * monthlyDays);
  } else {
    throw new Error(`Unsupported payType: ${employee?.payType}`);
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

export function computeDayPay({
  attendance,
  dailyRateMinor,
  hoursPerDay,
  dayMultiplier = 1,
  overtimeMultiplier = 1.25,
  nightDiffMultiplier = 0.1,
}) {
  if (!attendance || attendance.status !== 'approved' || attendance.isAbsent) {
    return {
      basePayMinor: 0,
      premiumMinor: 0,
      overtimeMinor: 0,
      nightDiffMinor: 0,
      lateMinor: 0,
      undertimeMinor: 0,
      earningsMinor: 0,
    };
  }

  const multiplier = Number(dayMultiplier);
  if (!Number.isFinite(multiplier) || multiplier < 1) {
    throw new Error('attendance.dayMultiplier must be at least 1');
  }

  const perMinute = dailyRateMinor / (Number(hoursPerDay) * 60);
  const baseWithMultiplier = roundMinor(dailyRateMinor * multiplier);
  const premiumMinor = roundMinor(dailyRateMinor * (multiplier - 1));
  const basePayMinor = baseWithMultiplier - premiumMinor;

  const overtimeMinor = roundMinor(
    Number(attendance.overtimeMinutes ?? 0) * perMinute * overtimeMultiplier
  );
  const nightDiffMinor = roundMinor(
    Number(attendance.nightDiffMinutes ?? 0) * perMinute * nightDiffMultiplier
  );

  let lateMinor = roundMinor(Number(attendance.lateMinutes ?? 0) * perMinute);
  let undertimeMinor = roundMinor(
    Number(attendance.undertimeMinutes ?? 0) * perMinute
  );

  const penaltyCap = basePayMinor + overtimeMinor + nightDiffMinor;
  lateMinor = Math.min(lateMinor, penaltyCap);
  undertimeMinor = Math.min(undertimeMinor, Math.max(0, penaltyCap - lateMinor));

  return {
    basePayMinor,
    premiumMinor,
    overtimeMinor,
    nightDiffMinor,
    lateMinor,
    undertimeMinor,
    earningsMinor:
      basePayMinor + premiumMinor + overtimeMinor + nightDiffMinor,
  };
}

export function resolveSss(monthlyMinor, sss) {
  const brackets = sss?.brackets ?? [];
  if (monthlyMinor <= 0 || brackets.length === 0) return 0;

  const bracket = brackets.find(
    (row) =>
      monthlyMinor >= Number(row.minMinor) &&
      (row.maxMinor === null || monthlyMinor <= Number(row.maxMinor))
  );
  return bracket ? Math.max(0, roundMinor(Number(bracket.employeeMinor))) : 0;
}

export function resolvePhilHealth(monthlyMinor, philhealth = {}) {
  if (monthlyMinor <= 0) return 0;
  const base = clampNumber(
    monthlyMinor,
    Number(philhealth.floorMinor ?? 0),
    Number(philhealth.ceilingMinor ?? monthlyMinor)
  );
  return roundMinor(
    base * Number(philhealth.rate ?? 0) * Number(philhealth.employeeShare ?? 0.5)
  );
}

export function resolveHdmf(monthlyMinor, hdmf = {}) {
  if (monthlyMinor <= 0) return 0;
  const base = clampNumber(
    monthlyMinor,
    0,
    Number(hdmf.baseCapMinor ?? monthlyMinor)
  );
  const amount = roundMinor(base * Number(hdmf.rate ?? 0));
  return Math.min(amount, Number(hdmf.amountCapMinor ?? amount));
}

export function resolveTax(monthlyTaxableMinor, withholdingTax = {}) {
  const brackets = withholdingTax.brackets ?? [];
  if (monthlyTaxableMinor <= 0 || brackets.length === 0) return 0;

  const bracket =
    brackets.find(
      (row) =>
        monthlyTaxableMinor >= Number(row.minMinor) &&
        (row.maxMinor === null || monthlyTaxableMinor <= Number(row.maxMinor))
    ) ?? null;

  if (!bracket) return 0;

  const base = Number(bracket.baseMinor ?? 0);
  const rate = Number(bracket.rate ?? 0);
  const over = Math.max(0, monthlyTaxableMinor - Number(bracket.minMinor ?? 0));
  return Math.max(0, roundMinor(base + over * rate));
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

  const sssMonthly = resolveSss(monthlyEquivalentMinor, settings.sss);
  const philHealthMonthly = resolvePhilHealth(
    monthlyEquivalentMinor,
    settings.philhealth
  );
  const hdmfMonthly = resolveHdmf(monthlyEquivalentMinor, settings.hdmf);
  const taxableMonthlyMinor = Math.max(
    0,
    monthlyEquivalentMinor - sssMonthly - philHealthMonthly - hdmfMonthly
  );
  const taxMonthly = resolveTax(taxableMonthlyMinor, settings.withholdingTax);

  const share = (value) => roundMinor(value / periodsPerMonth);

  return {
    sssMinor: share(sssMonthly),
    philHealthMinor: share(philHealthMonthly),
    hdmfMinor: share(hdmfMonthly),
    taxMinor: share(taxMonthly),
    taxableMonthlyMinor,
    monthly: {
      sssMinor: sssMonthly,
      philHealthMinor: philHealthMonthly,
      hdmfMinor: hdmfMonthly,
      taxMinor: taxMonthly,
    },
  };
}

export function calculatePayroll({
  employee,
  period,
  attendance = [],
  settings,
  adjustments = [],
}) {
  const rates = resolveRates(employee);
  const payFrequency = requiredSetting(settings, 'payFrequency');
  const periodsPerMonth = Number(payFrequency.periodsPerMonth);
  if (!Number.isFinite(periodsPerMonth) || periodsPerMonth <= 0) {
    throw new Error('payFrequency.periodsPerMonth must be positive');
  }

  const overtimeMultiplier = Number(requiredSetting(settings, 'overtimeMultiplier'));
  const nightDiffMultiplier = Number(
    requiredSetting(settings, 'nightDiffMultiplier')
  );
  const dayMultipliers = requiredSetting(settings, 'dayMultipliers');

  const approved = (attendance ?? []).filter((row) => {
    if (row.status !== 'approved') return false;
    if (row.employeeId && employee?._id) {
      return String(row.employeeId) === String(employee._id);
    }
    return true;
  });

  let basePayMinor = 0;
  let premiumMinor = 0;
  let overtimeMinor = 0;
  let nightDiffMinor = 0;
  let lateMinor = 0;
  let undertimeMinor = 0;
  let daysWorked = 0;
  let daysAbsent = 0;
  let overtimeMinutes = 0;
  let nightDiffMinutes = 0;

  for (const row of approved) {
    if (row.isAbsent) {
      daysAbsent += 1;
      continue;
    }

    const day = computeDayPay({
      attendance: row,
      dailyRateMinor: rates.dailyRateMinor,
      hoursPerDay: rates.hoursPerDay,
      dayMultiplier:
        row.dayMultiplier ?? dayMultipliers[row.dayType] ?? 1,
      overtimeMultiplier,
      nightDiffMultiplier,
    });

    basePayMinor += day.basePayMinor;
    premiumMinor += day.premiumMinor;
    overtimeMinor += day.overtimeMinor;
    nightDiffMinor += day.nightDiffMinor;
    lateMinor += day.lateMinor;
    undertimeMinor += day.undertimeMinor;
    daysWorked += 1;
    overtimeMinutes += Number(row.overtimeMinutes ?? 0);
    nightDiffMinutes += Number(row.nightDiffMinutes ?? 0);
  }

  let allowanceMinor = 0;
  let bonusMinor = 0;
  let loanMinor = 0;
  let otherDeductionMinor = 0;

  for (const adjustment of adjustments ?? []) {
    if (adjustment.status === 'cancelled') continue;
    const amount = Math.max(0, roundMinor(Number(adjustment.amountMinor ?? 0)));
    if (amount === 0) continue;
    if (adjustment.type === 'allowance') allowanceMinor += amount;
    else if (adjustment.type === 'bonus') bonusMinor += amount;
    else if (adjustment.type === 'loan') loanMinor += amount;
    else if (adjustment.type === 'deduction') otherDeductionMinor += amount;
  }

  const earnings = [];
  const pushEarning = (code, label, amountMinor, extra = {}) => {
    if (amountMinor > 0) {
      earnings.push({ code, label, amountMinor, ...extra });
    }
  };

  pushEarning('BASE_PAY', 'Basic pay', basePayMinor);
  pushEarning('HOLIDAY_PREMIUM', 'Holiday/rest-day premium', premiumMinor);
  pushEarning('OVERTIME', 'Overtime', overtimeMinor, { minutes: overtimeMinutes });
  pushEarning('NIGHT_DIFF', 'Night differential', nightDiffMinor, {
    minutes: nightDiffMinutes,
  });
  pushEarning('ALLOWANCE', 'Allowance', allowanceMinor);
  pushEarning('BONUS', 'Bonus', bonusMinor);

  const grossMinor = earnings.reduce((sum, line) => sum + line.amountMinor, 0);
  const attendanceDeductionsMinor = lateMinor + undertimeMinor;
  const taxableGrossMinor = Math.max(0, grossMinor - attendanceDeductionsMinor);
  const monthlyEquivalentMinor = roundMinor(taxableGrossMinor * periodsPerMonth);
  const statutory = computeStatutory(
    monthlyEquivalentMinor,
    settings,
    periodsPerMonth
  );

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

  const deductionsMinor = deductions.reduce(
    (sum, line) => sum + line.amountMinor,
    0
  );
  const rawNetMinor = grossMinor - deductionsMinor;
  const netMinor = Math.max(0, rawNetMinor);

  const warnings = [];
  if (approved.length === 0) {
    warnings.push({
      code: 'NO_ATTENDANCE',
      message: 'No approved attendance in this period',
    });
  }
  if (grossMinor === 0) {
    warnings.push({ code: 'ZERO_PAY', message: 'Gross pay is zero' });
  }
  if (rawNetMinor < 0) {
    warnings.push({
      code: 'NET_CLAMPED',
      message: 'Net pay was clamped to zero',
      shortfallMinor: Math.abs(rawNetMinor),
    });
  }

  return {
    employeeId: employee?._id ?? employee?.id ?? null,
    periodId: period?._id ?? period?.id ?? null,
    periodLabel: period?.label ?? null,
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
    nightDiffMinutes,
    snapshot: {
      payType: employee.payType,
      baseRateMinor: employee.baseRateMinor,
      dailyRateMinor: rates.dailyRateMinor,
      hourlyRateMinor: rates.hourlyRateMinor,
      workDays: [...(employee.schedule?.workDays ?? [])],
      hoursPerDay: rates.hoursPerDay,
      periodsPerMonth,
      settingsVersions: settings.versions ?? {},
      employeeNo: employee.employeeNo,
      employeeName: [employee.firstName, employee.lastName]
        .filter(Boolean)
        .join(' '),
    },
    warnings,
  };
}
