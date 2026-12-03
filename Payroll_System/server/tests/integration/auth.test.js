import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';
import {
  DEFAULT_PASSWORD,
  cookieNamed,
  hasPasswordHash,
  loginAs,
  makeUser,
} from './authTestUtils.js';

beforeAll(async () => {
  await connectTestDb();
}, 180000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

const NEW_PASSWORD = 'replacement-1234';

describe('POST /api/auth/login', () => {
  it('sets httpOnly cookies and returns a safe user DTO', async () => {
    await makeUser({
      email: 'admin@example.com',
      role: ROLES.ADMIN,
      mustChangePassword: true,
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ADMIN@EXAMPLE.COM', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.headers['set-cookie'].join(';')).toContain('HttpOnly');
    expect(response.body.data.user).toMatchObject({
      email: 'admin@example.com',
      role: 'admin',
      mustChangePassword: true,
    });
    expect(hasPasswordHash(response.body)).toBe(false);
    expect(response.body.data.user).not.toHaveProperty('tokenVersion');
  });

  it('returns a generic 401 for a wrong password', async () => {
    await makeUser({ email: 'admin@example.com', role: ROLES.ADMIN });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  });

  it('rejects an inactive account', async () => {
    await makeUser({
      email: 'inactive@example.com',
      role: ROLES.USER,
      isActive: false,
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inactive@example.com', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/auth/refresh', () => {
  it('requires a refresh cookie', async () => {
    const response = await request(app).post('/api/auth/refresh');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rotates cookies and rejects the old refresh token', async () => {
    await makeUser({ email: 'admin@example.com', role: ROLES.ADMIN });
    const login = await loginAs(app, 'admin@example.com');
    const oldRefresh = cookieNamed(login.cookies, 'ba_refresh');

    const first = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', oldRefresh);

    expect(first.status).toBe(200);
    expect(first.headers['set-cookie'].join(';')).toContain('HttpOnly');

    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', oldRefresh);

    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REVOKED');
  });
});

describe('POST /api/auth/logout', () => {
  it('increments tokenVersion and invalidates the old access token', async () => {
    await makeUser({ email: 'admin@example.com', role: ROLES.ADMIN });
    const login = await loginAs(app, 'admin@example.com');
    const oldAccess = cookieNamed(login.cookies, 'ba_access');

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', login.cookieHeader);

    expect(logout.status).toBe(200);
    expect(logout.headers['set-cookie'].join(';')).toContain('ba_access=;');

    const after = await request(app)
      .get('/api/users/me')
      .set('Cookie', oldAccess);

    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('TOKEN_REVOKED');
  });
});

describe('PATCH /api/users/me/password', () => {
  it('requires the current password, revokes the session, and accepts the new one', async () => {
    await makeUser({ email: 'admin@example.com', role: ROLES.ADMIN });
    const login = await loginAs(app, 'admin@example.com');
    const oldAccess = cookieNamed(login.cookies, 'ba_access');

    const wrong = await request(app)
      .patch('/api/users/me/password')
      .set('Cookie', login.cookieHeader)
      .send({ currentPassword: 'not-the-password', newPassword: NEW_PASSWORD });

    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');

    const changed = await request(app)
      .patch('/api/users/me/password')
      .set('Cookie', login.cookieHeader)
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: NEW_PASSWORD });

    expect(changed.status).toBe(200);

    const oldSession = await request(app)
      .get('/api/users/me')
      .set('Cookie', oldAccess);
    expect(oldSession.status).toBe(401);

    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: DEFAULT_PASSWORD });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: NEW_PASSWORD });
    expect(newLogin.status).toBe(200);
  }, 15_000);
});

describe('signup', () => {
  it('does not exist', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'new@example.com', password: NEW_PASSWORD });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});

describe('current user', () => {
  it('restores the session after refresh', async () => {
    await makeUser({ email: 'admin@example.com', role: ROLES.ADMIN });
    const login = await loginAs(app, 'admin@example.com');

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieNamed(login.cookies, 'ba_refresh'), );

    expect(refreshed.status).toBe(200);
    const newCookies = refreshed.headers['set-cookie']
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    const me = await request(app).get('/api/users/me').set('Cookie', newCookies);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('admin@example.com');
  });
});
