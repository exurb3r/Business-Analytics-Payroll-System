import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  bearerFor,
  Payslip,
  User,
  AuditLog,
} from './payrollTestUtils.js';
import { todayKey } from '../../src/shared/utils/dates.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

const PASSWORD = 'E2eTemporaryPass1!';
const EMPLOYEE_NO = 'EMP-E2E-001';
const EMPLOYEE_EMAIL = 'e2e.employee@example.com';

const NEW_EMPLOYEE = {
  email: EMPLOYEE_EMAIL,
  password: PASSWORD,
  employeeNo: EMPLOYEE_NO,
  firstName: 'Maria',
  middleName: 'Santos',
  lastName: 'Reyes',
  department: 'Operations',
  position: 'Analyst',
  employmentType: 'full-time',
  dateHired: '2026-01-05',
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
};

const PERIOD = {
  label: '2026-12',
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  payDate: '2027-01-05',
};

// Seeded sample tables for one 480-minute regular day at PHP 26,000 monthly:
// gross 120000, SSS 25000, PhilHealth 25000, HDMF 2400, tax 0.
const EXPECTED_TOTALS = {
  grossMinor: 120_000,
  deductionsMinor: 52_400,
  netMinor: 67_600,
  employeeCount: 1,
};

describe('payslip lifecycle end to end', () => {
  it('walks one employee from a new account to a paid, frozen payslip', async () => {
    expect('2026-12-01' <= todayKey()).toBe(true);
    const admin = await adminSession();

    // 1. Admin creates the employee and its login in one call.
    const created = await request(app)
      .post('/api/employees')
      .set('Authorization', admin.header)
      .send(NEW_EMPLOYEE);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      email: EMPLOYEE_EMAIL,
      employeeNo: EMPLOYEE_NO,
      firstName: 'Maria',
      lastName: 'Reyes',
      status: 'active',
      payType: 'monthly',
      baseRateMinor: 2_600_000,
    });
    expect(JSON.stringify(created.body)).not.toContain('passwordHash');
    const employeeId = created.body.data.id;

    const persistedEmployee = await request(app)
      .get(`/api/employees/${employeeId}`)
      .set('Authorization', admin.header);
    expect(persistedEmployee.status).toBe(200);
    expect(persistedEmployee.body.data).toMatchObject({
      id: employeeId,
      employeeNo: EMPLOYEE_NO,
      status: 'active',
    });

    const user = await User.findOne({ email: EMPLOYEE_EMAIL }).lean();
    expect(user).not.toBeNull();
    expect(user.role).toBe('user');
    expect(user.mustChangePassword).toBe(true);
    expect(user.passwordHash).toBeUndefined();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: EMPLOYEE_EMAIL, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.user).toMatchObject({
      email: EMPLOYEE_EMAIL,
      role: 'user',
      mustChangePassword: true,
    });
    expect(login.headers['set-cookie'].join(';')).toContain('HttpOnly');
    expect(JSON.stringify(login.body)).not.toContain('passwordHash');

    const employeeHeader = bearerFor(user);

    // 2. The employee submits attendance; the admin approves it.
    const submitted = await request(app)
      .post('/api/attendance/me')
      .set('Authorization', employeeHeader)
      .send({
        date: '2026-12-01',
        timeIn: '08:00',
        timeOut: '17:00',
        breakMinutes: 60,
      });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data).toMatchObject({
      date: '2026-12-01',
      status: 'pending',
      source: 'self',
      minutesWorked: 480,
      overtimeMinutes: 0,
    });
    const attendanceId = submitted.body.data.id;

    const ownRows = await request(app)
      .get('/api/attendance/me?from=2026-12-01&to=2026-12-01')
      .set('Authorization', employeeHeader);
    expect(ownRows.status).toBe(200);
    expect(ownRows.body.data).toHaveLength(1);
    expect(ownRows.body.data[0]).toMatchObject({
      id: attendanceId,
      status: 'pending',
    });

    const approvedAttendance = await request(app)
      .patch(`/api/attendance/${attendanceId}/approve`)
      .set('Authorization', admin.header)
      .send({});
    expect(approvedAttendance.status).toBe(200);
    expect(approvedAttendance.body.data).toMatchObject({
      id: attendanceId,
      status: 'approved',
      approvedBy: String(admin.user._id),
    });

    const reviewed = await request(app)
      .get('/api/attendance?date=2026-12-01')
      .set('Authorization', admin.header);
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.data).toHaveLength(1);
    expect(reviewed.body.data[0]).toMatchObject({
      id: attendanceId,
      status: 'approved',
      locked: false,
    });

    // 3. The admin opens the period and creates a draft run.
    const periodCreated = await request(app)
      .post('/api/pay-periods')
      .set('Authorization', admin.header)
      .send(PERIOD);
    expect(periodCreated.status).toBe(201);
    expect(periodCreated.body.data).toMatchObject({
      label: '2026-12',
      status: 'open',
    });
    const periodId = periodCreated.body.data.id;

    const periodRead = await request(app)
      .get(`/api/pay-periods/${periodId}`)
      .set('Authorization', admin.header);
    expect(periodRead.status).toBe(200);
    expect(periodRead.body.data.label).toBe('2026-12');

    const runCreated = await request(app)
      .post('/api/payroll/runs')
      .set('Authorization', admin.header)
      .send({ periodId });
    expect(runCreated.status).toBe(201);
    expect(runCreated.body.data).toMatchObject({ periodId, status: 'draft' });
    const runId = runCreated.body.data.id;

    const draftRead = await request(app)
      .get(`/api/payroll/runs/${runId}`)
      .set('Authorization', admin.header);
    expect(draftRead.status).toBe(200);
    expect(draftRead.body.data).toMatchObject({
      status: 'draft',
      payslipCount: 0,
    });

    // 4. Calculate consumes the approved day and locks the period inputs.
    const calculated = await request(app)
      .post(`/api/payroll/runs/${runId}/calculate`)
      .set('Authorization', admin.header);
    expect(calculated.status).toBe(200);
    expect(calculated.body.data).toMatchObject({
      id: runId,
      status: 'calculated',
      payslipCount: 1,
      totals: EXPECTED_TOTALS,
    });

    const calculatedRead = await request(app)
      .get(`/api/payroll/runs/${runId}`)
      .set('Authorization', admin.header);
    expect(calculatedRead.status).toBe(200);
    expect(calculatedRead.body.data.status).toBe('calculated');
    expect(calculatedRead.body.data.totals).toEqual(EXPECTED_TOTALS);

    const runPayslips = await request(app)
      .get(`/api/payroll/runs/${runId}/payslips`)
      .set('Authorization', admin.header);
    expect(runPayslips.status).toBe(200);
    expect(runPayslips.body.data).toHaveLength(1);
    const slip = runPayslips.body.data[0];
    expect(slip).toMatchObject({
      employee: { id: employeeId, employeeNo: EMPLOYEE_NO },
      period: {
        label: '2026-12',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
      },
      runStatus: 'calculated',
      grossMinor: EXPECTED_TOTALS.grossMinor,
      deductionsMinor: EXPECTED_TOTALS.deductionsMinor,
      netMinor: EXPECTED_TOTALS.netMinor,
    });
    expect(slip.netMinor).toBe(slip.grossMinor - slip.deductionsMinor);
    expect(slip.earnings).toEqual(
      expect.arrayContaining([
        { code: 'BASE_PAY', label: 'Basic pay', amountMinor: 120_000 },
      ])
    );
    const slipId = slip.id;

    const stored = await Payslip.findOne({ runId }).lean();
    expect(stored).not.toBeNull();
    expect(stored.snapshot).toMatchObject({
      employeeNo: EMPLOYEE_NO,
      payType: 'monthly',
      baseRateMinor: 2_600_000,
      dailyRateMinor: 120_000,
    });

    const adminLocked = await request(app)
      .post('/api/attendance')
      .set('Authorization', admin.header)
      .send({
        employeeId,
        date: '2026-12-02',
        timeIn: '08:00',
        timeOut: '17:00',
      });
    expect(adminLocked.status).toBe(409);
    expect(adminLocked.body.error.code).toBe('PAYROLL_LOCKED');

    const selfLocked = await request(app)
      .post('/api/attendance/me')
      .set('Authorization', employeeHeader)
      .send({ date: '2026-12-03', timeIn: '08:00', timeOut: '17:00' });
    expect(selfLocked.status).toBe(409);
    expect(selfLocked.body.error.code).toBe('PAYROLL_LOCKED');

    // 5. Approve and pay; the run's persisted status follows each step.
    const runApproved = await request(app)
      .post(`/api/payroll/runs/${runId}/approve`)
      .set('Authorization', admin.header);
    expect(runApproved.status).toBe(200);
    expect(runApproved.body.data.status).toBe('approved');
    expect(runApproved.body.data.approvedAt).toBeTruthy();

    const approvedRead = await request(app)
      .get(`/api/payroll/runs/${runId}`)
      .set('Authorization', admin.header);
    expect(approvedRead.status).toBe(200);
    expect(approvedRead.body.data.status).toBe('approved');
    expect(approvedRead.body.data.totals).toEqual(EXPECTED_TOTALS);

    const runPaid = await request(app)
      .post(`/api/payroll/runs/${runId}/pay`)
      .set('Authorization', admin.header);
    expect(runPaid.status).toBe(200);
    expect(runPaid.body.data.status).toBe('paid');
    expect(runPaid.body.data.paidAt).toBeTruthy();

    const paidRead = await request(app)
      .get(`/api/payroll/runs/${runId}`)
      .set('Authorization', admin.header);
    expect(paidRead.status).toBe(200);
    expect(paidRead.body.data.status).toBe('paid');
    expect(paidRead.body.data.totals).toEqual(EXPECTED_TOTALS);

    // 6. The employee reads the payslip and downloads the PDF.
    const mySlips = await request(app)
      .get('/api/payslips/me?page=1&limit=10')
      .set('Authorization', employeeHeader);
    expect(mySlips.status).toBe(200);
    expect(mySlips.body.data).toHaveLength(1);
    expect(mySlips.body.data[0]).toMatchObject({
      id: slipId,
      runStatus: 'paid',
      grossMinor: EXPECTED_TOTALS.grossMinor,
      netMinor: EXPECTED_TOTALS.netMinor,
      period: { label: '2026-12' },
    });

    const detail = await request(app)
      .get(`/api/payslips/${slipId}`)
      .set('Authorization', employeeHeader);
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({
      id: slipId,
      runStatus: 'paid',
      grossMinor: EXPECTED_TOTALS.grossMinor,
      deductionsMinor: EXPECTED_TOTALS.deductionsMinor,
      netMinor: EXPECTED_TOTALS.netMinor,
    });

    const pdf = await request(app)
      .get(`/api/payslips/${slipId}/pdf`)
      .set('Authorization', employeeHeader)
      .buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain(
      `payslip-2026-12-${EMPLOYEE_NO}.pdf`
    );
    expect(pdf.body.length).toBeGreaterThan(1000);
    const employeeMarker = Buffer.from(EMPLOYEE_NO)
      .toString('hex')
      .toLowerCase();
    const netMarker = Buffer.from('PHP 676.00').toString('hex').toLowerCase();
    const pdfText = pdf.body.toString('latin1').toLowerCase();
    expect(pdfText).toContain(employeeMarker);
    expect(pdfText).toContain(netMarker);

    // 7. A later salary edit leaves the paid payslip and its PDF frozen.
    const storedBefore = await Payslip.findOne({ runId }).lean();
    const salary = await request(app)
      .patch(`/api/employees/${employeeId}`)
      .set('Authorization', admin.header)
      .send({ baseRateMinor: 3_000_000 });
    expect(salary.status).toBe(200);
    expect(salary.body.data.baseRateMinor).toBe(3_000_000);

    const employeeAfter = await request(app)
      .get(`/api/employees/${employeeId}`)
      .set('Authorization', admin.header);
    expect(employeeAfter.status).toBe(200);
    expect(employeeAfter.body.data.baseRateMinor).toBe(3_000_000);

    const storedAfter = await Payslip.findOne({ runId }).lean();
    expect(storedAfter.snapshot).toEqual(storedBefore.snapshot);
    expect([
      storedAfter.grossMinor,
      storedAfter.deductionsMinor,
      storedAfter.netMinor,
    ]).toEqual([
      storedBefore.grossMinor,
      storedBefore.deductionsMinor,
      storedBefore.netMinor,
    ]);

    const reread = await request(app)
      .get(`/api/payslips/${slipId}`)
      .set('Authorization', employeeHeader);
    expect(reread.status).toBe(200);
    expect(reread.body.data).toMatchObject({
      grossMinor: EXPECTED_TOTALS.grossMinor,
      deductionsMinor: EXPECTED_TOTALS.deductionsMinor,
      netMinor: EXPECTED_TOTALS.netMinor,
    });

    const rePdf = await request(app)
      .get(`/api/payslips/${slipId}/pdf`)
      .set('Authorization', employeeHeader)
      .buffer(true);
    expect(rePdf.status).toBe(200);
    const rePdfText = rePdf.body.toString('latin1').toLowerCase();
    expect(rePdfText).toContain(employeeMarker);
    expect(rePdfText).toContain(netMarker);

    // 8. Every sensitive action left exactly one audit row.
    const auditedActions = {
      'employee.create': employeeId,
      'attendance.approve': attendanceId,
      'payroll.period.create': periodId,
      'payroll.create': runId,
      'payroll.calculate': runId,
      'payroll.approve': runId,
      'payroll.pay': runId,
      'employee.salary.update': employeeId,
    };

    for (const [action, entityId] of Object.entries(auditedActions)) {
      const rows = await AuditLog.find({ action }).lean();
      expect(rows, `${action} should be audited once`).toHaveLength(1);
      expect(rows[0].actorId).toEqual(admin.user._id);
      expect(String(rows[0].entityId)).toBe(String(entityId));
      expect(rows[0].requestId).toBeTruthy();
    }

    const auditRead = await request(app)
      .get('/api/audit?action=payroll.pay')
      .set('Authorization', admin.header);
    expect(auditRead.status).toBe(200);
    expect(auditRead.body.data).toHaveLength(1);
    expect(auditRead.body.data[0]).toMatchObject({
      action: 'payroll.pay',
      entity: 'payrollRuns',
      actor: { email: 'admin@example.com' },
      after: { status: 'paid' },
    });
    expect(auditRead.body.meta.total).toBe(1);

    const auditForbidden = await request(app)
      .get('/api/audit')
      .set('Authorization', employeeHeader);
    expect(auditForbidden.status).toBe(403);
  }, 60_000);
});
