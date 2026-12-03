import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Checkbox } from '../../../components/ui/Checkbox/Checkbox.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { employeeApi } from '../../employees/api/employee.api.js';
import { useResource } from '../../../hooks/useResource.js';
import { monthStartKey, todayKey } from '../../../utils/formatDate.js';
import { attendanceApi } from '../api/attendance.api.js';
import { ApprovalDialog } from '../components/ApprovalDialog.jsx';
import { AttendanceForm } from '../components/AttendanceForm.jsx';
import { AttendanceTable } from '../components/AttendanceTable.jsx';

export function AttendanceReviewPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [action, setAction] = useState(null);
  const [formMode, setFormMode] = useState(null);
  const [formRecord, setFormRecord] = useState(null);
  const [lockMessage, setLockMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const range = searchParams.get('range') === '1';
  const date = searchParams.get('date') || todayKey();
  const from = searchParams.get('from') || monthStartKey();
  const to = searchParams.get('to') || todayKey();
  const status = searchParams.get('status') || '';
  const employeeId = searchParams.get('employeeId') || '';
  const page = Number(searchParams.get('page') || 1);

  function updateParam(patch) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' || value == null) next.delete(key);
      else next.set(key, String(value));
    }
    if (!Object.prototype.hasOwnProperty.call(patch, 'page')) next.delete('page');
    setSearchParams(next);
  }

  const { data: employees } = useResource(
    () => employeeApi.list({ limit: 100 }),
    []
  );

  const { data, meta, loading, error, reload } = useResource(
    () =>
      attendanceApi.list(
        range
          ? { from, to, employeeId: employeeId || undefined, status: status || undefined, page, limit: 20 }
          : { date, employeeId: employeeId || undefined, status: status || undefined, page, limit: 20 }
      ),
    [range, date, from, to, status, employeeId, page, refreshKey]
  );

  const rows = Array.isArray(data) ? data : [];
  const employeeOptions = Array.isArray(employees) ? employees : [];
  const hasFilters = Boolean(employeeId || status || range);
  const lockedCount = rows.filter((row) => row.locked).length;

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  async function submitForm(payload) {
    if (formMode === 'create') {
      await attendanceApi.create(payload);
      toast.success('Attendance added.');
    } else {
      await attendanceApi.override(formRecord.id, payload);
      toast.success('Attendance corrected.');
    }
    setFormMode(null);
    setFormRecord(null);
    refresh();
  }

  return (
    <div className="stack">
      <PageHeader
        title="Attendance"
        description="Review daily records, approve or reject them, and correct mistakes. No pay is computed here."
        action={
          <Button
            onClick={() => {
              setFormRecord(null);
              setFormMode('create');
            }}
          >
            Add attendance
          </Button>
        }
      />

      {lockMessage ? (
        <div className="callout callout--warning" role="status">
          {lockMessage} This period is read-only until the payroll run is reopened or the period
          is corrected through a later run.
        </div>
      ) : null}

      {!lockMessage && lockedCount > 0 ? (
        <div className="callout" role="status">
          {lockedCount} record{lockedCount === 1 ? '' : 's'} in this result are read-only because
          their pay period is closed or its payroll run is calculated or later.
        </div>
      ) : null}

      <div className="toolbar">
        <Checkbox
          label="Use a date range"
          checked={range}
          onChange={(event) =>
            updateParam({ range: event.target.checked ? '1' : '', date: '', from: '', to: '' })
          }
        />
        {range ? (
          <>
            <DatePicker
              label="From"
              value={from}
              onChange={(event) => updateParam({ from: event.target.value })}
            />
            <DatePicker
              label="To"
              value={to}
              onChange={(event) => updateParam({ to: event.target.value })}
            />
          </>
        ) : (
          <DatePicker
            label="Date"
            value={date}
            onChange={(event) => updateParam({ date: event.target.value })}
          />
        )}
        <Select
          label="Employee"
          value={employeeId}
          onChange={(event) => updateParam({ employeeId: event.target.value })}
        >
          <option value="">All employees</option>
          {employeeOptions.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.employeeNo} · {employee.firstName} {employee.lastName}
            </option>
          ))}
        </Select>
        <Select
          label="Status"
          value={status}
          onChange={(event) => updateParam({ status: event.target.value })}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </Select>
        {hasFilters ? (
          <Button
            variant="ghost"
            onClick={() => setSearchParams(range ? { range: '1' } : {})}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matching attendance' : 'No attendance for this day'}
            description={
              hasFilters
                ? 'Try another date, employee, or status.'
                : 'Add a record, or wait for employees to submit their attendance.'
            }
            action={
              hasFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => setSearchParams(range ? { range: '1' } : {})}
                >
                  Clear filters
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setFormRecord(null);
                    setFormMode('create');
                  }}
                >
                  Add attendance
                </Button>
              )
            }
          />
        ) : (
          <>
            <AttendanceTable
              rows={rows}
              readOnly={Boolean(lockMessage)}
              onApprove={(record) => setAction({ mode: 'approve', record })}
              onReject={(record) => setAction({ mode: 'reject', record })}
              onCorrect={(record) => {
                setFormRecord(record);
                setFormMode('edit');
              }}
            />
            <Pagination
              page={meta?.page ?? page}
              limit={meta?.limit ?? 20}
              total={meta?.total ?? rows.length}
              onPageChange={(nextPage) => updateParam({ page: nextPage })}
              disabled={loading}
            />
          </>
        )}
      </QueryState>

      <ApprovalDialog
        open={Boolean(action)}
        mode={action?.mode}
        record={action?.record}
        onClose={() => setAction(null)}
        onDone={() => {
          toast.success(
            action?.mode === 'approve' ? 'Attendance approved.' : 'Attendance rejected.'
          );
          refresh();
        }}
        onLocked={setLockMessage}
      />

      <AttendanceForm
        open={Boolean(formMode)}
        mode={formMode ?? 'create'}
        record={formRecord}
        employees={employeeOptions}
        onClose={() => {
          setFormMode(null);
          setFormRecord(null);
        }}
        onSubmit={submitForm}
      />
    </div>
  );
}
