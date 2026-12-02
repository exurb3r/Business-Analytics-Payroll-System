import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { DEFAULT_SETTINGS } from '../../src/modules/settings/settings.seed.js';
import { resolveSettings } from '../../src/modules/settings/settings.service.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Settings.init();
}, 120000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

async function seedWindow({
  effectiveFrom,
  effectiveTo = null,
  version = 1,
  skip = [],
}) {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (skip.includes(key)) continue;
    await Settings.create({
      key,
      value,
      effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`),
      effectiveTo: effectiveTo ? new Date(`${effectiveTo}T00:00:00.000Z`) : null,
      version,
    });
  }
}

describe('resolveSettings', () => {
  it('resolves the version effective on the date and ignores future rows', async () => {
    await seedWindow({ effectiveFrom: '2026-01-01', effectiveTo: '2026-11-30' });
    await seedWindow({
      effectiveFrom: '2026-12-01',
      effectiveTo: null,
      version: 2,
    });

    const november = await resolveSettings('2026-11-30');
    const december = await resolveSettings('2026-12-01');

    expect(november.values.overtimeMultiplier).toBe(1.25);
    expect(november.versions.overtimeMultiplier).toBe(1);
    expect(december.values.overtimeMultiplier).toBe(1.25);
    expect(december.versions.overtimeMultiplier).toBe(2);
  });

  it('returns every required key and its version', async () => {
    await seedWindow({ effectiveFrom: '2026-01-01' });

    const resolved = await resolveSettings('2026-12-01');

    expect(Object.keys(resolved.values).sort()).toEqual(
      Object.keys(DEFAULT_SETTINGS).sort()
    );
    expect(resolved.versions.holidays).toBe(1);
  });

  it('throws SETTINGS_MISSING when a required key is absent', async () => {
    await seedWindow({ effectiveFrom: '2026-01-01', skip: ['holidays'] });

    await expect(resolveSettings('2026-12-01')).rejects.toMatchObject({
      status: 500,
      code: 'SETTINGS_MISSING',
    });
  });

  it('rejects an invalid date key', async () => {
    await expect(resolveSettings('2026-02-30')).rejects.toThrow();
  });
});
