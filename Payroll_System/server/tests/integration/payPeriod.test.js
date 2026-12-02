import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app,
  startPayrollDb,
  stopPayrollDb,
  clearPayrollDb,
  adminSession,
  employeeSession,
  createPeriod,
  createdPeriod,
  createRun,
  PayrollRun,
} from './payrollTestUtils.js';

beforeAll(startPayrollDb, 240000);
afterEach(clearPayrollDb);
afterAll(stopPayrollDb);

describe('pay periods', () => {
  it('creates a period, rejects overlap and duplicate labels, and sorts the list', async () => {
    const admin = await adminSession();
    const december = await createPeriod(admin);
    expect(december.status).toBe(201);
    expect(december.body.data).toMatchObject({
      label: '2026-12',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      payDate: '2027-01-05',
      status: 'open',
    });

    const overlap = await createPeriod(admin, {
      label: '2026-12-b',
      startDate: '2026-12-15',
      endDate: '2027-01-15',
      payDate: '2027-01-20',
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('DUPLICATE');

    const duplicateLabel = await createPeriod(admin, {
      startDate: '2027-02-01',
      endDate: '2027-02-28',
      payDate: '2027-03-05',
    });
    expect(duplicateLabel.status).toBe(409);
    expect(duplicateLabel.body.error.code).toBe('DUPLICATE');

    await createdPeriod(admin, {
      label: '2027-01',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      payDate: '2027-02-05',
    });

    const list = await request(app)
      .get('/api/pay-periods?year=2027')
      .set('Authorization', admin.header);
    expect(list.status).toBe(200);
    expect(list.body.data.map((row) => row.label)).toEqual(['2027-01']);

    const all = await request(app)
      .get('/api/pay-periods')
      .set('Authorization', admin.header);
    expect(all.body.data.map((row) => row.label)).toEqual(['2027-01', '2026-12']);
  });

  it('rejects invalid dates, protected date edits, and non-admin access', async () => {
    const admin = await adminSession();
    const badOrder = await createPeriod(admin, {
      startDate: '2026-12-31',
      endDate: '2026-12-01',
      payDate: '2026-12-15',
    });
    expect(badOrder.status).toBe(422);

    const badPayDate = await createPeriod(admin, { payDate: '2026-12-15' });
    expect(badPayDate.status).toBe(422);

    const period = await createdPeriod(admin);
    const editDates = await request(app)
      .patch(`/api/pay-periods/${period.id}`)
      .set('Authorization', admin.header)
      .send({ startDate: '2026-12-02' });
    expect(editDates.status).toBe(422);

    const employee = await employeeSession();
    const forbidden = await request(app)
      .get('/api/pay-periods')
      .set('Authorization', employee.header);
    expect(forbidden.status).toBe(403);

    const invalid = await request(app)
      .get('/api/pay-periods/not-an-id')
      .set('Authorization', admin.header);
    expect(invalid.status).toBe(422);
  });

  it('closes only a period without a run or with a paid run', async () => {
    const admin = await adminSession();
    const december = await createdPeriod(admin);
    const run = await createRun(admin, december.id);
    expect(run.status).toBe(201);

    const blocked = await request(app)
      .patch(`/api/pay-periods/${december.id}`)
      .set('Authorization', admin.header)
      .send({ status: 'closed' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('INVALID_STATE');

    const draftPayDate = await request(app)
      .patch(`/api/pay-periods/${december.id}`)
      .set('Authorization', admin.header)
      .send({ payDate: '2027-01-06' });
    expect(draftPayDate.status).toBe(409);

    await PayrollRun.updateOne({ _id: run.body.data.id }, { $set: { status: 'paid' } });
    const closed = await request(app)
      .patch(`/api/pay-periods/${december.id}`)
      .set('Authorization', admin.header)
      .send({ status: 'closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.status).toBe('closed');

    const reopen = await request(app)
      .patch(`/api/pay-periods/${december.id}`)
      .set('Authorization', admin.header)
      .send({ status: 'open' });
    expect(reopen.status).toBe(409);

    const january = await createdPeriod(admin, {
      label: '2027-01',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      payDate: '2027-02-05',
    });
    const janClose = await request(app)
      .patch(`/api/pay-periods/${january.id}`)
      .set('Authorization', admin.header)
      .send({ status: 'closed' });
    expect(janClose.status).toBe(200);
  });
});
