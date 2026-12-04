import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';

export function PayslipTable({ rows }) {
  const columns = [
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
      key: 'warnings',
      header: 'Warnings',
      render: (row) =>
        row.warnings?.length ? (
          <Badge tone="warning">{row.warnings.length}</Badge>
        ) : (
          <span className="field__hint">None</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      render: (row) => <Link to={ROUTES.payslipDetails(row.id)}>View</Link>,
    },
  ];

  return <Table columns={columns} rows={rows} caption="Payslips in this run" />;
}
