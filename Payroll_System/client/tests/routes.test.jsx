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

describe('router', () => {
  it('redirects an admin from the root path to the admin dashboard', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Admin dashboard' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/admin/dashboard');
  });

  it('renders a 404 for an unknown path', async () => {
    window.history.pushState({}, '', '/does-not-exist');
    render(<App />);

    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
