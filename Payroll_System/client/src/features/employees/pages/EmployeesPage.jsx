import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue.js';
import { useResource } from '../../../hooks/useResource.js';
import { employeeApi } from '../api/employee.api.js';
import { EmployeeTable } from '../components/EmployeeTable.jsx';

export function EmployeesPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, meta, loading, error, reload } = useResource(
    () =>
      employeeApi.list({
        page,
        limit: 20,
        q: debouncedSearch || undefined,
        status: status || undefined,
      }),
    [page, debouncedSearch, status]
  );

  const rows = Array.isArray(data) ? data : [];
  const hasFilters = Boolean(debouncedSearch || status);

  return (
    <div className="stack">
      <PageHeader
        title="Employees"
        description="Employee records, pay rates, and schedules. Bank details stay hidden."
        action={
          <Link className="btn btn--primary" to={ROUTES.admin.employeeNew}>
            New employee
          </Link>
        }
      />

      <div className="toolbar">
        <Input
          label="Search"
          placeholder="Employee number or name"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="terminated">Terminated</option>
        </Select>
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matching employees' : 'No employees yet'}
            description={
              hasFilters
                ? 'Try a different search or status.'
                : 'Create the first employee to start attendance and payroll.'
            }
            action={
              hasFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setStatus('');
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Link className="btn btn--secondary" to={ROUTES.admin.employeeNew}>
                  Create employee
                </Link>
              )
            }
          />
        ) : (
          <>
            <EmployeeTable rows={rows} />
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
