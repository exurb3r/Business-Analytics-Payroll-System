import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/app/App.jsx';
import { authApi } from '../../src/features/auth/api/auth.api.js';
import { dashboardApi } from '../../src/features/dashboard/api/dashboard.api.js';

vi.mock('../../src/features/auth/api/auth.api.js', () => ({
  authApi: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
  },
}));

vi.mock('../../src/features/dashboard/api/dashboard.api.js', () => ({
  dashboardApi: { me: vi.fn() },
}));

describe('first-login password change', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/change-password');
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      id: 'u1',
      email: 'ana.reyes@example.com',
      role: 'user',
      employeeId: 'e1',
      mustChangePassword: true,
    });
    authApi.changePassword.mockResolvedValue({});
    authApi.login.mockResolvedValue({
      id: 'u1',
      email: 'ana.reyes@example.com',
      role: 'user',
      employeeId: 'e1',
      mustChangePassword: false,
    });
    dashboardApi.me.mockResolvedValue({
      latestPayslip: null,
      attendanceThisMonth: {
        presentDays: 0,
        lateDays: 0,
        overtimeMinutes: 0,
        pendingCount: 0,
      },
      nextPayDate: null,
    });
  });

  it('signs in again and lands on the employee dashboard', async () => {
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Change password' })
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Current password'), 'P7EmployeeVerify123!');
    await user.type(screen.getByLabelText('New password'), 'P7EmployeeChanged123!');
    await user.type(
      screen.getByLabelText('Confirm new password'),
      'P7EmployeeChanged123!'
    );
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByRole('heading', { name: 'My dashboard' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/dashboard');
    expect(authApi.changePassword).toHaveBeenCalledTimes(1);
    expect(authApi.login).toHaveBeenCalledTimes(1);
  });
});
