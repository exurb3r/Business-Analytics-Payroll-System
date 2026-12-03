import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { payrollApi } from '../api/payroll.api.js';
import { CreateRunDialog } from '../components/CreateRunDialog.jsx';
import { PayrollRunTable } from '../components/PayrollRunTable.jsx';

export function PayrollRunsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const { data, meta, loading, error, reload } = useResource(
    () => payrollApi.listRuns({ page, limit: 20 }),
    [page, refreshKey]
  );

  const { data: periods } = useResource(
    () => payrollApi.listPeriods({}),
    [refreshKey]
  );
  const { data: allRuns } = useResource(
    () => payrollApi.listRuns({ limit: 100 }),
    [refreshKey]
  );

  const rows = Array.isArray(data) ? data : [];
  const periodRows = Array.isArray(periods) ? periods : [];
  const usedPeriodIds = new Set(
    (Array.isArray(allRuns) ? allRuns : []).map((run) => String(run.periodId))
  );
  const availablePeriods = periodRows.filter(
    (period) => period.status === 'open' && !usedPeriodIds.has(String(period.id))
  );

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  return (
    <div className="stack">
      <PageHeader
        title="Payroll runs"
        description="Every total here is computed by the server. Open a run to calculate, approve, or mark it paid."
        action={
          periodRows.length > 0 ? (
            <Button onClick={() => setCreating(true)}>Create run</Button>
          ) : null
        }
      />

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title="No payroll runs yet"
            description={
              periodRows.length === 0
                ? 'Create a pay period first, then start a run for it.'
                : 'Create a run for an open pay period, then calculate it.'
            }
            action={
              periodRows.length === 0 ? (
                <Link className="btn btn--primary" to={ROUTES.admin.payPeriods}>
                  Go to pay periods
                </Link>
              ) : (
                <Button variant="secondary" onClick={() => setCreating(true)}>
                  Create the first run
                </Button>
              )
            }
          />
        ) : (
          <>
            <PayrollRunTable rows={rows} />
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

      <CreateRunDialog
        open={creating}
        periods={availablePeriods}
        onClose={() => setCreating(false)}
        onCreated={(run) => {
          toast.success('Payroll run created.');
          refresh();
          navigate(ROUTES.admin.runDetails(run.id));
        }}
      />
    </div>
  );
}
