import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';
import { formatDate, formatDateTime } from '../../../utils/formatDate.js';
import { RunStatusBadge } from './RunStatusBadge.jsx';

export function PayrollRunTable({ rows }) {
  const columns = [
    {
      key: 'period',
      header: 'Period',
      render: (row) => (
        <div className="stack" style={{ gap: 2 }}>
          <Link to={ROUTES.admin.runDetails(row.id)}>{row.period?.label ?? 'Period'}</Link>
          {row.period ? (
            <span className="field__hint">
              {formatDate(row.period.startDate)} – {formatDate(row.period.endDate)}
            </span>
          ) : null}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (row) => <RunStatusBadge status={row.status} /> },
    {
      key: 'employeeCount',
      header: 'Employees',
      align: 'right',
      render: (row) => row.totals?.employeeCount ?? 0,
    },
    {
      key: 'grossMinor',
      header: 'Gross',
      align: 'right',
      render: (row) => <CurrencyText minor={row.totals?.grossMinor ?? 0} />,
    },
    {
      key: 'deductionsMinor',
      header: 'Deductions',
      align: 'right',
      render: (row) => <CurrencyText minor={row.totals?.deductionsMinor ?? 0} />,
    },
    {
      key: 'netMinor',
      header: 'Net',
      align: 'right',
      render: (row) => <CurrencyText minor={row.totals?.netMinor ?? 0} />,
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'approvedAt',
      header: 'Approved',
      render: (row) => (row.approvedAt ? formatDateTime(row.approvedAt) : '—'),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => <Link to={ROUTES.admin.runDetails(row.id)}>Open</Link>,
    },
  ];

  return <Table columns={columns} rows={rows} caption="Payroll runs" />;
}
