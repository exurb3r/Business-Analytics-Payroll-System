import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  makeEmployee,
  attendanceRow,
  bearerFor,
  createdPeriod,
  calculatedRun,
  AuditLog,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

describe('admin dashboard', () => {
  it('returns server-computed counts, the current run, and safe recent audit rows', async () => {
    const admin = await adminSession();
    const active = await makeEmployee({
      email: 'admin-dash-active@example.com',
      employeeNo: 'EMP-2001',
    });
    await makeEmployee({
      email: 'admin-dash-inactive@example.com',
      employeeNo: 'EMP-2002',
      status: 'inactive',
    });

    await attendanceRow({
      employee: active.employee,
      dateKey: '2026-12-01',
      overtimeMinutes: 30,
      approvedBy: admin.user._id,
    });
    await attendanceRow({
      employee: active.employee,
      dateKey: '2026-12-02',
      status: 'pending',
    });

    const period = await createdPeriod(admin);
    const run = await calculatedRun(admin, period.id);

    for (let index = 1; index <= 6; index += 1) {
      await AuditLog.create({
        actorId: admin.user._id,
        action: `test.event.${index}`,
        entity: 'test',
        entityId: null,
      });
    }

    const response = await request(app)
      .get('/api/dashboard/admin?date=2026-12-03')
      .set('Authorization', admin.header);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      headcount: 2,
      activeEmployees: 1,
      pendingAttendance: 1,
      upcomingPayDate: '2027-01-05',
      monthToDate: { approvedDays: 1, overtimeMinutes: 30 },
      currentRun: {
        id: run.id,
        status: 'calculated',
        periodLabel: '2026-12',
        netMinor: run.totals.netMinor,
      },
    });

    expect(response.body.data.recentAudit).toHaveLength(5);
    for (const row of response.body.data.recentAudit) {
      expect(Object.keys(row).sort()).toEqual([
        'action',
        'actorEmail',
        'createdAt',
        'entity',
        'entityId',
        'id',
      ]);
      expect(row.actorEmail).toBe('admin@example.com');
      expect(row).not.toHaveProperty('before');
      expect(row).not.toHaveProperty('after');
    }
  }, 30_000);

  it('returns zeros and nulls for an empty database', async () => {
    const admin = await adminSession();
    const response = await request(app)
      .get('/api/dashboard/admin?date=2026-12-03')
      .set('Authorization', admin.header);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      headcount: 0,
      activeEmployees: 0,
      pendingAttendance: 0,
      currentRun: null,
      upcomingPayDate: null,
      monthToDate: { approvedDays: 0, overtimeMinutes: 0 },
      recentAudit: [],
    });
  });

  it('rejects employees and invalid dates', async () => {
    const employee = await makeEmployee({
      email: 'admin-dash-employee@example.com',
      employeeNo: 'EMP-2003',
    });

    const forbidden = await request(app)
      .get('/api/dashboard/admin')
      .set('Authorization', bearerFor(employee.user));
    expect(forbidden.status).toBe(403);

    const admin = await adminSession('admin-dash-other@example.com');
    const invalid = await request(app)
      .get('/api/dashboard/admin?date=not-a-date')
      .set('Authorization', admin.header);
    expect(invalid.status).toBe(422);
  });
});
