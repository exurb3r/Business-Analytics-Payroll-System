import { periodDateKey } from '../payroll/payPeriod.model.js';

export function latestPayslipDto(slip) {
  if (!slip) return null;
  return {
    id: String(slip._id),
    period: {
      label: slip.periodId?.label ?? '',
      startDate: slip.periodId ? periodDateKey(slip.periodId.startDate) : null,
      endDate: slip.periodId ? periodDateKey(slip.periodId.endDate) : null,
    },
    netMinor: slip.netMinor,
    runStatus: slip.runId?.status ?? null,
  };
}

export function dashboardDto({
  latestPayslip,
  attendanceThisMonth,
  nextPayDate,
}) {
  return {
    latestPayslip: latestPayslipDto(latestPayslip),
    attendanceThisMonth: {
      presentDays: attendanceThisMonth?.presentDays ?? 0,
      lateDays: attendanceThisMonth?.lateDays ?? 0,
      overtimeMinutes: attendanceThisMonth?.overtimeMinutes ?? 0,
      pendingCount: attendanceThisMonth?.pendingCount ?? 0,
    },
    nextPayDate: nextPayDate ?? null,
  };
}
