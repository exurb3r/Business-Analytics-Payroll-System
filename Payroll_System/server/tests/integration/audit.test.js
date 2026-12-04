import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  employeeSession,
  AuditLog,
} from './payrollTestUtils.js';
import { todayKey } from '../../src/shared/utils/dates.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

const EMPLOYEE_PAYLOAD = {
  email: 'audit.employee@example.com',
  password: 'AuditTemporary1!',
  employeeNo: 'EMP-AUDIT-001',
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

const BANK_ACCOUNT_NUMBER = '123456789012';

function auditList(header, query = '') {
  return request(app).get(`/api/audit${query}`).set('Authorization', header);
}

// Each sensitive call below writes one audit row through the real routes.
async function seedAuditTrail(admin) {
  const created = await request(app)
    .post('/api/employees')
    .set('Authorization', admin.header)
    .send(EMPLOYEE_PAYLOAD);
  if (created.status !== 201) {
    throw new Error(`Employee create failed: ${created.status}`);
  }
  const employeeId = created.body.data.id;

  const bank = await request(app)
    .patch(`/api/employees/${employeeId}`)
    .set('Authorization', admin.header)
    .send({
      bank: {
        bankName: 'BPI',
        accountName: 'Maria Santos',
        accountNumber: BANK_ACCOUNT_NUMBER,
      },
    });
  expect(bank.status).toBe(200);

  const reveal = await request(app)
    .get(`/api/employees/${employeeId}/bank`)
    .set('Authorization', admin.header);
  expect(reveal.status).toBe(200);
  expect(reveal.body.data.accountNumber).toBe(BANK_ACCOUNT_NUMBER);

  const salary = await request(app)
    .patch(`/api/employees/${employeeId}`)
    .set('Authorization', admin.header)
    .send({ baseRateMinor: 3_000_000 });
  expect(salary.status).toBe(200);

  const settings = await request(app)
    .patch('/api/settings/overtimeMultiplier')
    .set('Authorization', admin.header)
    .send({ value: 1.5, effectiveFrom: '2026-12-01' });
  expect(settings.status).toBe(200);

  return employeeId;
}

describe('audit log', () => {
  it('lists newest first, paginates, and filters by action, entity, actor, and date', async () => {
    const admin = await adminSession();
    const employeeId = await seedAuditTrail(admin);

    const firstPage = await auditList(admin.header, '?page=1&limit=2');
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toHaveLength(2);
    expect(firstPage.body.meta).toEqual({
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
    });

    const lastPage = await auditList(admin.header, '?page=3&limit=2');
    expect(lastPage.status).toBe(200);
    expect(lastPage.body.data).toHaveLength(1);
    expect(lastPage.body.data[0].id).not.toBe(firstPage.body.data[0].id);

    const everything = await auditList(admin.header, '?limit=100');
    expect(everything.status).toBe(200);
    expect(everything.body.data).toHaveLength(5);
    const times = everything.body.data.map((row) =>
      new Date(row.createdAt).getTime()
    );
    expect(times).toEqual([...times].sort((left, right) => right - left));
    expect(everything.body.data.every((row) => row.requestId)).toBe(true);

    const salary = await auditList(admin.header, '?action=employee.salary.update');
    expect(salary.status).toBe(200);
    expect(salary.body.data).toHaveLength(1);
    expect(salary.body.data[0]).toMatchObject({
      actor: { id: String(admin.user._id), email: 'admin@example.com' },
      action: 'employee.salary.update',
      entity: 'employees',
      entityId: employeeId,
      before: { payType: 'monthly', baseRateMinor: 2_600_000 },
      after: {
        payType: 'monthly',
        baseRateMinor: 3_000_000,
        effectiveFrom: todayKey(),
      },
    });

    const reveal = await auditList(admin.header, '?action=employee.bank.reveal');
    expect(reveal.status).toBe(200);
    expect(reveal.body.data).toHaveLength(1);
    expect(reveal.body.data[0].after).toEqual({
      bankName: 'BPI',
      accountName: 'Maria Santos',
      accountNumber: '•••• 9012',
    });

    const employeeRows = await auditList(admin.header, '?entity=employees&limit=100');
    expect(employeeRows.status).toBe(200);
    expect(employeeRows.body.data).toHaveLength(4);
    expect(employeeRows.body.data.every((row) => row.entity === 'employees')).toBe(
      true
    );

    const settingRows = await auditList(admin.header, '?entity=settings');
    expect(settingRows.status).toBe(200);
    expect(settingRows.body.data).toHaveLength(1);
    expect(settingRows.body.data[0]).toMatchObject({
      action: 'settings.update',
      entity: 'settings',
      after: { key: 'overtimeMultiplier' },
    });

    const byActor = await auditList(
      admin.header,
      `?actorId=${admin.user._id}&limit=100`
    );
    expect(byActor.status).toBe(200);
    expect(byActor.body.meta.total).toBe(5);
    expect(
      byActor.body.data.every((row) => row.actor.id === String(admin.user._id))
    ).toBe(true);

    const stranger = await auditList(
      admin.header,
      `?actorId=${new mongoose.Types.ObjectId()}`
    );
    expect(stranger.status).toBe(200);
    expect(stranger.body.data).toHaveLength(0);
    expect(stranger.body.meta.total).toBe(0);

    const inRange = await auditList(
      admin.header,
      '?from=2026-12-01&to=2026-12-31&limit=100'
    );
    expect(inRange.status).toBe(200);
    expect(inRange.body.meta.total).toBe(5);

    const later = await auditList(admin.header, '?from=2027-01-01');
    expect(later.status).toBe(200);
    expect(later.body.data).toHaveLength(0);
  }, 30_000);

  it('is admin-only, append-only, and rejects invalid filters', async () => {
    const admin = await adminSession();
    await seedAuditTrail(admin);

    const rows = await auditList(admin.header, '?limit=100');
    const target = rows.body.data[0];
    expect(target).toBeTruthy();

    const employee = await employeeSession('auditor@example.com');
    const forbidden = await auditList(employee.header);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const anonymous = await request(app).get('/api/audit');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHENTICATED');

    for (const method of ['patch', 'put', 'delete']) {
      const response = await request(app)
        [method](`/api/audit/${target.id}`)
        .set('Authorization', admin.header)
        .send({});
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
    }

    const stored = await AuditLog.findById(target.id).lean();
    expect(stored).not.toBeNull();
    expect(stored.updatedAt).toBeUndefined();
    expect(await AuditLog.countDocuments()).toBe(5);

    const reversed = await auditList(
      admin.header,
      '?from=2026-12-31&to=2026-12-01'
    );
    expect(reversed.status).toBe(422);
    expect(reversed.body.error.code).toBe('VALIDATION_ERROR');

    const impossible = await auditList(admin.header, '?from=2026-02-31');
    expect(impossible.status).toBe(422);

    const badActor = await auditList(admin.header, '?actorId=not-an-id');
    expect(badActor.status).toBe(422);

    const tooMany = await auditList(admin.header, '?limit=101');
    expect(tooMany.status).toBe(422);
  }, 30_000);
});
