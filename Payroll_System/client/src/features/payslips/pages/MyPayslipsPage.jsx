import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { payslipApi } from '../api/payslip.api.js';

export function MyPayslipsPage() {
  const [page, setPage] = useState(1);

  const { data, meta, loading, error, reload } = useResource(
    () => payslipApi.listMine({ page, limit: 20 }),
    [page]
  );

  const rows = Array.isArray(data) ? data : [];

  const columns = [
    {
      key: 'period',
      header: 'Period',
      render: (row) => (
        <div className="stack" style={{ gap: 2 }}>
          <Link to={ROUTES.payslipDetails(row.id)}>{row.period?.label || '—'}</Link>
          {row.period?.startDate ? (
            <span className="field__hint">
              {formatDate(row.period.startDate)} – {formatDate(row.period.endDate)}
            </span>
          ) : null}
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
        title="My payslips"
        description="Your pay history, newest first. Amounts are snapshots from the payroll run."
      />

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title="No payslips yet"
            description="Your payslip appears here after payroll calculates a run that includes you."
            action={
              <Link className="btn btn--secondary" to={ROUTES.attendance}>
                Submit attendance
              </Link>
            }
          />
        ) : (
          <>
            <Table columns={columns} rows={rows} caption="My payslips" />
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
    </div>
  );
}
