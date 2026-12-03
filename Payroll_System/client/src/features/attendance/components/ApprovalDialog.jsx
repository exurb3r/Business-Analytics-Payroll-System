import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { Textarea } from '../../../components/ui/Textarea/Textarea.jsx';
import { errorMessage, firstError } from '../../../utils/formErrors.js';
import { attendanceApi } from '../api/attendance.api.js';

const TITLES = {
  approve: 'Approve attendance?',
  reject: 'Reject attendance?',
};

export function ApprovalDialog({ open, mode, record, onClose, onDone, onLocked }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setNote('');
    setError('');
  }, [open, mode, record?.id]);

  function locked(message) {
    onLocked?.(message);
  }

  async function confirm() {
    if (!record) return;
    if (mode === 'reject' && note.trim() === '') {
      setError('A rejection note is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (mode === 'approve') {
        await attendanceApi.approve(record.id);
      } else {
        await attendanceApi.reject(record.id, note.trim());
      }
      onDone?.();
      onClose();
    } catch (requestError) {
      if (
        requestError?.code === 'PAYROLL_LOCKED' ||
        requestError?.message?.includes('PERIOD_CLOSED')
      ) {
        locked(errorMessage(requestError));
        onClose();
      } else {
        setError(firstError(requestError));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      title={TITLES[mode] ?? 'Review attendance'}
      description={
        record
          ? `${record.employee?.name ?? record.employeeId} · ${record.date}`
          : undefined
      }
      confirmLabel={mode === 'approve' ? 'Approve' : 'Reject'}
      variant={mode === 'approve' ? 'primary' : 'danger'}
      loading={loading}
      summary={
        <div className="stack">
          {mode === 'reject' ? (
            <Textarea
              label="Rejection note"
              hint="Required. The employee sees this note."
              value={note}
              onChange={(event) => setNote(event.target.value)}
              error={error && note.trim() === '' ? error : undefined}
              required
            />
          ) : (
            <p>
              The approved record becomes an input to payroll. Calculated periods cannot be
              changed.
            </p>
          )}
          {error && !(mode === 'reject' && note.trim() === '') ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      }
      onConfirm={confirm}
      onClose={() => {
        if (!loading) onClose();
      }}
    />
  );
}
