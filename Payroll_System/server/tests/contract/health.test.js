import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';

describe('GET /api/health', () => {
  it('returns the success envelope', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { ok: true } });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('echoes a safe request id', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('x-request-id', 'req-123');

    expect(response.headers['x-request-id']).toBe('req-123');
  });
});
