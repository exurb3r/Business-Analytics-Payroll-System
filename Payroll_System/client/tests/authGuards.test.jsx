import { render, screen } from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../src/features/auth/context/AuthContext.jsx';
import { ProtectedRoute } from '../src/features/auth/guards/ProtectedRoute.jsx';
import { RoleGuard } from '../src/features/auth/guards/RoleGuard.jsx';
import { ROLES } from '../src/config/roles.js';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function authValue(overrides = {}) {
  return {
    status: 'anonymous',
    user: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    changePassword: vi.fn(),
    clearSession: vi.fn(),
    ...overrides,
  };
}

function renderRoutes(value) {
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/admin/users']}>
        <Routes>
          <Route
            path="/login"
            element={
              <>
                <h1>Sign in</h1>
                <LocationProbe />
              </>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute>
                <RoleGuard allow={[ROLES.ADMIN]}>
                  <h1>Admin users</h1>
                </RoleGuard>
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <h1>Dashboard</h1>
              </ProtectedRoute>
            }
          />
          <Route path="/change-password" element={<h1>Change password</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('route guards', () => {
  it('redirects an anonymous visitor to login with the original next path', async () => {
    renderRoutes(authValue());

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/login?next=%2Fadmin%2Fusers'
    );
  });

  it('renders 403 when a user reaches an admin route', async () => {
    renderRoutes(
      authValue({
        status: 'ready',
        user: { id: 'u1', email: 'user@example.com', role: ROLES.USER },
      })
    );

    expect(await screen.findByText("You don't have access")).toBeInTheDocument();
  });

  it('redirects a temporary-password user to change password', async () => {
    render(
      <AuthContext.Provider
        value={authValue({
          status: 'ready',
          user: {
            id: 'u1',
            email: 'admin@example.com',
            role: ROLES.ADMIN,
            mustChangePassword: true,
          },
        })}
      >
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <h1>Dashboard</h1>
                </ProtectedRoute>
              }
            />
            <Route path="/change-password" element={<h1>Change password</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(
      await screen.findByRole('heading', { name: 'Change password' })
    ).toBeInTheDocument();
  });
});
