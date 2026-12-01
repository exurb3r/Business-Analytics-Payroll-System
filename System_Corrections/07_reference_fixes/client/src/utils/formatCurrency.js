const currencyFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

// minor = integer centavos. Never pass a peso float here.
export function formatCurrency(minor) {
  return currencyFormatter.format(Number(minor || 0) / 100);
}

export function formatPeriod(period) {
  if (!period) return '';
  if (period.label) return period.label;

  const start = period.startDate ? new Date(period.startDate) : null;
  if (!start || Number.isNaN(start.getTime())) return '';
  return start.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}
