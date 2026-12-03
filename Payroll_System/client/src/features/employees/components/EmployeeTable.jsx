import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';

export function EmployeeTable({ rows }) {
  const columns = [
    { key: 'employeeNo', header: 'No.' },
    {
      key: 'name',
      header: 'Name',
      render: (row) => (
        <Link to={ROUTES.admin.employeeDetails(row.id)}>
          {[row.firstName, row.middleName, row.lastName].filter(Boolean).join(' ')}
        </Link>
      ),
    },
    { key: 'department', header: 'Department' },
    { key: 'position', header: 'Position' },
    { key: 'payType', header: 'Pay type' },
    {
      key: 'baseRateMinor',
      header: 'Base rate',
      align: 'right',
      render: (row) => <CurrencyText minor={row.baseRateMinor} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return <Table columns={columns} rows={rows} caption="Employees" />;
}
