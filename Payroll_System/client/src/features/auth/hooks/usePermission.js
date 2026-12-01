import { ROLES } from '../../../config/roles.js';
import { useAuth } from './useAuth.js';

export function usePermission() {
  const { user } = useAuth();
  const role = user?.role ?? null;

  return {
    user,
    role,
    isAdmin: role === ROLES.ADMIN,
  };
}
