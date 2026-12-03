import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { User } from '../../src/modules/users/user.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { AuditLog } from '../../src/modules/audit/auditLog.model.js';
import { seedSettings } from '../../src/modules/settings/settings.seed.js';
import { signAccessToken } from '../../src/modules/auth/auth.tokens.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import { todayKey } from '../../src/shared/utils/dates.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Promise.all([User.init(), Settings.init(), AuditLog.init()]);
}, 120000);

beforeEach(async () => {
  await seedSettings();
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

function bearerFor(user) {
  return `Bearer ${signAccessToken(user)}`;
}

async function makeAccount(email, role) {
  const user = await User.create({
    email,
    passwordHash: 'test-hash',
    role,
  });
  return { user, header: bearerFor(user) };
}

function tomorrowKey() {
  const [year, month, day] = todayKey().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1))
    .toISOString()
    .slice(0, 10);
}

describe('settings administration', () => {
  it('resolves all settings for admins and blocks employees', async () => {
    const admin = await makeAccount('admin@example.com', ROLES.ADMIN);
    const employee = await makeAccount('user@example.com', ROLES.USER);

    const allowed = await request(app)
      .get('/api/settings')
      .set('Authorization', admin.header);
    const forbidden = await request(app)
      .get('/api/settings')
      .set('Authorization', employee.header);

    expect(allowed.status).toBe(200);
    expect(allowed.body.data.values.overtimeMultiplier).toBe(1.25);
    expect(allowed.body.data.versions.holidays).toBe(1);
    expect(Object.keys(allowed.body.data.values)).toHaveLength(9);
    expect(forbidden.status).toBe(403);
  });

  it('serves the holiday calendar to employees with resolved multipliers', async () => {
    const employee = await makeAccount('holidays@example.com', ROLES.USER);

    const response = await request(app)
      .get('/api/calendar/holidays?year=2026')
      .set('Authorization', employee.header);

    expect(response.status).toBe(200);
    expect(response.body.data.year).toBe(2026);
    expect(response.body.data.holidays).toHaveLength(7);
    expect(
      response.body.data.holidays.find((entry) => entry.date === '2026-12-25')
    ).toMatchObject({
      name: 'Christmas Day',
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    });
  });

  it('keeps today on the old value when the change starts tomorrow', async () => {
    const admin = await makeAccount('admin@example.com', ROLES.ADMIN);
    const tomorrow = tomorrowKey();

    const updated = await request(app)
      .patch('/api/settings/overtimeMultiplier')
      .set('Authorization', admin.header)
      .send({ value: 1.5, effectiveFrom: tomorrow });

    expect(updated.status).toBe(200);
    expect(updated.body.data.version).toBe(2);
    expect(updated.body.data.value).toBe(1.5);

    const today = await request(app)
      .get(`/api/settings/overtimeMultiplier?asOf=${todayKey()}`)
      .set('Authorization', admin.header);
    const future = await request(app)
      .get(`/api/settings/overtimeMultiplier?asOf=${tomorrow}`)
      .set('Authorization', admin.header);

    expect(today.body.data.value).toBe(1.25);
    expect(today.body.data.version).toBe(1);
    expect(future.body.data.value).toBe(1.5);
    expect(future.body.data.version).toBe(2);
    expect(future.body.data.history).toHaveLength(2);

    const audit = await AuditLog.findOne({ action: 'settings.update' });
    expect(audit).not.toBeNull();
    expect(audit.after).toMatchObject({
      key: 'overtimeMultiplier',
      version: 2,
      effectiveFrom: tomorrow,
    });
  });

  it('rejects a backdated change and an invalid value shape', async () => {
    const admin = await makeAccount('admin@example.com', ROLES.ADMIN);

    const backdated = await request(app)
      .patch('/api/settings/overtimeMultiplier')
      .set('Authorization', admin.header)
      .send({ value: 1.4, effectiveFrom: '2025-12-01' });
    const invalidValue = await request(app)
      .patch('/api/settings/sss')
      .set('Authorization', admin.header)
      .send({
        value: { type: 'table', brackets: [{ minMinor: 'x' }] },
        effectiveFrom: todayKey(),
      });

    expect(backdated.status).toBe(409);
    expect(backdated.body.error.code).toBe('INVALID_STATE');
    expect(invalidValue.status).toBe(422);
    expect(invalidValue.body.error.code).toBe('VALIDATION_ERROR');
  });
});
