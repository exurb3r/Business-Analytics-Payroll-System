import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export function RoleGuard({ allow = [] }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <div role="status" aria-live="polite">Loading session…</div>;
  }

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (!allow.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
