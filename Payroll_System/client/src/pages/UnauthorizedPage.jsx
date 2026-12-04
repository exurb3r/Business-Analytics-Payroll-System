import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState/EmptyState.jsx';
import { ROUTES } from '../config/routes.js';

export function UnauthorizedPage() {
  return (
    <main className="auth-shell">
      <div className="auth-card card">
        <EmptyState
          level={1}
          title="You don't have access"
          description="Your account does not have permission to view this page."
          action={
            <Link className="btn btn--primary" to={ROUTES.dashboard}>
              Back to dashboard
            </Link>
          }
        />
      </div>
    </main>
  );
}
