import { Navigate, useLocation } from 'react-router-dom';
import { ROUTES } from '../../../config/routes.js';
import { useAuth } from '../hooks/useAuth.js';
import { changePasswordPath } from '../redirect.js';

export function MustChangePasswordGate({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (
    user?.mustChangePassword &&
    location.pathname !== ROUTES.changePassword &&
    location.pathname !== ROUTES.login
  ) {
    return (
      <Navigate
        to={changePasswordPath(`${location.pathname}${location.search}`)}
        replace
      />
    );
  }

  return children;
}
