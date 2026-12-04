import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { errorMessage } from '../../../utils/formErrors.js';
import { formatDate, formatDateTime } from '../../../utils/formatDate.js';
import { payrollApi } from '../api/payroll.api.js';
import { ApproveRunDialog } from '../components/ApproveRunDialog.jsx';
import { PayslipTable } from '../components/PayslipTable.jsx';
import { RunActionBar } from '../components/RunActionBar.jsx';
import { RunStatusBadge } from '../components/RunStatusBadge.jsx';
import { RunTotalsCard } from '../components/RunTotalsCard.jsx';

export function RunDetailsPage() {
  const { runId } = useParams();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const { data: run, loading, error, reload } = useResource(
    () => payrollApi.getRun(runId),
    [runId, refreshKey]
  );

  const {
    data: payslips,
    meta,
    loading: slipsLoading,
    error: slipsError,
    reload: reloadSlips,
  } = useResource(
    () => payrollApi.listRunPayslips(runId, { page, limit: 20 }),
    [runId, page, refreshKey]
  );

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  async function calculate() {
    setBusy(true);
    setActionError('');
    try {
      await payrollApi.calculateRun(runId);
      toast.success('Payroll calculated.');
      refresh();
    } catch (requestError) {
      setActionError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!confirm) return;
    setBusy(true);
    setConfirmError('');
    try {
      if (confirm === 'approve') {
        await payrollApi.approveRun(runId);
        toast.success('Payroll run approved.');
      } else {
        await payrollApi.payRun(runId);
        toast.success('Payroll run marked paid.');
      }
      setConfirm(null);
      refresh();
    } catch (requestError) {
      setConfirmError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="stack">
        <PageHeader title="Payroll run" />
        <QueryState loading error={null} />
      </div>
    );
  }

  if (error?.status === 404) {
    return (
      <div className="stack">
        <PageHeader title="Payroll run" />
        <EmptyState
          title="Payroll run not found"
          description="The run does not exist, or it was removed with its pay period."
          action={
            <Link className="btn btn--secondary" to={ROUTES.admin.payroll}>
              Back to payroll runs
            </Link>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="stack">
        <PageHeader title="Payroll run" />
        <QueryState loading={false} error={error} onRetry={reload} />
      </div>
    );
  }

  const rows = Array.isArray(payslips) ? payslips : [];

  return (
    <div className="stack">
      <Link to={ROUTES.admin.payroll}>← All payroll runs</Link>

      <PageHeader
        title={run?.period?.label ?? 'Payroll run'}
        description={
          run?.period
            ? `${formatDate(run.period.startDate)} – ${formatDate(run.period.endDate)} · pay date ${formatDate(run.period.payDate)}`
            : undefined
        }
        action={<RunStatusBadge status={run?.status} />}
      />

      {actionError ? (
        <div className="form-error" role="alert">
          {actionError}
        </div>
      ) : null}

      <RunTotalsCard totals={run?.totals} />

      <div className="inline-actions">
        <RunActionBar
          status={run?.status}
          busy={busy}
          onCalculate={calculate}
          onApprove={() => {
            setConfirmError('');
            setConfirm('approve');
          }}
          onPay={() => {
            setConfirmError('');
            setConfirm('pay');
          }}
        />
        <ButtonSpacer />
        {run?.warningsCount > 0 ? (
          <Badge tone="warning">{run.warningsCount} payslip warnings</Badge>
        ) : (
          <span className="field__hint">No payslip warnings.</span>
        )}
      </div>

      {run?.status === 'calculated' || run?.status === 'approved' ? (
        <p className="callout">
          This run is locked. Attendance, settings, and adjustments for the period cannot change;
          corrections belong to a later period.
        </p>
      ) : null}

      <section className="card detail-section">
        <div className="inline-actions">
          <h2>Payslips</h2>
          <span className="field__hint">
            Created {formatDateTime(run?.createdAt)}
            {run?.approvedAt ? ` · approved ${formatDateTime(run.approvedAt)}` : ''}
            {run?.paidAt ? ` · paid ${formatDateTime(run.paidAt)}` : ''}
          </span>
        </div>

        <QueryState loading={slipsLoading} error={slipsError} onRetry={reloadSlips}>
          {rows.length === 0 ? (
            <EmptyState
              title={run?.status === 'draft' ? 'Not calculated yet' : 'No payslips'}
              description={
                run?.status === 'draft'
                  ? 'Calculate the run to generate payslips from approved attendance.'
                  : 'This run has no payslips. Recalculate if attendance was approved after it was created.'
              }
            />
          ) : (
            <>
              <PayslipTable rows={rows} />
              <Pagination
                page={meta?.page ?? page}
                limit={meta?.limit ?? 20}
                total={meta?.total ?? rows.length}
                onPageChange={setPage}
                disabled={slipsLoading}
              />
            </>
          )}
        </QueryState>
      </section>

      <ApproveRunDialog
        open={Boolean(confirm)}
        mode={confirm}
        run={run}
        loading={busy}
        error={confirmError}
        onConfirm={confirmAction}
        onClose={() => {
          setConfirm(null);
          setConfirmError('');
        }}
      />
    </div>
  );
}

function ButtonSpacer() {
  return <span style={{ flex: 1 }} />;
}
