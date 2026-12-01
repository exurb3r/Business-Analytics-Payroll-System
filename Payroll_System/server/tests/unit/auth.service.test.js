import { beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { hashPassword } from '../../src/modules/auth/auth.password.js';
import { signRefreshToken } from '../../src/modules/auth/auth.tokens.js';
import * as authService from '../../src/modules/auth/auth.service.js';

vi.mock('../../src/modules/users/user.model.js', () => ({
  User: {
    findOne: vi.fn(),
    findById: vi.fn(),
    findOneAndUpdate: vi.fn(),
    updateOne: vi.fn(),
  },
}));

vi.mock('../../src/modules/employees/employee.model.js', () => ({
  Employee: { findOne: vi.fn() },
}));

function selectResult(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

function employeeQuery() {
  return {
    select: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: 'e1' }),
    }),
  };
}

function baseUser(overrides = {}) {
  return {
    _id: 'u1',
    email: 'admin@example.com',
    role: 'admin',
    isActive: true,
    mustChangePassword: false,
    tokenVersion: 0,
    passwordHash: 'hash',
    ...overrides,
  };
}

describe('auth service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    User.updateOne.mockResolvedValue({});
    Employee.findOne.mockReturnValue(employeeQuery());
  });

  it('returns a generic error for an unknown email', async () => {
    User.findOne.mockReturnValue(selectResult(null));

    await expect(
      authService.login({ email: 'missing@example.com', password: 'password123' })
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('returns the same generic error for a wrong password', async () => {
    const user = baseUser({ passwordHash: await hashPassword('correct-password') });
    User.findOne.mockReturnValue(selectResult(user));

    await expect(
      authService.login({ email: 'ADMIN@EXAMPLE.COM', password: 'wrong-password' })
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  });

  it('rejects an inactive account after valid credentials', async () => {
    const user = baseUser({
      isActive: false,
      passwordHash: await hashPassword('correct-password'),
    });
    User.findOne.mockReturnValue(selectResult(user));

    await expect(
      authService.login({ email: 'admin@example.com', password: 'correct-password' })
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('logs in, records lastLoginAt, and returns tokens plus a safe DTO', async () => {
    const user = baseUser({
      passwordHash: await hashPassword('correct-password'),
      mustChangePassword: true,
    });
    User.findOne.mockReturnValue(selectResult(user));

    const result = await authService.login({
      email: 'admin@example.com',
      password: 'correct-password',
    });

    expect(User.updateOne).toHaveBeenCalledWith(
      { _id: 'u1' },
      expect.objectContaining({ $set: { lastLoginAt: expect.any(Date) } })
    );
    expect(result.user).toEqual({
      id: 'u1',
      email: 'admin@example.com',
      role: 'admin',
      employeeId: 'e1',
      mustChangePassword: true,
    });
    expect(result.tokens.accessToken).toEqual(expect.any(String));
    expect(result.tokens.refreshToken).toEqual(expect.any(String));
  });

  it('rotates tokenVersion on refresh and rejects the old refresh token', async () => {
    const current = baseUser({ tokenVersion: 2 });
    const rotated = baseUser({ tokenVersion: 3 });
    const refreshToken = signRefreshToken(current);

    User.findById.mockReturnValue(selectResult(current));
    User.findOneAndUpdate.mockReturnValue(selectResult(rotated));

    const result = await authService.refresh(refreshToken);

    expect(User.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'u1', tokenVersion: 2 },
      { $inc: { tokenVersion: 1 } },
      { new: true }
    );
    expect(result.user.id).toBe('u1');

    User.findById.mockReturnValue(selectResult(rotated));
    await expect(authService.refresh(refreshToken)).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_REVOKED',
    });
  });

  it('increments tokenVersion on logout', async () => {
    await authService.logout('u1');
    expect(User.updateOne).toHaveBeenCalledWith(
      { _id: 'u1' },
      { $inc: { tokenVersion: 1 } }
    );
  });

  it('rejects a wrong current password', async () => {
    const user = baseUser({ passwordHash: await hashPassword('current-password') });
    User.findById.mockReturnValue(selectResult(user));

    await expect(
      authService.changePassword('u1', {
        currentPassword: 'wrong-password',
        newPassword: 'replacement-password',
      })
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('rejects reusing the current password', async () => {
    const user = baseUser({ passwordHash: await hashPassword('current-password') });
    User.findById.mockReturnValue(selectResult(user));

    await expect(
      authService.changePassword('u1', {
        currentPassword: 'current-password',
        newPassword: 'current-password',
      })
    ).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
  });
});
