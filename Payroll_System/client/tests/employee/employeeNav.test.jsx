import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/app/App.jsx';
import { navigationForRole } from '../../src/config/navigation.js';
import { dashboardApi } from '../../src/features/dashboard/api/dashboard.api.js';
import { formatDate } from '../../src/utils/formatDate.js';

vi.mock('../../src/features/auth/api/auth.api.js', () => ({
  authApi: {
    me: vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'ana.reyes@example.com',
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

vi.mock('../../src/features/dashboard/api/dashboard.api.js', () => ({
  dashboardApi: { me: vi.fn() },
}));

describe('employee navigation and landing', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/dashboard');
    dashboardApi.me.mockResolvedValue({
      latestPayslip: {
        id: 's1',
        period: { label: '2026-12', startDate: '2026-12-01', endDate: '2026-12-31' },
        netMinor: 123456,
        runStatus: 'paid',
      },
      attendanceThisMonth: {
        presentDays: 10,
        lateDays: 1,
        overtimeMinutes: 90,
        pendingCount: 1,
      },
      nextPayDate: '2027-01-05',
    });
  });

  it('shows only the five employee links, with no admin navigation', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'My dashboard' })
    ).toBeInTheDocument();

    const nav = screen.getByRole('navigation');
    expect(within(nav).getAllByRole('link')).toHaveLength(5);
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(
      within(nav).getByRole('link', { name: 'My attendance' })
    ).toHaveAttribute('href', '/attendance');
    expect(
      within(nav).getByRole('link', { name: 'My payslips' })
    ).toHaveAttribute('href', '/payslips');
    expect(within(nav).getByRole('link', { name: 'Profile' })).toHaveAttribute(
      'href',
      '/profile'
    );
    expect(within(nav).getByRole('link', { name: 'Holidays' })).toHaveAttribute(
      'href',
      '/holidays'
    );

    for (const label of [
      'Users',
      'Employees',
      'Pay periods',
      'Payroll runs',
      'Settings',
      'Audit log',
    ]) {
      expect(within(nav).queryByRole('link', { name: label })).not.toBeInTheDocument();
    }
  });

  it('renders the employee dashboard summary from the API', async () => {
    render(<App />);

    expect(await screen.findByText('10 days')).toBeInTheDocument();
    expect(screen.getByText('1 late day')).toBeInTheDocument();
    expect(screen.getByText('1h 30m')).toBeInTheDocument();
    expect(screen.getByText('1 pending entry')).toBeInTheDocument();
    expect(screen.getByText(formatDate('2027-01-05'))).toBeInTheDocument();
    expect(screen.getAllByText('2026-12').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1,234.56/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'View payslip' })).toHaveAttribute(
      'href',
      '/payslips/s1'
    );
  });

  it('keeps admin destinations out of the employee navigation config', () => {
    const destinations = navigationForRole('user').map((item) => item.to);
    expect(destinations).toEqual([
      '/dashboard',
      '/attendance',
      '/payslips',
      '/profile',
      '/holidays',
    ]);
  });
});
