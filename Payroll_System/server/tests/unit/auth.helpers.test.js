import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { env } from '../../src/config/env.js';
import { hashPassword, verifyPassword } from '../../src/modules/auth/auth.password.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyAccess,
  verifyRefresh,
} from '../../src/modules/auth/auth.tokens.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  setAuthCookies,
} from '../../src/modules/auth/auth.cookies.js';

const user = { _id: '64b000000000000000000001', role: 'admin', tokenVersion: 2 };

describe('password helpers', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash).not.toBe('correct horse battery staple');
    await expect(verifyPassword('correct horse battery staple', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', hash)).resolves.toBe(false);
  });
});

describe('token helpers', () => {
  it('rejects an access token at the refresh verifier', () => {
    const access = signAccessToken(user);
    expect(verifyAccess(access)).toMatchObject({ sub: user._id, type: 'access' });
    expect(() => verifyRefresh(access)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' })
    );
  });

  it('rejects an expired token with TOKEN_EXPIRED', () => {
    const expired = jwt.sign(
      { sub: user._id, role: 'admin', tokenVersion: 2, type: 'access' },
      env.accessTokenSecret,
      { expiresIn: '-1s' }
    );

    expect(() => verifyAccess(expired)).toThrow(
      expect.objectContaining({ status: 401, code: 'TOKEN_EXPIRED' })
    );
  });

  it('rejects a refresh token signed with the access secret', () => {
    const wrongSecret = jwt.sign(
      { sub: user._id, role: 'admin', tokenVersion: 2, type: 'refresh' },
      env.accessTokenSecret,
      { expiresIn: '1h' }
    );

    expect(() => verifyRefresh(wrongSecret)).toThrow(
      expect.objectContaining({ code: 'INVALID_TOKEN' })
    );
  });
});

describe('cookie helpers', () => {
  function fakeResponse() {
    return { cookie: vi.fn(), clearCookie: vi.fn() };
  }

  it('sets both cookies with httpOnly, SameSite=Lax, path, and age', () => {
    const res = fakeResponse();
    setAuthCookies(res, { accessToken: 'access', refreshToken: 'refresh' });

    expect(res.cookie).toHaveBeenCalledTimes(2);
    expect(res.cookie).toHaveBeenNthCalledWith(
      1,
      ACCESS_COOKIE_NAME,
      'access',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: expect.any(Number),
      })
    );
    expect(res.cookie).toHaveBeenNthCalledWith(
      2,
      REFRESH_COOKIE_NAME,
      'refresh',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: expect.any(Number),
      })
    );
  });

  it('clears both cookies with matching path', () => {
    const res = fakeResponse();
    clearAuthCookies(res);

    expect(res.clearCookie).toHaveBeenNthCalledWith(
      1,
      ACCESS_COOKIE_NAME,
      expect.objectContaining({ path: '/' })
    );
    expect(res.clearCookie).toHaveBeenNthCalledWith(
      2,
      REFRESH_COOKIE_NAME,
      expect.objectContaining({ path: '/' })
    );
  });
});
