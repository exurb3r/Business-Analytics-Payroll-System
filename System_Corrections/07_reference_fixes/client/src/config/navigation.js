import { ROLES } from './roles.js';

export const NAV_SECTIONS = [
  {
    label: 'Admin',
    roles: [ROLES.ADMIN],
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
      { to: '/admin/users', label: 'Users & roles', icon: 'users' },
      { to: '/admin/employees', label: 'Employees', icon: 'id-card' },
      { to: '/admin/attendance', label: 'Attendance', icon: 'clock' },
      { to: '/admin/payroll', label: 'Payroll runs', icon: 'wallet' },
      { to: '/admin/payslips', label: 'Payslips', icon: 'receipt' },
      { to: '/admin/settings', label: 'Settings', icon: 'settings' },
      { to: '/admin/audit', label: 'Audit log', icon: 'scroll-text' },
    ],
  },
  {
    label: 'Employee',
    roles: [ROLES.USER],
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
      { to: '/attendance', label: 'My attendance', icon: 'clock' },
      { to: '/payslips', label: 'My payslips', icon: 'receipt' },
      { to: '/profile', label: 'Profile', icon: 'user' },
    ],
  },
];

export function navigationForRole(role) {
  return NAV_SECTIONS.filter((section) => section.roles.includes(role));
}
