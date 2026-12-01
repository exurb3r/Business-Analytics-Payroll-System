import { ROUTES } from './routes.js';
import { ROLES } from './roles.js';

// Every item carries its allowed roles so the sidebar and route guards share one source of truth.
export const NAV_ITEMS = Object.freeze([
  Object.freeze({
    label: 'Dashboard',
    to: ROUTES.dashboard,
    allowedRoles: Object.freeze([ROLES.ADMIN, ROLES.USER]),
  }),
  Object.freeze({
    label: 'Users',
    to: ROUTES.admin.users,
    allowedRoles: Object.freeze([ROLES.ADMIN]),
  }),
]);

export function navigationForRole(role) {
  return NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}

export { ROLES };
