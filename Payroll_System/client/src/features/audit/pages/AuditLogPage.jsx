import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { JsonBlock } from '../../../components/common/JsonBlock/JsonBlock.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { formatDateTime } from '../../../utils/formatDate.js';
import { userApi } from '../../users/api/user.api.js';
import { auditApi } from '../api/audit.api.js';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../options.js';

export function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const actorId = searchParams.get('actorId') || '';
  const action = searchParams.get('action') || '';
  const entity = searchParams.get('entity') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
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

  const { data: users } = useResource(() => userApi.list({ limit: 100 }), []);

  const { data, meta, loading, error, reload } = useResource(
    () =>
      auditApi.list({
        actorId: actorId || undefined,
        action: action || undefined,
        entity: entity || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        limit: 20,
      }),
    [actorId, action, entity, from, to, page]
  );

  const rows = Array.isArray(data) ? data : [];
  const actorOptions = Array.isArray(users) ? users : [];
  const hasFilters = Boolean(actorId || action || entity || from || to);

  const columns = [
    {
      key: 'createdAt',
      header: 'Time',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => row.actor?.email ?? row.actor?.id ?? '—',
    },
    { key: 'action', header: 'Action' },
    { key: 'entity', header: 'Entity' },
    {
      key: 'entityId',
      header: 'Entity id',
      render: (row) => <code>{row.entityId ?? '—'}</code>,
    },
    {
      key: 'details',
      header: 'Before / after',
      render: (row) => (
        <div className="stack" style={{ gap: 6 }}>
          {row.before != null ? <JsonBlock label="Before" value={row.before} /> : null}
          {row.after != null ? <JsonBlock label="After" value={row.after} /> : null}
          {row.before == null && row.after == null ? (
            <span className="field__hint">No snapshot</span>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="stack">
      <PageHeader
        title="Audit log"
        description="An append-only trace of sensitive actions. Bank values are masked by the server."
      />

      <div className="toolbar">
        <Select
          label="Actor"
          value={actorId}
          onChange={(event) => updateParam({ actorId: event.target.value })}
        >
          <option value="">All actors</option>
          {actorOptions.map((user) => (
            <option key={user.id} value={user.id}>
              {user.email}
            </option>
          ))}
        </Select>
        <Select
          label="Action"
          value={action}
          onChange={(event) => updateParam({ action: event.target.value })}
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <Select
          label="Entity"
          value={entity}
          onChange={(event) => updateParam({ entity: event.target.value })}
        >
          <option value="">All entities</option>
          {AUDIT_ENTITIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <DatePicker
          label="From"
          value={from}
          onChange={(event) => updateParam({ from: event.target.value })}
        />
        <DatePicker
          label="To"
          value={to}
          onChange={(event) => updateParam({ to: event.target.value })}
        />
        {hasFilters ? (
          <Button variant="ghost" onClick={() => setSearchParams({})}>
            Clear filters
          </Button>
        ) : null}
      </div>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matching audit entries' : 'No audit entries yet'}
            description={
              hasFilters
                ? 'Try a wider date range or another action.'
                : 'Entries appear after role, salary, attendance, settings, or payroll changes.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={() => setSearchParams({})}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <Table columns={columns} rows={rows} caption="Audit log" />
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
