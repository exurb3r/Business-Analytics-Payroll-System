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

export function adminDashboardDto({
  headcount,
  activeEmployees,
  pendingAttendance,
  currentRun,
  upcomingPayDate,
  monthToDate,
  recentAudit,
}) {
  return {
    headcount: headcount ?? 0,
    activeEmployees: activeEmployees ?? 0,
    pendingAttendance: pendingAttendance ?? 0,
    currentRun: currentRun
      ? {
          id: String(currentRun._id),
          status: currentRun.status,
          periodLabel: currentRun.periodId?.label ?? '',
          netMinor: currentRun.totals?.netMinor ?? 0,
        }
      : null,
    upcomingPayDate: upcomingPayDate ?? null,
    monthToDate: {
      approvedDays: monthToDate?.approvedDays ?? 0,
      overtimeMinutes: monthToDate?.overtimeMinutes ?? 0,
    },
    recentAudit: (recentAudit ?? []).map((row) => ({
      id: String(row._id),
      action: row.action,
      entity: row.entity,
      entityId: row.entityId ? String(row.entityId) : null,
      actorEmail: row.actorId?.email ?? null,
      createdAt: row.createdAt ?? null,
    })),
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
