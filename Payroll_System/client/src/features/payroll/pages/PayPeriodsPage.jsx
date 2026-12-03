import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate, todayKey } from '../../../utils/formatDate.js';
import { errorMessage } from '../../../utils/formErrors.js';
import { payrollApi } from '../api/payroll.api.js';
import { CreatePayPeriodDialog } from '../components/CreatePayPeriodDialog.jsx';
import { PayPeriodTable } from '../components/PayPeriodTable.jsx';

export function PayPeriodsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState(null);
  const [closeError, setCloseError] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const currentYear = Number(todayKey().slice(0, 4));
  const year = Number(searchParams.get('year')) || currentYear;

  const { data, loading, error, reload } = useResource(
    () => payrollApi.listPeriods({ year }),
    [year, refreshKey]
  );

  const rows = Array.isArray(data) ? data : [];

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  async function closePeriod() {
    if (!closing) return;
    setClosingBusy(true);
    setCloseError('');
    try {
      await payrollApi.updatePeriod(closing.id, { status: 'closed' });
      toast.success('Pay period closed.');
      setClosing(null);
      refresh();
    } catch (requestError) {
      setCloseError(errorMessage(requestError));
    } finally {
      setClosingBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="Pay periods"
        description="The payroll calendar. Closing a period locks its inputs; a period with an unpaid run cannot close."
        action={<Button onClick={() => setCreating(true)}>New pay period</Button>}
      />

      <div className="toolbar">
        <Select
          label="Year"
          value={year}
          onChange={(event) => setSearchParams({ year: event.target.value })}
        >
          {[currentYear + 1, currentYear, currentYear - 1, currentYear - 2].map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={`No pay periods in ${year}`}
            description="Create the calendar before attendance and payroll runs can use it."
            action={
              <Button variant="secondary" onClick={() => setCreating(true)}>
                Create pay period
              </Button>
            }
          />
        ) : (
          <PayPeriodTable
            rows={rows}
            onClose={(period) => {
              setCloseError('');
              setClosing(period);
            }}
          />
        )}
      </QueryState>

      <CreatePayPeriodDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          toast.success('Pay period created.');
          refresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(closing)}
        title="Close this pay period?"
        description={closing ? `${closing.label} · ${formatDate(closing.startDate)} – ${formatDate(closing.endDate)}` : undefined}
        confirmLabel="Close period"
        variant="danger"
        loading={closingBusy}
        summary={
          <div className="stack">
            <p>
              Closing locks attendance, settings, and adjustments for these dates. Closed periods
              cannot be reopened.
            </p>
            {closeError ? (
              <p className="form-error" role="alert">
                {closeError}
              </p>
            ) : null}
          </div>
        }
        onConfirm={closePeriod}
        onClose={() => {
          if (!closingBusy) {
            setClosing(null);
            setCloseError('');
          }
        }}
      />
    </div>
  );
}
