import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Settings } from '../../src/modules/settings/settings.model.js';
import {
  DEFAULT_SETTINGS,
  SAMPLE_DATA_WARNING,
  seedSettings,
} from '../../src/modules/settings/settings.seed.js';
import { resolveSettings } from '../../src/modules/settings/settings.service.js';
import { todayKey } from '../../src/shared/utils/dates.js';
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

describe('settings seed', () => {
  it('seeds all keys once and is idempotent', async () => {
    const first = await seedSettings();
    const second = await seedSettings();

    expect(first.created).toBe(Object.keys(DEFAULT_SETTINGS).length);
    expect(second.created).toBe(0);
    expect(second.skipped).toBe(Object.keys(DEFAULT_SETTINGS).length);
    expect(await Settings.countDocuments()).toBe(Object.keys(DEFAULT_SETTINGS).length);

    const resolved = await resolveSettings(todayKey());
    expect(Object.keys(resolved.values)).toHaveLength(9);
    expect(SAMPLE_DATA_WARNING).toMatch(/sample/i);
  });

  it('adds a new version when forced', async () => {
    await seedSettings();
    const result = await seedSettings({ force: true });

    expect(result.updated).toBe(Object.keys(DEFAULT_SETTINGS).length);
    expect(await Settings.countDocuments({ key: 'sss', effectiveTo: null })).toBe(1);
    expect(await Settings.countDocuments({ key: 'sss' })).toBe(2);

    const resolved = await resolveSettings(todayKey());
    expect(resolved.versions.sss).toBe(2);
  });
});
