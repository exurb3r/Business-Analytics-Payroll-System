import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/lib/apiClient.js';
import { AuthContext } from '../src/features/auth/context/AuthContext.jsx';
import { LoginPage } from '../src/features/auth/pages/LoginPage.jsx';

function renderLogin(login) {
  render(
    <AuthContext.Provider
      value={{
        status: 'anonymous',
        user: null,
        login,
        logout: vi.fn(),
        refreshUser: vi.fn(),
        changePassword: vi.fn(),
        clearSession: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={['/login?next=%2Fadmin%2Fusers']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/users" element={<h1>Admin users</h1>} />
          <Route path="/change-password" element={<h1>Change password</h1>} />
          <Route path="/dashboard" element={<h1>Dashboard</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

async function fillCredentials() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'admin@example.com');
  await user.type(screen.getByLabelText('Password'), 'temporary-pass');
  return user;
}

describe('login page', () => {
  it('shows a generic inline error for invalid credentials', async () => {
    const login = vi
      .fn()
      .mockRejectedValue(
        new ApiError('INVALID_CREDENTIALS', 'Invalid email or password', 401)
      );
    renderLogin(login);

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password.'
    );
  });

  it('disables submit while the login request is in flight', async () => {
    let resolveLogin;
    const login = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );
    renderLogin(login);

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const busyButton = screen.getByRole('button', { name: /Working/ });
    await waitFor(() => expect(busyButton).toBeDisabled());

    await act(async () => {
      resolveLogin({ id: 'u1', role: 'admin', mustChangePassword: false });
    });
  });

  it('navigates to a safe next path after login', async () => {
    const login = vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'admin@example.com',
      role: 'admin',
      mustChangePassword: false,
    });
    renderLogin(login);

    const user = await fillCredentials();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('heading', { name: 'Admin users' })
    ).toBeInTheDocument();
  });
});
