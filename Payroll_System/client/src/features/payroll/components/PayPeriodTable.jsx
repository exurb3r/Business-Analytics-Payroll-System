import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { formatDate } from '../../../utils/formatDate.js';

export function PayPeriodTable({ rows, onClose }) {
  const columns = [
    { key: 'label', header: 'Period' },
    { key: 'startDate', header: 'Starts', render: (row) => formatDate(row.startDate) },
    { key: 'endDate', header: 'Ends', render: (row) => formatDate(row.endDate) },
    { key: 'payDate', header: 'Pay date', render: (row) => formatDate(row.payDate) },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) =>
        row.status === 'open' ? (
          <Button size="sm" variant="ghost" onClick={() => onClose(row)}>
            Close period
          </Button>
        ) : (
          'Closed'
        ),
    },
  ];

  return <Table columns={columns} rows={rows} caption="Pay periods" />;
}
