import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { dashboardApi } from '../api/dashboard.api.js';
import { CurrentRunCard } from '../components/CurrentRunCard.jsx';
import { RecentAuditList } from '../components/RecentAuditList.jsx';
import { StatCard } from '../components/StatCard.jsx';

function minutesLabel(minutes) {
  const value = Number(minutes) || 0;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

function primaryAction(run) {
  if (!run) {
    return { to: ROUTES.admin.payroll, label: 'Create run' };
  }
  const labels = {
    draft: 'Calculate payroll',
    calculated: 'Approve run',
    approved: 'Mark paid',
    paid: 'View paid run',
  };
  return {
    to: ROUTES.admin.runDetails(run.id),
    label: labels[run.status] ?? 'View run',
  };
}

export function AdminDashboardPage() {
  const { data, loading, error, reload } = useResource(
    () => dashboardApi.admin(),
    []
  );

  const action = data ? primaryAction(data.currentRun) : null;
  const summary = data?.monthToDate ?? {};

  return (
    <div className="stack">
      <PageHeader
        title="Admin dashboard"
        description="Headcount, pending review, the current payroll run, and the next pay date. Every number is server-computed."
        action={
          action ? (
            <Link className="btn btn--primary" to={action.to}>
              {action.label}
            </Link>
          ) : null
        }
      />

      <QueryState loading={loading} error={error} onRetry={reload}>
        {data ? (
          <>
            <div className="stat-grid">
              <StatCard
                label="Headcount"
                value={data.headcount}
                hint={`${data.activeEmployees} active`}
              />
              <StatCard
                label="Pending attendance"
                value={data.pendingAttendance}
                hint={
                  <Link to={`${ROUTES.admin.attendance}?status=pending`}>
                    Review pending
                  </Link>
                }
              />
              <StatCard
                label="Upcoming pay date"
                value={
                  data.upcomingPayDate
                    ? formatDate(data.upcomingPayDate)
                    : 'Not scheduled'
                }
                hint="Earliest open pay period."
              />
              <StatCard
                label="Month to date"
                value={`${summary.approvedDays ?? 0} ${
                  (summary.approvedDays ?? 0) === 1 ? 'day' : 'days'
                }`}
                hint={`${minutesLabel(summary.overtimeMinutes)} overtime`}
              />
            </div>

            <CurrentRunCard run={data.currentRun} />
            <RecentAuditList rows={data.recentAudit ?? []} />
          </>
        ) : null}
      </QueryState>
    </div>
  );
}
