import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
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

export function AttendanceTable({ rows, readOnly, onApprove, onReject, onCorrect }) {
  const columns = [
    {
      key: 'employee',
      header: 'Employee',
      render: (row) =>
        row.employee ? `${row.employee.employeeNo} · ${row.employee.name}` : row.employeeId,
    },
    { key: 'date', header: 'Date' },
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
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => {
        if (readOnly) return 'Read-only';
        if (row.locked) {
          return (
            <span className="field__hint">
              Read-only — {row.lockedReason || 'this period is locked'}.
            </span>
          );
        }
        return (
          <div className="inline-actions">
            {row.status === 'pending' || row.status === 'rejected' ? (
              <Button size="sm" variant="secondary" onClick={() => onApprove(row)}>
                Approve
              </Button>
            ) : null}
            {row.status === 'pending' || row.status === 'approved' ? (
              <Button
                size="sm"
                variant="danger"
                onClick={() => onReject(row)}
              >
                Reject
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => onCorrect(row)}>
              Correct
            </Button>
          </div>
        );
      },
    },
  ];

  return <Table columns={columns} rows={rows} caption="Attendance records" />;
}
