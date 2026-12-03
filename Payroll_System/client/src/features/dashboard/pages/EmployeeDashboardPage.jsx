import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { dashboardApi } from '../api/dashboard.api.js';

function minutesLabel(minutes) {
  const value = Number(minutes) || 0;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export function EmployeeDashboardPage() {
  const { data, loading, error, reload } = useResource(
    () => dashboardApi.me(),
    []
  );

  if (error?.status === 404) {
    return (
      <div className="stack">
        <PageHeader title="My dashboard" />
        <EmptyState
          title="No employee profile linked"
          description="Your account is not linked to an employee record yet. Ask payroll to link it before submitting attendance or viewing payslips."
        />
      </div>
    );
  }

  const latest = data?.latestPayslip;
  const summary = data?.attendanceThisMonth ?? {};
  const pendingCount = summary.pendingCount ?? 0;
  const primary = pendingCount > 0
    ? { to: ROUTES.payslips, label: 'View payslips' }
    : { to: ROUTES.attendance, label: 'Submit attendance' };

  return (
    <div className="stack">
      <PageHeader
        title="My dashboard"
        description="Your latest pay, this month's attendance, and the next scheduled pay date."
        action={
          <Link className="btn btn--primary" to={primary.to}>
            {primary.label}
          </Link>
        }
      />

      <QueryState loading={loading} error={error} onRetry={reload}>
        {data ? (
          <>
            <div className="stat-grid">
              <div className="stat-card">
                <span className="stat-label">Latest net pay</span>
                <span className="stat-value">
                  {latest ? <CurrencyText minor={latest.netMinor} /> : '—'}
                </span>
                {latest?.period?.label ? (
                  <span className="field__hint">{latest.period.label}</span>
                ) : (
                  <span className="field__hint">No payslip yet</span>
                )}
              </div>
              <div className="stat-card">
                <span className="stat-label">Next pay date</span>
                <span className="stat-value">
                  {data.nextPayDate ? formatDate(data.nextPayDate) : 'Not scheduled'}
                </span>
                <span className="field__hint">From the next open pay period.</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Present this month</span>
                <span className="stat-value">
                  {summary.presentDays ?? 0}{' '}
                  {(summary.presentDays ?? 0) === 1 ? 'day' : 'days'}
                </span>
                <span className="field__hint">
                  {summary.lateDays ?? 0} late {(summary.lateDays ?? 0) === 1 ? 'day' : 'days'}
                </span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Overtime</span>
                <span className="stat-value">{minutesLabel(summary.overtimeMinutes)}</span>
                <span className="field__hint">
                  {pendingCount} pending {pendingCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>
            </div>

            <section className="card detail-section">
              <h2>Latest payslip</h2>
              {latest ? (
                <>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="detail-label">Period</span>
                      <span className="detail-value">
                        {latest.period?.label || '—'}
                      </span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Net pay</span>
                      <span className="detail-value">
                        <CurrencyText minor={latest.netMinor} />
                      </span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Status</span>
                      <span className="detail-value">
                        <StatusBadge status={latest.runStatus} />
                      </span>
                    </div>
                  </div>
                  <div className="inline-actions">
                    <Link
                      className="btn btn--secondary"
                      to={ROUTES.payslipDetails(latest.id)}
                    >
                      View payslip
                    </Link>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No payslip yet"
                  description="Your payslip appears here after payroll calculates a run that includes you."
                  action={
                    <Link className="btn btn--secondary" to={ROUTES.attendance}>
                      Submit attendance
                    </Link>
                  }
                />
              )}
            </section>

            <section className="card detail-section">
              <h2>This month's attendance</h2>
              <p className="field__hint">
                Counts come from the server. Pending entries are waiting for admin review.
              </p>
              <div className="inline-actions">
                <Link className="btn btn--ghost" to={ROUTES.attendance}>
                  Open my attendance
                </Link>
              </div>
            </section>
          </>
        ) : null}
      </QueryState>
    </div>
  );
}
