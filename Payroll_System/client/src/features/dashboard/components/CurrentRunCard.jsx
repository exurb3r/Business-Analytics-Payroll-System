import { Link } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { ROUTES } from '../../../config/routes.js';

export function CurrentRunCard({ run }) {
  return (
    <section className="card detail-section">
      <h2>Current payroll run</h2>
      {run ? (
        <>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">Period</span>
              <span className="detail-value">{run.periodLabel || '—'}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Status</span>
              <span className="detail-value">
                <StatusBadge status={run.status} />
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Net pay</span>
              <span className="detail-value">
                <CurrencyText minor={run.netMinor} />
              </span>
            </div>
          </div>
          <div className="inline-actions">
            <Link className="btn btn--secondary" to={ROUTES.admin.runDetails(run.id)}>
              Open run
            </Link>
          </div>
        </>
      ) : (
        <EmptyState
          title="No payroll run yet"
          description="Create a pay period, then create a run to calculate pay for that period."
          action={
            <Link className="btn btn--secondary" to={ROUTES.admin.payroll}>
              Go to payroll runs
            </Link>
          }
        />
      )}
    </section>
  );
}
