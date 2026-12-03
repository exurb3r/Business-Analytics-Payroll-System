import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/app/App.jsx';

vi.mock('../src/features/auth/api/auth.api.js', () => ({
  authApi: {
    me: vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'admin@example.com',
      role: 'admin',
      employeeId: null,
      mustChangePassword: false,
    }),
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
  },
}));

vi.mock('../src/features/dashboard/api/dashboard.api.js', () => ({
  dashboardApi: {
    me: vi.fn(),
    admin: vi.fn().mockResolvedValue({
      headcount: 0,
      activeEmployees: 0,
      pendingAttendance: 0,
      currentRun: null,
      upcomingPayDate: null,
      monthToDate: { approvedDays: 0, overtimeMinutes: 0 },
      recentAudit: [],
    }),
  },
}));

describe('router', () => {
  it('redirects an admin from the root path to the admin dashboard', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Admin dashboard' },
        { timeout: 3000 }
      )
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/admin/dashboard');
  });

  it('renders the unauthorized page at /unauthorized', async () => {
    window.history.pushState({}, '', '/unauthorized');
    render(<App />);

    expect(await screen.findByText("You don't have access")).toBeInTheDocument();
  });

  it('renders a 404 for an unknown path', async () => {
    window.history.pushState({}, '', '/does-not-exist');
    render(<App />);

    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
