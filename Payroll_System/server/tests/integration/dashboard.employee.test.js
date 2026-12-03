import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  employeeSession,
  makeEmployee,
  attendanceRow,
  bearerFor,
  createdPeriod,
  calculatedRun,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

describe('employee dashboard', () => {
  it('returns the actor summary, latest payslip, and next pay date', async () => {
    const admin = await adminSession();
    const period = await createdPeriod(admin);
    const me = await makeEmployee({
      email: 'dashboard-me@example.com',
      employeeNo: 'EMP-1001',
    });

    await attendanceRow({
      employee: me.employee,
      dateKey: '2026-12-01',
      lateMinutes: 10,
      overtimeMinutes: 30,
      approvedBy: admin.user._id,
    });
    await attendanceRow({
      employee: me.employee,
      dateKey: '2026-12-02',
      approvedBy: admin.user._id,
    });
    await attendanceRow({
      employee: me.employee,
      dateKey: '2026-12-03',
      status: 'pending',
    });

    await calculatedRun(admin, period.id);

    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', bearerFor(me.user));

    expect(response.status).toBe(200);
    expect(response.body.data.attendanceThisMonth).toEqual({
      presentDays: 2,
      lateDays: 1,
      overtimeMinutes: 30,
      pendingCount: 1,
    });
    expect(response.body.data.nextPayDate).toBe('2027-01-05');
    expect(response.body.data.latestPayslip).toMatchObject({
      period: { label: '2026-12' },
      runStatus: 'calculated',
    });
    expect(response.body.data.latestPayslip.id).toMatch(/^[0-9a-f]{24}$/);
    expect(typeof response.body.data.latestPayslip.netMinor).toBe('number');

    const outsider = await makeEmployee({
      email: 'dashboard-outsider@example.com',
      employeeNo: 'EMP-1002',
    });
    const outsiderResponse = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', bearerFor(outsider.user));

    expect(outsiderResponse.status).toBe(200);
    expect(outsiderResponse.body.data.latestPayslip).toBeNull();
    expect(outsiderResponse.body.data.attendanceThisMonth).toEqual({
      presentDays: 0,
      lateDays: 0,
      overtimeMinutes: 0,
      pendingCount: 0,
    });
  });

  it('requires a linked employee profile', async () => {
    const unlinked = await employeeSession('dashboard-unlinked@example.com');
    const response = await request(app)
      .get('/api/dashboard/me')
      .set('Authorization', unlinked.header);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
