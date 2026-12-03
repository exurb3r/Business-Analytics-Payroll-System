import { Link } from 'react-router-dom';
import { ROUTES } from '../../../config/routes.js';
import { formatDateTime } from '../../../utils/formatDate.js';

export function RecentAuditList({ rows }) {
  return (
    <section className="card detail-section">
      <h2>Recent activity</h2>
      {rows.length === 0 ? (
        <p className="empty-inline">No audit entries yet.</p>
      ) : (
        <div className="stack">
          {rows.map((row) => (
            <div className="detail-item" key={row.id}>
              <span className="detail-label">{formatDateTime(row.createdAt)}</span>
              <span className="detail-value">{row.action}</span>
              <span className="field__hint">
                {row.entity}
                {row.entityId ? ` · ${row.entityId}` : ''}
                {row.actorEmail ? ` · ${row.actorEmail}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
      <div>
        <Link to={ROUTES.admin.audit}>View full audit log</Link>
      </div>
    </section>
  );
}
