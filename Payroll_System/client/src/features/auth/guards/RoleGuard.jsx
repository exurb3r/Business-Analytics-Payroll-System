import { UnauthorizedPage } from '../../../pages/UnauthorizedPage.jsx';
import { useAuth } from '../hooks/useAuth.js';

export function RoleGuard({ allow = [], children }) {
  const { user } = useAuth();

  if (!user || !allow.includes(user.role)) {
    return <UnauthorizedPage />;
  }

  return children;
}
