import { useState } from 'react';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { errorMessage } from '../../../utils/formErrors.js';
import { monthStartKey, todayKey } from '../../../utils/formatDate.js';
import { attendanceApi } from '../api/attendance.api.js';
import { AttendanceSubmitForm } from '../components/AttendanceSubmitForm.jsx';
import { MyAttendanceTable } from '../components/MyAttendanceTable.jsx';

export function MyAttendancePage() {
  const toast = useToast();
  const [from, setFrom] = useState(monthStartKey);
  const [to, setTo] = useState(todayKey);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [lockMessage, setLockMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const { data, meta, loading, error, reload } = useResource(
    () => attendanceApi.listMine({ from, to, page, limit: 20 }),
    [from, to, page, refreshKey]
  );

  const rows = Array.isArray(data) ? data : [];
  const pendingDates = rows
    .filter((row) => row.status === 'pending')
    .map((row) => row.date);

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  async function submit(payload) {
    try {
      if (editing) {
        await attendanceApi.updateMine(editing.id, payload);
      } else {
        await attendanceApi.submitMine(payload);
      }
      toast.success(
        editing || pendingDates.includes(payload.date)
          ? 'Attendance entry updated.'
          : 'Attendance submitted.'
      );
      setFormOpen(false);
      setEditing(null);
      refresh();
    } catch (requestError) {
      if (
        requestError?.code === 'PAYROLL_LOCKED' ||
        requestError?.message?.includes('PERIOD_CLOSED')
      ) {
        setLockMessage(errorMessage(requestError));
        setFormOpen(false);
        setEditing(null);
      }
      throw requestError;
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="My attendance"
        description="Submit a day or correct a pending entry. Approved rows are read-only; payroll locks the period once calculated."
        action={
          <Button onClick={openCreate} disabled={Boolean(lockMessage)}>
            Submit attendance
          </Button>
        }
      />

      {lockMessage ? (
        <div className="callout callout--warning" role="status">
          {lockMessage} You can still view your entries, but changes are disabled.
        </div>
      ) : null}

      <div className="toolbar">
        <DatePicker
          label="From"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            setPage(1);
          }}
        />
        <DatePicker
          label="To"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title="No attendance in this range"
            description="Submit a day to start this month's record, or widen the date range."
            action={
              <Button
                variant="secondary"
                onClick={openCreate}
                disabled={Boolean(lockMessage)}
              >
                Submit attendance
              </Button>
            }
          />
        ) : (
          <>
            <MyAttendanceTable
              rows={rows}
              readOnly={Boolean(lockMessage)}
              onEdit={(record) => {
                setEditing(record);
                setFormOpen(true);
              }}
            />
            <Pagination
              page={meta?.page ?? page}
              limit={meta?.limit ?? 20}
              total={meta?.total ?? rows.length}
              onPageChange={setPage}
              disabled={loading}
            />
          </>
        )}
      </QueryState>

      <AttendanceSubmitForm
        open={formOpen}
        record={editing}
        pendingDates={pendingDates}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={submit}
      />
    </div>
  );
}
