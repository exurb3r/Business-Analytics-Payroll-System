import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROUTES } from '../config/routes.js';
import { ROLES } from '../config/roles.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { LoginPage } from '../features/auth/pages/LoginPage.jsx';
import { ChangePasswordPage } from '../features/auth/pages/ChangePasswordPage.jsx';
import { ProtectedRoute } from '../features/auth/guards/ProtectedRoute.jsx';
import { RoleGuard } from '../features/auth/guards/RoleGuard.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { PlaceholderPage } from '../pages/PlaceholderPage.jsx';
import { SessionExpiredPage } from '../pages/SessionExpiredPage.jsx';
import { UnauthorizedPage } from '../pages/UnauthorizedPage.jsx';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={ROUTES.home} element={<Navigate to={ROUTES.dashboard} replace />} />

        <Route
          path={ROUTES.login}
          element={
            <AuthLayout>
              <LoginPage />
            </AuthLayout>
          }
        />

        <Route
          path={ROUTES.changePassword}
          element={
            <ProtectedRoute allowMustChange>
              <AuthLayout>
                <ChangePasswordPage />
              </AuthLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.dashboard}
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <PlaceholderPage
                  title="Dashboard"
                  description="The session and role shell is ready. Role-based dashboards land in later phases."
                />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.admin.users}
          element={
            <ProtectedRoute>
              <RoleGuard allow={[ROLES.ADMIN]}>
                <DashboardLayout>
                  <PlaceholderPage
                    title="Users"
                    description="Account administration is available through the API. The full admin screen lands in phase 07."
                  />
                </DashboardLayout>
              </RoleGuard>
            </ProtectedRoute>
          }
        />

        <Route path={ROUTES.unauthorized} element={<UnauthorizedPage />} />
        <Route path={ROUTES.sessionExpired} element={<SessionExpiredPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
