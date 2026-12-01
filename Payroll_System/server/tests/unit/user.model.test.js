import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { User } from '../../src/modules/users/user.model.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await User.init();
}, 120000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe('User model', () => {
  it('lowercases and trims the email', async () => {
    const user = await User.create({
      email: '  ADMIN@EXAMPLE.COM ',
      passwordHash: 'hash',
      role: 'admin',
    });

    expect(user.email).toBe('admin@example.com');
  });

  it('hides passwordHash unless explicitly selected', async () => {
    await User.create({
      email: 'admin@example.com',
      passwordHash: 'secret-hash',
      role: 'admin',
    });

    const plain = await User.findOne({ email: 'admin@example.com' });
    expect(plain.passwordHash).toBeUndefined();

    const withHash = await User.findOne({ email: 'admin@example.com' }).select(
      '+passwordHash'
    );
    expect(withHash.passwordHash).toBe('secret-hash');
  });

  it('rejects a role outside the enum', async () => {
    const user = new User({
      email: 'owner@example.com',
      passwordHash: 'hash',
      role: 'superadmin',
    });

    await expect(user.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  it('applies secure defaults and scrubs JSON', async () => {
    const user = await User.create({
      email: 'user@example.com',
      passwordHash: 'hash',
      role: 'user',
    });

    expect(user.isActive).toBe(true);
    expect(user.mustChangePassword).toBe(true);
    expect(user.tokenVersion).toBe(0);
    expect(user.lastLoginAt).toBeNull();

    const json = user.toJSON();
    expect(json.passwordHash).toBeUndefined();
    expect(json.__v).toBeUndefined();
  });
});
