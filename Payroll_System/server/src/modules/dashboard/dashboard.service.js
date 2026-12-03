import mongoose from 'mongoose';
import { Attendance } from '../attendance/attendance.model.js';
import { PayPeriod, periodDateKey } from '../payroll/payPeriod.model.js';
import { Payslip } from '../payroll/payslip.model.js';
import { notFound } from '../../shared/errors/AppError.js';
import { todayKey, utcMidnight } from '../../shared/utils/dates.js';
import { dashboardDto } from './dashboard.dto.js';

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

async function nextOpenPayDate() {
  const next = await PayPeriod.findOne({
    status: 'open',
    payDate: { $gte: utcMidnight(todayKey()) },
  })
    .sort({ payDate: 1 })
    .lean();
  return next ? periodDateKey(next.payDate) : null;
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
