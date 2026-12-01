import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../../src/middleware/error.js';
import { originCheck } from '../../src/middleware/originCheck.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(originCheck);
  app.post('/mutate', (req, res) => res.json({ success: true, data: { ok: true } }));
  app.use(errorHandler);
  return app;
}

describe('origin check', () => {
  it('allows an allowed origin', async () => {
    const response = await request(buildApp())
      .post('/mutate')
      .set('Origin', 'http://localhost:5173');

    expect(response.status).toBe(200);
  });

  it('allows non-browser clients without an Origin header', async () => {
    const response = await request(buildApp()).post('/mutate');
    expect(response.status).toBe(200);
  });

  it('rejects an unknown origin', async () => {
    const response = await request(buildApp())
      .post('/mutate')
      .set('Origin', 'https://evil.example');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });
});
