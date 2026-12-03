import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../../src/app/App.jsx';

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

describe('admin routes', () => {
  it('renders 403 instead of an admin page for an employee', async () => {
    window.history.pushState({}, '', '/admin/payroll');
    render(<App />);

    expect(await screen.findByText("You don't have access")).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Payroll runs' })).not.toBeInTheDocument();
  });
});
