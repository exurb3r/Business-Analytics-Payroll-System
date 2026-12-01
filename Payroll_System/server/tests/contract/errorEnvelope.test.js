import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/shared/errors/AppError.js';
import { errorHandler } from '../../src/middleware/error.js';
import { notFound } from '../../src/middleware/notFound.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.post('/echo', (req, res) => res.json({ success: true, data: req.body }));
  app.get('/conflict', () => {
    throw new AppError(409, 'DUPLICATE', 'A record already exists');
  });
  app.get('/boom', () => {
    throw new Error('secret internal detail');
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('error envelope', () => {
  it('maps an AppError to its status and code', async () => {
    const response = await request(buildApp()).get('/conflict');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'DUPLICATE', message: 'A record already exists' },
    });
  });

  it('maps invalid JSON to 400', async () => {
    const response = await request(buildApp())
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });

  it('hides unknown error details outside development', async () => {
    const response = await request(buildApp()).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).toBe('Unexpected error');
    expect(JSON.stringify(response.body)).not.toContain('secret internal detail');
    expect(response.body.error).not.toHaveProperty('stack');
  });
});
