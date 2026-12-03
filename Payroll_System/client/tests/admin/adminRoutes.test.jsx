import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../../src/app/App.jsx';
import { navigationForRole } from '../../src/config/navigation.js';
import { ROLES } from '../../src/config/roles.js';

vi.mock('../../src/features/auth/api/auth.api.js', () => ({
  authApi: {
    me: vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'employee@example.com',
      role: 'user',
      employeeId: 'e1',
      mustChangePassword: false,
    }),
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const ID = '64b000000000000000000001';

const ADMIN_PATHS = [
  '/admin/dashboard',
  '/admin/users',
  '/admin/employees',
  '/admin/employees/new',
  `/admin/employees/${ID}`,
  `/admin/employees/${ID}/edit`,
  '/admin/attendance',
  '/admin/pay-periods',
  '/admin/payroll',
  `/admin/payroll/${ID}`,
  '/admin/payslips',
  '/admin/settings',
  '/admin/audit',
];

describe('admin routes', () => {
  it.each(ADMIN_PATHS)(
    'renders 403 instead of an admin page for an employee at %s',
    async (path) => {
      window.history.pushState({}, '', path);
      render(<App />);

      expect(await screen.findByText("You don't have access")).toBeInTheDocument();
    }
  );

  it('shows every admin navigation item to an admin', () => {
    expect(navigationForRole(ROLES.ADMIN).map((item) => item.to)).toEqual([
      '/admin/dashboard',
      '/admin/users',
      '/admin/employees',
      '/admin/attendance',
      '/admin/pay-periods',
      '/admin/payroll',
      '/admin/payslips',
      '/admin/settings',
      '/admin/audit',
      '/holidays',
    ]);
  });
});
