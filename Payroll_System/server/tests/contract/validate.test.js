import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../../src/middleware/error.js';
import { notFound } from '../../src/middleware/notFound.js';
import { validate } from '../../src/middleware/validate.js';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/items',
    validate({
      body: z
        .object({
          name: z.string().min(2),
          amountMinor: z.number().int().nonnegative(),
        })
        .strict(),
      query: z.object({ page: z.coerce.number().int().min(1) }).strict(),
    }),
    (req, res) => {
      res.json({ success: true, data: { body: req.validated.body, page: req.validated.query.page } });
    }
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('validate middleware', () => {
  it('exposes parsed body and query on req.validated', async () => {
    const response = await request(buildApp())
      .post('/items?page=2')
      .send({ name: 'Salary', amountMinor: 0 });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      body: { name: 'Salary', amountMinor: 0 },
      page: 2,
    });
  });

  it('returns 422 details for invalid fields', async () => {
    const response = await request(buildApp())
      .post('/items?page=0')
      .send({ name: 'x', amountMinor: 1.5 });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const fields = response.body.error.details.map((detail) => detail.field);
    expect(fields).toContain('name');
    expect(fields).toContain('amountMinor');
    expect(fields).toContain('page');
  });

  it('rejects unknown body fields', async () => {
    const response = await request(buildApp())
      .post('/items')
      .send({ name: 'Salary', amountMinor: 1, role: 'admin' });

    expect(response.status).toBe(422);
    expect(response.body.error.details[0].field).toBe('role');
  });
});
