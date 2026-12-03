import { Button } from '../../../components/ui/Button/Button.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { formatDateTime } from '../../../utils/formatDate.js';

export function UserTable({ rows, onRole, onStatus, busyId }) {
  const columns = [
    { key: 'email', header: 'Email' },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <StatusBadge status={row.role} />,
    },
    {
      key: 'isActive',
      header: 'Account',
      render: (row) => (
        <StatusBadge status={row.isActive ? 'active' : 'inactive'} />
      ),
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="row-actions">
          <Button
            size="sm"
            variant="ghost"
            disabled={busyId === row.id}
            onClick={() => onRole(row)}
          >
            Change role
          </Button>
          <Button
            size="sm"
            variant={row.isActive ? 'ghost' : 'secondary'}
            disabled={busyId === row.id}
            onClick={() => onStatus(row)}
          >
            {row.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return <Table columns={columns} rows={rows} caption="User accounts" />;
}
