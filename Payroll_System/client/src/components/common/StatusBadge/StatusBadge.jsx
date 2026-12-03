import { Badge } from '../../ui/Badge/Badge.jsx';

const TONES = {
  admin: 'ink',
  user: 'muted',
  active: 'teal',
  open: 'teal',
  approved: 'teal',
  paid: 'ink',
  calculated: 'warning',
  pending: 'warning',
  inactive: 'muted',
  closed: 'muted',
  draft: 'muted',
  terminated: 'danger',
  rejected: 'danger',
};

export function StatusBadge({ status }) {
  if (!status) return <Badge tone="muted">—</Badge>;
  return <Badge tone={TONES[status] ?? 'muted'}>{status}</Badge>;
}
