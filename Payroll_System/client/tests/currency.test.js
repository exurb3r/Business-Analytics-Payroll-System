import { describe, expect, it } from 'vitest';
import { formatCurrency } from '../src/utils/formatCurrency.js';

describe('formatCurrency', () => {
  it('formats integer minor units as pesos', () => {
    expect(formatCurrency(123456)).toMatch(/1,234\.56/);
    expect(formatCurrency(0)).toMatch(/0\.00/);
  });

  it('falls back to zero for unusable input', () => {
    expect(formatCurrency(undefined)).toMatch(/0\.00/);
    expect(formatCurrency('not-a-number')).toMatch(/0\.00/);
  });
});
