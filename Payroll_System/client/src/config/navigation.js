import {
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  PlayCircle,
  Settings,
  UserCircle,
  UserRound,
  Users,
  WalletCards,
} from 'lucide-react';
import { ROUTES } from './routes.js';
import { ROLES } from './roles.js';

export const NAV_ITEMS = Object.freeze([
  {
    label: 'Dashboard',
    to: ROUTES.admin.dashboard,
    icon: LayoutDashboard,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Users',
    to: ROUTES.admin.users,
    icon: Users,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Employees',
    to: ROUTES.admin.employees,
    icon: UserRound,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Attendance',
    to: ROUTES.admin.attendance,
    icon: ClipboardCheck,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Pay periods',
    to: ROUTES.admin.payPeriods,
    icon: CalendarDays,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Payroll runs',
    to: ROUTES.admin.payroll,
    icon: PlayCircle,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Payslips',
    to: ROUTES.admin.payslips,
    icon: FileText,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Settings',
    to: ROUTES.admin.settings,
    icon: Settings,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Audit log',
    to: ROUTES.admin.audit,
    icon: History,
    allowedRoles: [ROLES.ADMIN],
  },
  {
    label: 'Dashboard',
    to: ROUTES.dashboard,
    icon: LayoutDashboard,
    allowedRoles: [ROLES.USER],
  },
  {
    label: 'My attendance',
    to: ROUTES.attendance,
    icon: CalendarClock,
    allowedRoles: [ROLES.USER],
  },
  {
    label: 'My payslips',
    to: ROUTES.payslips,
    icon: WalletCards,
    allowedRoles: [ROLES.USER],
  },
  {
    label: 'Profile',
    to: ROUTES.profile,
    icon: UserCircle,
    allowedRoles: [ROLES.USER],
  },
  {
    label: 'Holidays',
    to: ROUTES.holidays,
    icon: CalendarHeart,
    allowedRoles: [ROLES.ADMIN, ROLES.USER],
  },
]);

export function navigationForRole(role) {
  return NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}

export { ROLES };
