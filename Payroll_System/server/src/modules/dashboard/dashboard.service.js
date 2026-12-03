import mongoose from 'mongoose';
import { Attendance } from '../attendance/attendance.model.js';
import { Employee } from '../employees/employee.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { PayPeriod, periodDateKey } from '../payroll/payPeriod.model.js';
import { PayrollRun } from '../payroll/payrollRun.model.js';
import { Payslip } from '../payroll/payslip.model.js';
import { notFound } from '../../shared/errors/AppError.js';
import { todayKey, utcMidnight } from '../../shared/utils/dates.js';
import { adminDashboardDto, dashboardDto } from './dashboard.dto.js';

function monthWindow() {
  const today = todayKey();
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

async function attendanceSummary(employeeId) {
  const { from, to } = monthWindow();
  const [summary] = await Attendance.aggregate([
    {
      $match: {
        employeeId: new mongoose.Types.ObjectId(String(employeeId)),
        dateKey: { $gte: from, $lte: to },
      },
    },
    {
      $group: {
        _id: null,
        presentDays: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $ne: ['$isAbsent', true] },
                ],
              },
              1,
              0,
            ],
          },
        },
        lateDays: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $gt: ['$lateMinutes', 0] },
                ],
              },
              1,
              0,
            ],
          },
        },
        overtimeMinutes: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'approved'] },
              '$overtimeMinutes',
              0,
            ],
          },
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
        },
      },
    },
  ]);

  return summary ?? {
    presentDays: 0,
    lateDays: 0,
    overtimeMinutes: 0,
    pendingCount: 0,
  };
}

async function latestPayslip(employeeId) {
  return Payslip.findOne({ employeeId })
    .populate('periodId', 'label startDate endDate')
    .populate('runId', 'status')
    .sort({ periodStartDate: -1, createdAt: -1 })
    .lean();
}

async function nextOpenPayDate(dateKey = todayKey()) {
  const next = await PayPeriod.findOne({
    status: 'open',
    payDate: { $gte: utcMidnight(dateKey) },
  })
    .sort({ payDate: 1 })
    .lean();
  return next ? periodDateKey(next.payDate) : null;
}

async function monthToDateAttendance(dateKey) {
  const [summary] = await Attendance.aggregate([
    {
      $match: {
        status: 'approved',
        dateKey: { $gte: `${dateKey.slice(0, 7)}-01`, $lte: dateKey },
      },
    },
    {
      $group: {
        _id: null,
        approvedDays: {
          $sum: { $cond: [{ $ne: ['$isAbsent', true] }, 1, 0] },
        },
        overtimeMinutes: { $sum: '$overtimeMinutes' },
      },
    },
  ]);

  return summary ?? { approvedDays: 0, overtimeMinutes: 0 };
}

async function currentPayrollRun() {
  return PayrollRun.findOne()
    .populate('periodId', 'label')
    .sort({ createdAt: -1 })
    .lean();
}

async function recentAuditRows() {
  return AuditLog.find()
    .populate('actorId', 'email')
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();
}

export async function getAdminDashboard({ date = todayKey() } = {}) {
  const [
    headcount,
    activeEmployees,
    pendingAttendance,
    currentRun,
    upcomingPayDate,
    monthToDate,
    recentAudit,
  ] = await Promise.all([
    Employee.countDocuments({}),
    Employee.countDocuments({ status: 'active' }),
    Attendance.countDocuments({ status: 'pending' }),
    currentPayrollRun(),
    nextOpenPayDate(date),
    monthToDateAttendance(date),
    recentAuditRows(),
  ]);

  return adminDashboardDto({
    headcount,
    activeEmployees,
    pendingAttendance,
    currentRun,
    upcomingPayDate,
    monthToDate,
    recentAudit,
  });
}

export async function getEmployeeDashboard(actor) {
  if (!actor.employeeId) {
    throw notFound('NOT_FOUND', 'No employee profile is linked to this account');
  }

  const [latest, attendanceThisMonth, nextPayDate] = await Promise.all([
    latestPayslip(actor.employeeId),
    attendanceSummary(actor.employeeId),
    nextOpenPayDate(),
  ]);

  return dashboardDto({ latestPayslip: latest, attendanceThisMonth, nextPayDate });
}
