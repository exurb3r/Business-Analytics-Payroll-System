const formatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

export function formatCurrency(minor = 0) {
  const value = Number(minor);
  return formatter.format(Number.isFinite(value) ? value / 100 : 0);
}
