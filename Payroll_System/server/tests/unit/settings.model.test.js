import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Settings } from '../../src/modules/settings/settings.model.js';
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

function row(overrides = {}) {
  return {
    key: 'overtimeMultiplier',
    value: 1.25,
    effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    effectiveTo: null,
    version: 1,
    updatedBy: new mongoose.Types.ObjectId(),
    ...overrides,
  };
}

describe('Settings model windows', () => {
  it('rejects a second open window for the same key', async () => {
    await Settings.create(row());

    await expect(
      Settings.create(row({ effectiveFrom: new Date('2026-02-01T00:00:00.000Z') }))
    ).rejects.toThrow(/overlap/i);
  });

  it('rejects overlapping closed windows', async () => {
    await Settings.create(
      row({
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: new Date('2026-03-31T00:00:00.000Z'),
      })
    );

    await expect(
      Settings.create(
        row({
          effectiveFrom: new Date('2026-02-01T00:00:00.000Z'),
          effectiveTo: new Date('2026-04-30T00:00:00.000Z'),
          version: 2,
        })
      )
    ).rejects.toThrow(/overlap/i);
  });

  it('accepts a closed window followed by a new open window', async () => {
    await Settings.create(
      row({
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: new Date('2026-03-31T00:00:00.000Z'),
      })
    );

    const next = await Settings.create(
      row({
        effectiveFrom: new Date('2026-04-01T00:00:00.000Z'),
        version: 2,
        value: 1.5,
      })
    );

    expect(next.version).toBe(2);
    expect(next.effectiveTo).toBeNull();
  });
});
