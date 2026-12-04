import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from '../components/ui/Spinner/Spinner.jsx';
import { ROUTES } from '../config/routes.js';
import { ROLES } from '../config/roles.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { LoginPage } from '../features/auth/pages/LoginPage.jsx';
import { ChangePasswordPage } from '../features/auth/pages/ChangePasswordPage.jsx';
import { useAuth } from '../features/auth/hooks/useAuth.js';
import { ProtectedRoute } from '../features/auth/guards/ProtectedRoute.jsx';
import { RoleGuard } from '../features/auth/guards/RoleGuard.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { SessionExpiredPage } from '../pages/SessionExpiredPage.jsx';
import { UnauthorizedPage } from '../pages/UnauthorizedPage.jsx';
import { RouteFocus } from './RouteFocus.jsx';

function lazyNamed(loader, name) {
  return lazy(() => loader().then((module) => ({ default: module[name] })));
}

const AdminDashboardPage = lazyNamed(
  () => import('../features/dashboard/pages/AdminDashboardPage.jsx'),
  'AdminDashboardPage'
);
const EmployeeDashboardPage = lazyNamed(
  () => import('../features/dashboard/pages/EmployeeDashboardPage.jsx'),
  'EmployeeDashboardPage'
);
const UsersPage = lazyNamed(
  () => import('../features/users/pages/UsersPage.jsx'),
  'UsersPage'
);
const EmployeesPage = lazyNamed(
  () => import('../features/employees/pages/EmployeesPage.jsx'),
  'EmployeesPage'
);
const CreateEmployeePage = lazyNamed(
  () => import('../features/employees/pages/CreateEmployeePage.jsx'),
  'CreateEmployeePage'
);
const EmployeeDetailsPage = lazyNamed(
  () => import('../features/employees/pages/EmployeeDetailsPage.jsx'),
  'EmployeeDetailsPage'
);
const AttendanceReviewPage = lazyNamed(
  () => import('../features/attendance/pages/AttendanceReviewPage.jsx'),
  'AttendanceReviewPage'
);
const MyAttendancePage = lazyNamed(
  () => import('../features/attendance/pages/MyAttendancePage.jsx'),
  'MyAttendancePage'
);
const PayPeriodsPage = lazyNamed(
  () => import('../features/payroll/pages/PayPeriodsPage.jsx'),
  'PayPeriodsPage'
);
const PayrollRunsPage = lazyNamed(
  () => import('../features/payroll/pages/PayrollRunsPage.jsx'),
  'PayrollRunsPage'
);
const RunDetailsPage = lazyNamed(
  () => import('../features/payroll/pages/RunDetailsPage.jsx'),
  'RunDetailsPage'
);
const AllPayslipsPage = lazyNamed(
  () => import('../features/payslips/pages/AllPayslipsPage.jsx'),
  'AllPayslipsPage'
);
const MyPayslipsPage = lazyNamed(
  () => import('../features/payslips/pages/MyPayslipsPage.jsx'),
  'MyPayslipsPage'
);
const PayslipDetailsPage = lazyNamed(
  () => import('../features/payslips/pages/PayslipDetailsPage.jsx'),
  'PayslipDetailsPage'
);
const ProfilePage = lazyNamed(
  () => import('../features/profile/pages/ProfilePage.jsx'),
  'ProfilePage'
);
const HolidaysPage = lazyNamed(
  () => import('../features/settings/pages/HolidaysPage.jsx'),
  'HolidaysPage'
);
const SettingsPage = lazyNamed(
  () => import('../features/settings/pages/SettingsPage.jsx'),
  'SettingsPage'
);
const AuditLogPage = lazyNamed(
  () => import('../features/audit/pages/AuditLogPage.jsx'),
  'AuditLogPage'
);

function PageFallback() {
  return (
    <div className="auth-loading" aria-busy="true">
      <Spinner size="lg" label="Loading page" />
    </div>
  );
}

function Load({ children }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>;
}

function DashboardHome() {
  const { user } = useAuth();
  if (user?.role === ROLES.ADMIN) {
    return <Navigate to={ROUTES.admin.dashboard} replace />;
  }
  return (
    <Load>
      <EmployeeDashboardPage />
    </Load>
  );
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
      <RouteFocus />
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
              <Load>
                <AdminDashboardPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.attendance}
          element={
            <ProtectedRoute>
              <RoleGuard allow={[ROLES.USER]}>
                <DashboardLayout>
                  <Load>
                    <MyAttendancePage />
                  </Load>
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
                  <Load>
                    <MyPayslipsPage />
                  </Load>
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
                  <Load>
                    <ProfilePage />
                  </Load>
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
                <Load>
                  <HolidaysPage />
                </Load>
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.payslipDetails(':id')}
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <Load>
                  <PayslipDetailsPage />
                </Load>
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path={ROUTES.admin.users}
          element={
            <AdminShell>
              <Load>
                <UsersPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employees}
          element={
            <AdminShell>
              <Load>
                <EmployeesPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeNew}
          element={
            <AdminShell>
              <Load>
                <CreateEmployeePage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeEdit(':id')}
          element={
            <AdminShell>
              <Load>
                <EmployeeDetailsPage edit />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.employeeDetails(':id')}
          element={
            <AdminShell>
              <Load>
                <EmployeeDetailsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.attendance}
          element={
            <AdminShell>
              <Load>
                <AttendanceReviewPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payPeriods}
          element={
            <AdminShell>
              <Load>
                <PayPeriodsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payroll}
          element={
            <AdminShell>
              <Load>
                <PayrollRunsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.runDetails(':runId')}
          element={
            <AdminShell>
              <Load>
                <RunDetailsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.payslips}
          element={
            <AdminShell>
              <Load>
                <AllPayslipsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.settings}
          element={
            <AdminShell>
              <Load>
                <SettingsPage />
              </Load>
            </AdminShell>
          }
        />

        <Route
          path={ROUTES.admin.audit}
          element={
            <AdminShell>
              <Load>
                <AuditLogPage />
              </Load>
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
