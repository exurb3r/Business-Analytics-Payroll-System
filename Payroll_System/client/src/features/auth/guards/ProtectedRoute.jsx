import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '../../../components/ui/Spinner/Spinner.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { loginPath } from '../redirect.js';
import { MustChangePasswordGate } from './MustChangePasswordGate.jsx';

export function ProtectedRoute({ children, allowMustChange = false }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <main className="auth-shell">
        <Spinner size="lg" label="Checking your session" />
      </main>
    );
  }

  if (status === 'anonymous') {
    return (
      <Navigate
        to={loginPath(location.pathname, location.search)}
        replace
      />
    );
  }

  if (allowMustChange) return children;

  return <MustChangePasswordGate>{children}</MustChangePasswordGate>;
}
