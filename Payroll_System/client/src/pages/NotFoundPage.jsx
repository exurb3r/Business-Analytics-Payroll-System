import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState/EmptyState.jsx';
import { ROUTES } from '../config/routes.js';

export function NotFoundPage() {
  return (
    <main className="auth-shell">
      <div className="auth-card card">
        <EmptyState
          level={1}
          title="Page not found"
          description="The page you followed does not exist or was moved."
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
