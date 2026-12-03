import { useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Pagination } from '../../../components/ui/Pagination/Pagination.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue.js';
import { useResource } from '../../../hooks/useResource.js';
import { errorMessage, firstError } from '../../../utils/formErrors.js';
import { userApi } from '../api/user.api.js';
import { CreateUserDialog } from '../components/CreateUserDialog.jsx';
import { UserTable } from '../components/UserTable.jsx';

export function UsersPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState(null);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const { data, meta, loading, error, reload } = useResource(
    () =>
      userApi.list({
        page,
        limit: 20,
        q: debouncedSearch || undefined,
        role: role || undefined,
        isActive: status || undefined,
      }),
    [page, debouncedSearch, role, status]
  );

  const rows = Array.isArray(data) ? data : [];
  const hasFilters = Boolean(debouncedSearch || role || status);

  async function runAction() {
    if (!action) return;
    setBusyId(action.user.id);
    setActionError('');
    try {
      if (action.type === 'role') {
        await userApi.updateRole(
          action.user.id,
          action.user.role === 'admin' ? 'user' : 'admin'
        );
      } else {
        await userApi.updateStatus(action.user.id, !action.user.isActive);
      }
      setAction(null);
      await reload();
      toast.success('User updated.');
    } catch (error) {
      setActionError(firstError(error));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="Users"
        description="Create accounts, change roles, and control sign-in access."
        action={
          <Button onClick={() => setCreating(true)}>New user</Button>
        }
      />

      <div className="toolbar">
        <Input
          label="Search"
          placeholder="Search by email"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Role"
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All roles</option>
          <option value="admin">Admin</option>
          <option value="user">Employee</option>
        </Select>
        <Select
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All accounts</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </div>

      {actionError ? (
        <div className="form-error" role="alert">
          {actionError}
        </div>
      ) : null}

      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matching users' : 'No users yet'}
            description={
              hasFilters
                ? 'Try a different search or filter.'
                : 'Create the first account so staff can sign in.'
            }
            action={
              hasFilters ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setRole('');
                    setStatus('');
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setCreating(true)}>
                  Create user
                </Button>
              )
            }
          />
        ) : (
          <>
            <UserTable
              rows={rows}
              busyId={busyId}
              onRole={(user) => {
                setActionError('');
                setAction({ type: 'role', user });
              }}
              onStatus={(user) => {
                setActionError('');
                setAction({ type: 'status', user });
              }}
            />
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

      <CreateUserDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          toast.success('User created.');
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(action)}
        title={action?.type === 'role' ? 'Change role?' : 'Change account status?'}
        description={
          !action
            ? undefined
            : action.type === 'role'
              ? `${action.user.email} will become ${
                  action.user.role === 'admin' ? 'an employee' : 'an admin'
                }.`
              : action.user.isActive
                ? `${action.user.email} will be signed out and cannot sign in.`
                : `${action.user.email} will be able to sign in again.`
        }
        confirmLabel={action?.type === 'role' ? 'Change role' : 'Confirm'}
        variant={action?.type === 'status' && action?.user.isActive ? 'danger' : 'primary'}
        loading={busyId === action?.user?.id}
        summary={
          actionError ? <div className="form-error">{actionError}</div> : null
        }
        onConfirm={runAction}
        onClose={() => {
          setAction(null);
          setActionError('');
        }}
      />
    </div>
  );
}
