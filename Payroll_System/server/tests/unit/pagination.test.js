import { describe, expect, it } from 'vitest';
import { buildMeta, parsePagination } from '../../src/shared/utils/pagination.js';

describe('pagination', () => {
  it('applies defaults', () => {
    expect(parsePagination()).toEqual({ page: 1, limit: 20, skip: 0 });
  });

  it('normalizes bad values and caps the limit', () => {
    expect(parsePagination({ page: '-2', limit: '500' })).toEqual({
      page: 1,
      limit: 100,
      skip: 0,
    });
    expect(parsePagination({ page: '3', limit: '10' })).toEqual({
      page: 3,
      limit: 10,
      skip: 20,
    });
  });

  it('builds list metadata', () => {
    expect(buildMeta(84, 2, 20)).toEqual({
      page: 2,
      limit: 20,
      total: 84,
      totalPages: 5,
    });
    expect(buildMeta(0, 1, 20).totalPages).toBe(0);
  });
});
