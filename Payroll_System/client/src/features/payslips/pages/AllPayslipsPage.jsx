import { Link, useSearchParams } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { employeeApi } from '../../employees/api/employee.api.js';
import { payrollApi } from '../../payroll/api/payroll.api.js';
import { payslipApi } from '../api/payslip.api.js';

export function AllPayslipsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const runId = searchParams.get('runId') || '';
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

  const { data: runs } = useResource(
    () => payrollApi.listRuns({ limit: 100 }),
    []
  );
  const { data: employees } = useResource(
    () => employeeApi.list({ limit: 100 }),
    []
  );

  const { data, meta, loading, error, reload } = useResource(
    () =>
      payslipApi.list({
        runId: runId || undefined,
        employeeId: employeeId || undefined,
        page,
        limit: 20,
      }),
    [runId, employeeId, page]
  );

  const rows = Array.isArray(data) ? data : [];
  const runOptions = Array.isArray(runs) ? runs : [];
  const employeeOptions = Array.isArray(employees) ? employees : [];
  const hasFilters = Boolean(runId || employeeId);

  const columns = [
    {
      key: 'period',
      header: 'Period',
      render: (row) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{row.period?.label || '—'}</span>
          {row.period?.startDate ? (
            <span className="field__hint">
              {formatDate(row.period.startDate)} – {formatDate(row.period.endDate)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'employee',
      header: 'Employee',
      render: (row) => (
        <div className="stack" style={{ gap: 2 }}>
          <Link to={ROUTES.payslipDetails(row.id)}>{row.employee?.name || 'Employee'}</Link>
          <span className="field__hint">{row.employee?.employeeNo}</span>
        </div>
      ),
    },
    {
      key: 'grossMinor',
      header: 'Gross',
      align: 'right',
      render: (row) => <CurrencyText minor={row.grossMinor} />,
    },
    {
      key: 'deductionsMinor',
      header: 'Deductions',
      align: 'right',
      render: (row) => <CurrencyText minor={row.deductionsMinor} />,
    },
    {
      key: 'netMinor',
      header: 'Net',
      align: 'right',
      render: (row) => <CurrencyText minor={row.netMinor} />,
    },
    {
      key: 'runStatus',
      header: 'Status',
      render: (row) => <StatusBadge status={row.runStatus} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      render: (row) => <Link to={ROUTES.payslipDetails(row.id)}>View</Link>,
    },
  ];

  return (
    <div className="stack">
      <PageHeader
        title="Payslips"
        description="A read-only view of every payslip across runs and employees. Amounts are server values."
      />

      <div className="toolbar">
        <Select
          label="Run"
          value={runId}
          onChange={(event) => updateParam({ runId: event.target.value })}
        >
          <option value="">All runs</option>
          {runOptions.map((run) => (
            <option key={run.id} value={run.id}>
              {run.period?.label ?? run.id} · {run.status}
            </option>
          ))}
        </Select>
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
        {hasFilters ? (
          <Button variant="ghost" onClick={() => setSearchParams({})}>
            Clear filters
          </Button>
        ) : null}
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matching payslips' : 'No payslips yet'}
            description={
              hasFilters
                ? 'Try another run or employee.'
                : 'Payslips appear after a payroll run is calculated.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={() => setSearchParams({})}>
                  Clear filters
                </Button>
              ) : (
                <Link className="btn btn--secondary" to={ROUTES.admin.payroll}>
                  Go to payroll runs
                </Link>
              )
            }
          />
        ) : (
          <>
            <Table columns={columns} rows={rows} caption="All payslips" />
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
    </div>
  );
}
