const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Manila',
});
const DATE_KEY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Manila',
});

export function formatDate(value) {
  if (!value) return '—';
  if (typeof value === 'string' && DATE_KEY.test(value)) {
    return DATE_FORMAT.format(new Date(`${value}T00:00:00.000Z`));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMAT.format(date);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : DATE_TIME_FORMAT.format(date);
}

export function todayKey() {
  return DATE_KEY_FORMAT.format(new Date());
}

export function monthStartKey() {
  return `${todayKey().slice(0, 7)}-01`;
}

export function toDateInputValue(value) {
  if (!value) return '';
  if (typeof value === 'string' && DATE_KEY.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}
