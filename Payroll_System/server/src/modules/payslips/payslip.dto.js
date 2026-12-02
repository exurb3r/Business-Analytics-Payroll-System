import { periodDateKey } from '../payroll/payPeriod.model.js';

function earningLine(line) {
  const result = {
    code: line.code,
    label: line.label,
    amountMinor: line.amountMinor,
  };
  if (line.minutes !== null && line.minutes !== undefined) {
    result.minutes = line.minutes;
  }
  if (line.rateMinor !== null && line.rateMinor !== undefined) {
    result.rateMinor = line.rateMinor;
  }
  return result;
}

function deductionLine(line) {
  return {
    code: line.code,
    label: line.label,
    amountMinor: line.amountMinor,
  };
}

function warningLine(warning) {
  const result = { code: warning.code, message: warning.message };
  if (warning.shortfallMinor !== null && warning.shortfallMinor !== undefined) {
    result.shortfallMinor = warning.shortfallMinor;
  }
  return result;
}

export function payslipDto(slip) {
  const period = slip.periodId;
  const run = slip.runId;
  const snapshot = slip.snapshot ?? {};

  return {
    id: String(slip._id),
    employee: {
      id: String(slip.employeeId),
      employeeNo: snapshot.employeeNo ?? '',
      name: snapshot.employeeName ?? '',
    },
    period: {
      label: period?.label ?? '',
      startDate: period ? periodDateKey(period.startDate) : null,
      endDate: period ? periodDateKey(period.endDate) : null,
    },
    runStatus: run?.status ?? null,
    earnings: (slip.earnings ?? []).map(earningLine),
    deductions: (slip.deductions ?? []).map(deductionLine),
    grossMinor: slip.grossMinor,
    deductionsMinor: slip.deductionsMinor ?? 0,
    netMinor: slip.netMinor,
    warnings: (slip.warnings ?? []).map(warningLine),
    createdAt: slip.createdAt ?? null,
  };
}
