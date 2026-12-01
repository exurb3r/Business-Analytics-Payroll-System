const LABELS = {
  draft: 'Draft',
  calculated: 'Calculated',
  approved: 'Approved',
  paid: 'Paid',
};

export function RunStatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  return (
    <span className={`badge badge-${key}`}>
      {LABELS[key] || status || 'Unknown'}
    </span>
  );
}
