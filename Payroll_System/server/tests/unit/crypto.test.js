import { describe, expect, it } from 'vitest';
import { decryptString, encryptString, maskLast4 } from '../../src/shared/utils/crypto.js';

describe('field encryption', () => {
  it('round-trips a value', () => {
    const value = '1234567890123456';
    const encrypted = encryptString(value);
    expect(encrypted).toMatch(/^v1:/);
    expect(encrypted).not.toContain(value);
    expect(decryptString(encrypted)).toBe(value);
  });

  it('uses a fresh IV for each encryption', () => {
    expect(encryptString('same')).not.toBe(encryptString('same'));
  });

  it('rejects tampered ciphertext', () => {
    const encrypted = encryptString('1234567890123456');
    const parts = encrypted.split(':');
    const data = Buffer.from(parts[3], 'base64');
    data[0] ^= 0xff;
    parts[3] = data.toString('base64');
    expect(() => decryptString(parts.join(':'))).toThrow();
  });

  it('rejects malformed payloads', () => {
    expect(() => decryptString('nope')).toThrow(/unsupported format/);
  });

  it('masks everything but the last four digits', () => {
    expect(maskLast4('1234-5678-9012-3456')).toBe('•••• 3456');
    expect(maskLast4('12')).toBe('••••');
  });
});
