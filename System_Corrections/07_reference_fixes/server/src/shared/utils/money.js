// Money is stored and transported as integer minor units (centavos).
// Never store a float. Round each line, then sum lines.

export function roundMinor(value) {
  return Math.round(value);
}

export function toMinor(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new Error('Invalid money value');
    return roundMinor(input * 100);
  }

  const normalized = String(input).replace(/[₱,\s]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Invalid money value');
  }
  return roundMinor(Number(normalized) * 100);
}

export function fromMinor(minor) {
  if (!Number.isSafeInteger(minor)) throw new Error('Money must be an integer minor unit');
  return (minor / 100).toFixed(2);
}

export function assertMinor(value, field = 'amount', { allowZero = true } = {}) {
  if (!Number.isSafeInteger(value) || value < 0 || (!allowZero && value === 0)) {
    throw new Error(`${field} must be a ${allowZero ? 'non-negative' : 'positive'} integer minor unit`);
  }
  return value;
}

export function clampNumber(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function formatMinor(minor, currency = 'PHP') {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
  }).format(Number(minor || 0) / 100);
}
