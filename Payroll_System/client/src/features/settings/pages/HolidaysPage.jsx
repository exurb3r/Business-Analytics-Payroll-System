import { useState } from 'react';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate, todayKey } from '../../../utils/formatDate.js';
import { settingsApi } from '../api/settings.api.js';
import { DAY_TYPE_LABELS } from '../components/HolidayTable.jsx';

function yearOptions(currentYear) {
  return Array.from({ length: 5 }, (_, index) => currentYear - 2 + index);
}

export function HolidaysPage() {
  const currentYear = Number(todayKey().slice(0, 4));
  const [year, setYear] = useState(currentYear);

  const { data, loading, error, reload } = useResource(
    () => settingsApi.holidays(year),
    [year]
  );

  const rows = [...(data?.holidays ?? [])]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((holiday, index) => ({
      ...holiday,
      id: `${holiday.date}-${index}`,
    }));

  const columns = [
    { key: 'date', header: 'Date', render: (row) => formatDate(row.date) },
    { key: 'name', header: 'Holiday' },
    {
      key: 'dayType',
      header: 'Day type',
      render: (row) => (
        <Badge tone="teal">
          {DAY_TYPE_LABELS[row.dayType] ?? row.dayType}
        </Badge>
      ),
    },
    {
      key: 'dayMultiplier',
      header: 'Multiplier',
      align: 'right',
      render: (row) => `${row.dayMultiplier}×`,
    },
  ];

  return (
    <div className="stack">
      <PageHeader
        title="Holidays"
        description="The read-only holiday calendar from the same effective settings source payroll uses."
      />

      <div className="toolbar">
        <Select
          label="Year"
          value={year}
          onChange={(event) => setYear(Number(event.target.value))}
        >
          {yearOptions(currentYear).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={`No holidays for ${year}`}
            description="The effective holiday setting has no entries for this year. An administrator can add them in Settings."
          />
        ) : (
          <>
            <Table
              columns={columns}
              rows={rows}
              caption={`Holidays for ${year}`}
            />
            <p className="field__hint">
              {rows.length} {rows.length === 1 ? 'holiday' : 'holidays'} shown.
            </p>
          </>
        )}
      </QueryState>
    </div>
  );
}
