import { describe, expect, it, vi } from 'vitest';
import { seedAdmin } from '../../src/scripts/seed-admin.js';

function fakeUserModel({ adminCount = 0, duplicate = false } = {}) {
  return {
    countDocuments: vi.fn().mockResolvedValue(adminCount),
    create: duplicate
      ? vi.fn().mockRejectedValue({ code: 11000 })
      : vi.fn().mockImplementation(async (doc) => ({ ...doc, _id: 'u1' })),
  };
}

describe('seedAdmin', () => {
  it('creates the first admin with a hashed password and forced change', async () => {
    const UserModel = fakeUserModel();
    const hash = vi.fn().mockResolvedValue('hashed');

    const result = await seedAdmin({
      email: ' Admin@Example.com ',
      password: 'temporary-password',
      UserModel,
      hash,
    });

    expect(result.created).toBe(true);
    expect(UserModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'admin@example.com',
        passwordHash: 'hashed',
        role: 'admin',
        mustChangePassword: true,
      })
    );
  });

  it('refuses when any admin already exists', async () => {
    const result = await seedAdmin({
      email: 'admin@example.com',
      password: 'temporary-password',
      UserModel: fakeUserModel({ adminCount: 1 }),
      hash: vi.fn(),
    });

    expect(result).toEqual({ created: false, reason: 'ADMIN_EXISTS' });
  });

  it('creates another admin only with force', async () => {
    const UserModel = fakeUserModel({ adminCount: 1 });

    const result = await seedAdmin({
      email: 'second@example.com',
      password: 'temporary-password',
      force: true,
      UserModel,
      hash: vi.fn().mockResolvedValue('hashed'),
    });

    expect(result.created).toBe(true);
    expect(UserModel.create).toHaveBeenCalledTimes(1);
  });

  it('reports a duplicate email without leaking the password', async () => {
    const result = await seedAdmin({
      email: 'admin@example.com',
      password: 'temporary-password',
      force: true,
      UserModel: fakeUserModel({ adminCount: 1, duplicate: true }),
      hash: vi.fn().mockResolvedValue('hashed'),
    });

    expect(result).toEqual({ created: false, reason: 'DUPLICATE_EMAIL' });
  });

  it('rejects a short temporary password', async () => {
    await expect(
      seedAdmin({
        email: 'admin@example.com',
        password: 'short',
        UserModel: fakeUserModel(),
        hash: vi.fn(),
      })
    ).rejects.toThrow('ADMIN_PASSWORD must be at least 12 characters');
  });
});
