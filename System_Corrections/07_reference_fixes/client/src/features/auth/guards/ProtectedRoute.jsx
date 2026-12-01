import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export function ProtectedRoute() {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <div role="status" aria-live="polite">Loading session…</div>;
  }

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}

export function PublicOnly() {
  const { user, status } = useAuth();

  if (status === 'loading') {
    return <div role="status" aria-live="polite">Loading session…</div>;
  }

  if (user) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
