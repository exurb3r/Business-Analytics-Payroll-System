import { describe, expect, it } from 'vitest';
import {
  assertMinor,
  clampNumber,
  fromMinor,
  roundMinor,
  toMinor,
} from '../../src/shared/utils/money.js';

describe('money helpers', () => {
  it('parses pesos with separators and a currency symbol', () => {
    expect(toMinor('1,234.56')).toBe(123456);
    expect(toMinor('₱1,234.56')).toBe(123456);
    expect(toMinor('0.05')).toBe(5);
    expect(toMinor(12.34)).toBe(1234);
  });

  it('rejects malformed money values', () => {
    expect(() => toMinor('12.345')).toThrow(/Invalid money value/);
    expect(() => toMinor('abc')).toThrow(/Invalid money value/);
    expect(() => toMinor(Number.NaN)).toThrow(/Invalid money value/);
  });

  it('renders minor units as a two-decimal string', () => {
    expect(fromMinor(123456)).toBe('1234.56');
    expect(fromMinor(0)).toBe('0.00');
  });

  it('requires integer minor units', () => {
    expect(assertMinor(0)).toBe(0);
    expect(assertMinor(500, 'amount', { allowZero: false })).toBe(500);
    expect(() => assertMinor(1.5)).toThrow(/integer minor unit/);
    expect(() => assertMinor(-1)).toThrow(/integer minor unit/);
    expect(() => assertMinor(0, 'amount', { allowZero: false })).toThrow(/positive/);
    expect(() => fromMinor(1.5)).toThrow(/integer minor unit/);
  });

  it('rounds half-cent lines up and clamps values', () => {
    expect(roundMinor(1.4)).toBe(1);
    expect(roundMinor(1.5)).toBe(2);
    expect(roundMinor(312.5)).toBe(313);
    expect(roundMinor(313.5)).toBe(314);
    expect(clampNumber(5, 0, 3)).toBe(3);
    expect(clampNumber(-1, 0, 3)).toBe(0);
  });
});
