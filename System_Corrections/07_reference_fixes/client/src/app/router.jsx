import { Navigate, Route, Routes } from 'react-router-dom';
import { ROLES } from '../config/roles.js';
import { ProtectedRoute, PublicOnly } from '../features/auth/guards/ProtectedRoute.jsx';
import { RoleGuard } from '../features/auth/guards/RoleGuard.jsx';
import { RoleHome } from '../features/auth/guards/RoleHome.jsx';
import { DashboardLayout } from '../components/common/DashboardLayout.jsx';
import { LoginPage } from '../features/auth/pages/LoginPage.jsx';
import { ChangePasswordPage } from '../features/auth/pages/ChangePasswordPage.jsx';
import {
  NotFoundPage,
  PlaceholderPage,
  UnauthorizedPage,
} from './StatusPages.jsx';

// This is the route contract. Replace each PlaceholderPage with the real
// feature page described in 04_frontend_rebuild_guide.md.
export function AppRouter() {
  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />

        <Route element={<DashboardLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<RoleHome />} />
          <Route path="/profile" element={<PlaceholderPage title="Profile" description="Edit contact details; salary, position, and bank are read-only." />} />

          {/* Employee area */}
          <Route path="/attendance" element={<PlaceholderPage title="My attendance" description="Submit own time records and track approval status." />} />
          <Route path="/payslips" element={<PlaceholderPage title="My payslips" description="Own payslips only, with PDF download." />} />
          <Route path="/payslips/:id" element={<PlaceholderPage title="Payslip detail" description="A printed-slip layout with the stored snapshot." />} />

          {/* Admin area */}
          <Route element={<RoleGuard allow={[ROLES.ADMIN]} />}>
            <Route path="/admin/dashboard" element={<PlaceholderPage title="Admin dashboard" description="Headcount, pending attendance, current run, upcoming pay date." />} />
            <Route path="/admin/users" element={<PlaceholderPage title="Users & roles" description="Create accounts, assign roles, deactivate users, guard the last admin." />} />
            <Route path="/admin/employees" element={<PlaceholderPage title="Employees" description="Paginated employee list with server-side search." />} />
            <Route path="/admin/employees/new" element={<PlaceholderPage title="Create employee" description="Employee record, schedule, pay type, and rate in minor units." />} />
            <Route path="/admin/employees/:id" element={<PlaceholderPage title="Employee detail" description="Edit HR/pay data; bank details stay masked by default." />} />
            <Route path="/admin/attendance" element={<PlaceholderPage title="Attendance review" description="Approve, reject, or correct employee time records." />} />
            <Route path="/admin/payroll" element={<PlaceholderPage title="Payroll runs" description="Create, calculate, approve, and pay runs. One run per period." />} />
            <Route path="/admin/payroll/:runId" element={<PlaceholderPage title="Run details" description="Server totals, employee payslips, and lifecycle actions." />} />
            <Route path="/admin/payslips" element={<PlaceholderPage title="All payslips" description="Filter by run or employee; download PDFs." />} />
            <Route path="/admin/settings" element={<PlaceholderPage title="Settings" description="Effective-dated contribution, tax, holiday, and pay-frequency tables." />} />
            <Route path="/admin/audit" element={<PlaceholderPage title="Audit log" description="Append-only log of sensitive actions." />} />
          </Route>
        </Route>
      </Route>

      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
