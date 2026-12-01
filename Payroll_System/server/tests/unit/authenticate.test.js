import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticate } from '../../src/middleware/authenticate.js';
import { authorize } from '../../src/middleware/authorize.js';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { verifyAccess } from '../../src/modules/auth/auth.tokens.js';

vi.mock('../../src/modules/users/user.model.js', () => ({
  User: { findById: vi.fn() },
}));

vi.mock('../../src/modules/employees/employee.model.js', () => ({
  Employee: { findOne: vi.fn() },
}));

vi.mock('../../src/modules/auth/auth.tokens.js', () => ({
  verifyAccess: vi.fn(),
}));

function reqWith(token) {
  return { headers: token ? { authorization: `Bearer ${token}` } : {}, cookies: {} };
}

function selectResult(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

async function runAuth(req) {
  const next = vi.fn();
  await authenticate(req, {}, next);
  return next.mock.calls[0][0];
}

describe('authenticate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects a request with no token', async () => {
    const error = await runAuth(reqWith(null));
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(verifyAccess).not.toHaveBeenCalled();
  });

  it('rejects a token of the wrong type', async () => {
    verifyAccess.mockImplementation(() => {
      const error = new Error('wrong type');
      error.name = 'AppError';
      error.status = 401;
      error.code = 'INVALID_TOKEN';
      throw error;
    });

    const error = await runAuth(reqWith('token'));
    expect(error).toMatchObject({ status: 401, code: 'INVALID_TOKEN' });
  });

  it('rejects an inactive account', async () => {
    verifyAccess.mockReturnValue({ sub: 'u1', tokenVersion: 0, type: 'access' });
    User.findById.mockReturnValue(
      selectResult({ _id: 'u1', email: 'a@example.com', role: 'admin', isActive: false, tokenVersion: 0 })
    );

    const error = await runAuth(reqWith('token'));
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('rejects a revoked token version', async () => {
    verifyAccess.mockReturnValue({ sub: 'u1', tokenVersion: 1, type: 'access' });
    User.findById.mockReturnValue(
      selectResult({ _id: 'u1', email: 'a@example.com', role: 'admin', isActive: true, tokenVersion: 2 })
    );

    const error = await runAuth(reqWith('token'));
    expect(error).toMatchObject({ status: 401, code: 'TOKEN_REVOKED' });
  });

  it('resolves employeeId from the database, not the token', async () => {
    verifyAccess.mockReturnValue({
      sub: 'u1',
      tokenVersion: 0,
      type: 'access',
      employeeId: 'forged',
    });
    User.findById.mockReturnValue(
      selectResult({
        _id: 'u1',
        email: 'employee@example.com',
        role: 'user',
        isActive: true,
        tokenVersion: 0,
      })
    );
    Employee.findOne.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: 'e1' }),
      }),
    });

    const req = reqWith('token');
    const next = vi.fn();
    await authenticate(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({
      id: 'u1',
      email: 'employee@example.com',
      role: 'user',
      employeeId: 'e1',
    });
    expect(Employee.findOne).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('returns 403 when the role is not allowed', () => {
    const req = { user: { role: 'user' } };
    const next = vi.fn();

    authorize('admin')(req, {}, next);

    expect(next.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });
});
