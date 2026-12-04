import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState/EmptyState.jsx';
import { ROUTES } from '../config/routes.js';

export function SessionExpiredPage() {
  return (
    <main className="auth-shell">
      <div className="auth-card card">
        <EmptyState
          level={1}
          title="Session expired"
          description="Your session ended for security. Sign in again to continue where you left off."
          action={
            <Link className="btn btn--primary" to={ROUTES.login}>
              Sign in
            </Link>
          }
        />
      </div>
    </main>
  );
}
