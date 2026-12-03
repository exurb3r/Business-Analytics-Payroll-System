import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROUTES } from '../config/routes.js';
import { ROLES } from '../config/roles.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { LoginPage } from '../features/auth/pages/LoginPage.jsx';
import { ChangePasswordPage } from '../features/auth/pages/ChangePasswordPage.jsx';
import { useAuth } from '../features/auth/hooks/useAuth.js';
import { AdminDashboardPage } from '../features/dashboard/pages/AdminDashboardPage.jsx';
import { EmployeeDashboardPage } from '../features/dashboard/pages/EmployeeDashboardPage.jsx';
import { ProtectedRoute } from '../features/auth/guards/ProtectedRoute.jsx';
import { RoleGuard } from '../features/auth/guards/RoleGuard.jsx';
import { UsersPage } from '../features/users/pages/UsersPage.jsx';
import { EmployeesPage } from '../features/employees/pages/EmployeesPage.jsx';
import { CreateEmployeePage } from '../features/employees/pages/CreateEmployeePage.jsx';
import { EmployeeDetailsPage } from '../features/employees/pages/EmployeeDetailsPage.jsx';
import { AttendanceReviewPage } from '../features/attendance/pages/AttendanceReviewPage.jsx';
import { MyAttendancePage } from '../features/attendance/pages/MyAttendancePage.jsx';
import { PayPeriodsPage } from '../features/payroll/pages/PayPeriodsPage.jsx';
import { PayrollRunsPage } from '../features/payroll/pages/PayrollRunsPage.jsx';
import { RunDetailsPage } from '../features/payroll/pages/RunDetailsPage.jsx';
import { AllPayslipsPage } from '../features/payslips/pages/AllPayslipsPage.jsx';
import { MyPayslipsPage } from '../features/payslips/pages/MyPayslipsPage.jsx';
import { PayslipDetailsPage } from '../features/payslips/pages/PayslipDetailsPage.jsx';
import { ProfilePage } from '../features/profile/pages/ProfilePage.jsx';
import { HolidaysPage } from '../features/settings/pages/HolidaysPage.jsx';
import { SettingsPage } from '../features/settings/pages/SettingsPage.jsx';
import { AuditLogPage } from '../features/audit/pages/AuditLogPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { SessionExpiredPage } from '../pages/SessionExpiredPage.jsx';
import { UnauthorizedPage } from '../pages/UnauthorizedPage.jsx';

function DashboardHome() {
  const { user } = useAuth();
  if (user?.role === ROLES.ADMIN) {
    return <Navigate to={ROUTES.admin.dashboard} replace />;
  }
  return <EmployeeDashboardPage />;
}

function AdminShell({ children }) {
  return (
    <ProtectedRoute>
      <RoleGuard allow={[ROLES.ADMIN]}>
        <DashboardLayout>{children}</DashboardLayout>
      </RoleGuard>
    </ProtectedRoute>
  );
}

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
                <DashboardHome />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.admin.dashboard}
          element={
            <AdminShell>
              <AdminDashboardPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.attendance}
          element={
            <ProtectedRoute>
              <RoleGuard allow={[ROLES.USER]}>
                <DashboardLayout>
                  <MyAttendancePage />
                </DashboardLayout>
              </RoleGuard>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.payslips}
          element={
            <ProtectedRoute>
              <RoleGuard allow={[ROLES.USER]}>
                <DashboardLayout>
                  <MyPayslipsPage />
                </DashboardLayout>
              </RoleGuard>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.profile}
          element={
            <ProtectedRoute>
              <RoleGuard allow={[ROLES.USER]}>
                <DashboardLayout>
                  <ProfilePage />
                </DashboardLayout>
              </RoleGuard>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.holidays}
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <HolidaysPage />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.payslipDetails(':id')}
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <PayslipDetailsPage />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.admin.users}
          element={
            <AdminShell>
              <UsersPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employees}
          element={
            <AdminShell>
              <EmployeesPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeNew}
          element={
            <AdminShell>
              <CreateEmployeePage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeEdit(':id')}
          element={
            <AdminShell>
              <EmployeeDetailsPage edit />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeDetails(':id')}
          element={
            <AdminShell>
              <EmployeeDetailsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.attendance}
          element={
            <AdminShell>
              <AttendanceReviewPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payPeriods}
          element={
            <AdminShell>
              <PayPeriodsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payroll}
          element={
            <AdminShell>
              <PayrollRunsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.runDetails(':runId')}
          element={
            <AdminShell>
              <RunDetailsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payslips}
          element={
            <AdminShell>
              <AllPayslipsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.settings}
          element={
            <AdminShell>
              <SettingsPage />
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.audit}
          element={
            <AdminShell>
              <AuditLogPage />
            </AdminShell>
          }
        />

        <Route path={ROUTES.unauthorized} element={<UnauthorizedPage />} />
        <Route path={ROUTES.sessionExpired} element={<SessionExpiredPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
