import { Table } from '../../../components/ui/Table/Table.jsx';
import { formatDate } from '../../../utils/formatDate.js';
import { Badge } from '../../../components/ui/Badge/Badge.jsx';

export const DAY_TYPE_LABELS = Object.freeze({
  regular_holiday: 'Regular holiday',
  special_non_working: 'Special non-working',
  special_working: 'Special working',
  rest_day: 'Rest day',
  regular: 'Regular',
});

export function HolidayTable({ holidays = [] }) {
  const rows = [...holidays]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((holiday, index) => ({ ...holiday, id: `${holiday.date}-${index}` }));

  const columns = [
    { key: 'date', header: 'Date', render: (row) => formatDate(row.date) },
    { key: 'name', header: 'Holiday' },
    {
      key: 'dayType',
      header: 'Day type',
      render: (row) => (
        <Badge tone="teal">{DAY_TYPE_LABELS[row.dayType] ?? row.dayType}</Badge>
      ),
    },
  ];

  if (rows.length === 0) {
    return (
      <p className="empty-inline">
        No holidays in the effective setting. Edit the holidays key to add one.
      </p>
    );
  }

  return <Table columns={columns} rows={rows} caption="Holidays" />;
}
