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
  payslipList,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

async function setupTwoEmployees(admin) {
  const period = await createdPeriod(admin);
  const a = await makeEmployee({
    email: 'a@example.com',
    employeeNo: 'EMP-0001',
    firstName: 'Juan',
    lastName: 'Dela Cruz',
  });
  const b = await makeEmployee({
    email: 'b@example.com',
    employeeNo: 'EMP-0002',
    firstName: 'Maria',
    lastName: 'Santos',
  });
  await attendanceRow({
    employee: a.employee,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });
  await attendanceRow({
    employee: b.employee,
    dateKey: '2026-12-01',
    approvedBy: admin.user._id,
  });
  const run = await calculatedRun(admin, period.id);
  return { period, a, b, run };
}

describe('payslip ownership and PDF', () => {
  it('serves only the owner their payslips and admin can filter all', async () => {
    const admin = await adminSession();
    const { a, b, run } = await setupTwoEmployees(admin);

    const mine = await request(app)
      .get('/api/payslips/me?page=1&limit=10')
      .set('Authorization', bearerFor(a.user));
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].employee.id).toBe(String(a.employee._id));
    expect(mine.body.meta).toMatchObject({ page: 1, limit: 10, total: 1 });

    const all = await request(app)
      .get(`/api/payslips?runId=${run.id}`)
      .set('Authorization', admin.header);
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);

    const bSlip = await request(app)
      .get(`/api/payslips/${all.body.data.find((row) => row.employee.id === String(b.employee._id)).id}`)
      .set('Authorization', bearerFor(a.user));
    expect(bSlip.status).toBe(404);

    const forbiddenList = await request(app)
      .get('/api/payslips')
      .set('Authorization', bearerFor(a.user));
    expect(forbiddenList.status).toBe(403);

    const unlinked = await employeeSession('unlinked@example.com');
    const none = await request(app)
      .get('/api/payslips/me')
      .set('Authorization', unlinked.header);
    expect(none.status).toBe(404);
  }, 30_000);

  it('streams an owner PDF from the stored snapshot and ignores later salary edits', async () => {
    const admin = await adminSession();
    const { a, run } = await setupTwoEmployees(admin);
    const slips = await payslipList(admin, run.id);
    const ownSlip = slips.body.data.find(
      (row) => row.employee.id === String(a.employee._id)
    );

    const approveResponse = await request(app)
      .post(`/api/payroll/runs/${run.id}/approve`)
      .set('Authorization', admin.header);
    expect(approveResponse.status).toBe(200);

    const first = await request(app)
      .get(`/api/payslips/${ownSlip.id}/pdf`)
      .set('Authorization', bearerFor(a.user))
      .buffer(true);
    expect(first.status).toBe(200);
    expect(first.headers['content-type']).toContain('application/pdf');
    expect(first.headers['content-disposition']).toContain(
      'payslip-2026-12-EMP-0001.pdf'
    );
    expect(first.body.length).toBeGreaterThan(1000);
    const firstText = first.body.toString('latin1').toLowerCase();
    expect(firstText).toContain('454d502d30303031');
    const netMarker = Buffer.from(
      `PHP ${Math.floor(ownSlip.netMinor / 100).toLocaleString('en-US')}.${String(
        ownSlip.netMinor % 100
      ).padStart(2, '0')}`
    )
      .toString('hex')
      .toLowerCase();
    expect(firstText).toContain(netMarker);

    const salary = await request(app)
      .patch(`/api/employees/${a.employee._id}`)
      .set('Authorization', admin.header)
      .send({ baseRateMinor: 4_000_000 });
    expect(salary.status).toBe(200);

    const second = await request(app)
      .get(`/api/payslips/${ownSlip.id}/pdf`)
      .set('Authorization', bearerFor(a.user))
      .buffer(true);
    const secondText = second.body.toString('latin1').toLowerCase();
    expect(secondText).toContain('454d502d30303031');
    expect(secondText).toContain(netMarker);

    const cross = await request(app)
      .get(`/api/payslips/${ownSlip.id}/pdf`)
      .set('Authorization', bearerFor((await employeeSession('other@example.com')).user));
    expect(cross.status).toBe(404);

    const adminPdf = await request(app)
      .get(`/api/payslips/${ownSlip.id}/pdf`)
      .set('Authorization', admin.header)
      .buffer(true);
    expect(adminPdf.status).toBe(200);
  }, 30_000);
});
