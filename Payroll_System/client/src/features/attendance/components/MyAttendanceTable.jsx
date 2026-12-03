import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { formatDate } from '../../../utils/formatDate.js';
import { deriveAttendanceStatus } from '../../../utils/status.js';

const TONES = {
  approved: 'teal',
  pending: 'warning',
  rejected: 'danger',
  absent: 'muted',
};

function minutesLabel(minutes) {
  const value = Number(minutes) || 0;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export function MyAttendanceTable({ rows, readOnly, onEdit }) {
  const columns = [
    { key: 'date', header: 'Date', render: (row) => formatDate(row.date) },
    {
      key: 'times',
      header: 'Time in / out',
      render: (row) =>
        row.isAbsent ? 'Absent' : `${row.timeIn ?? '—'} – ${row.timeOut ?? '—'}`,
    },
    {
      key: 'minutesWorked',
      header: 'Worked',
      align: 'right',
      render: (row) => minutesLabel(row.minutesWorked),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const derived = deriveAttendanceStatus(row);
        return (
          <div className="stack" style={{ gap: 2 }}>
            <Badge tone={TONES[derived.key] ?? 'muted'}>{derived.label}</Badge>
            {derived.flags?.length ? (
              <span className="field__hint">{derived.flags.join(' · ')}</span>
            ) : null}
            {row.note ? <span className="field__hint">{row.note}</span> : null}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => {
        if (readOnly) return <span className="field__hint">Locked</span>;
        if (row.status !== 'pending') {
          return <span className="field__hint">Read-only</span>;
        }
        return (
          <Button size="sm" variant="ghost" onClick={() => onEdit(row)}>
            Edit
          </Button>
        );
      },
    },
  ];

  return <Table columns={columns} rows={rows} caption="My attendance" />;
}
