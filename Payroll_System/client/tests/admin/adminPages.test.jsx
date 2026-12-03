import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/ui/Toast/Toast.jsx';
import { AuditLogPage } from '../../src/features/audit/pages/AuditLogPage.jsx';
import { AttendanceReviewPage } from '../../src/features/attendance/pages/AttendanceReviewPage.jsx';
import { CreateEmployeePage } from '../../src/features/employees/pages/CreateEmployeePage.jsx';
import { EmployeeDetailsPage } from '../../src/features/employees/pages/EmployeeDetailsPage.jsx';
import { EmployeesPage } from '../../src/features/employees/pages/EmployeesPage.jsx';
import { AllPayslipsPage } from '../../src/features/payslips/pages/AllPayslipsPage.jsx';
import { PayslipDetailsPage } from '../../src/features/payslips/pages/PayslipDetailsPage.jsx';
import { PayPeriodsPage } from '../../src/features/payroll/pages/PayPeriodsPage.jsx';
import { PayrollRunsPage } from '../../src/features/payroll/pages/PayrollRunsPage.jsx';
import { RunDetailsPage } from '../../src/features/payroll/pages/RunDetailsPage.jsx';
import { HolidaysPage } from '../../src/features/settings/pages/HolidaysPage.jsx';
import { SettingsPage } from '../../src/features/settings/pages/SettingsPage.jsx';
import { UsersPage } from '../../src/features/users/pages/UsersPage.jsx';

vi.mock('../../src/hooks/useResource.js', () => ({
  useResource: () => ({
    data: [],
    meta: { page: 1, limit: 20, total: 0 },
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

const ID = '64b000000000000000000001';

const CASES = [
  { name: 'users', route: '/admin/users', path: '/admin/users', element: <UsersPage />, heading: 'Users' },
  { name: 'employees', route: '/admin/employees', path: '/admin/employees', element: <EmployeesPage />, heading: 'Employees' },
  { name: 'create employee', route: '/admin/employees/new', path: '/admin/employees/new', element: <CreateEmployeePage />, heading: 'New employee' },
  { name: 'employee details', route: '/admin/employees/:id', path: `/admin/employees/${ID}`, element: <EmployeeDetailsPage /> },
  { name: 'employee edit', route: '/admin/employees/:id/edit', path: `/admin/employees/${ID}/edit`, element: <EmployeeDetailsPage edit />, heading: 'Edit employee' },
  { name: 'attendance', route: '/admin/attendance', path: '/admin/attendance', element: <AttendanceReviewPage />, heading: 'Attendance' },
  { name: 'pay periods', route: '/admin/pay-periods', path: '/admin/pay-periods', element: <PayPeriodsPage />, heading: 'Pay periods' },
  { name: 'payroll runs', route: '/admin/payroll', path: '/admin/payroll', element: <PayrollRunsPage />, heading: 'Payroll runs' },
  { name: 'run details', route: '/admin/payroll/:runId', path: `/admin/payroll/${ID}`, element: <RunDetailsPage />, heading: 'Payroll run' },
  { name: 'all payslips', route: '/admin/payslips', path: '/admin/payslips', element: <AllPayslipsPage />, heading: 'Payslips' },
  { name: 'settings', route: '/admin/settings', path: '/admin/settings', element: <SettingsPage />, heading: 'Settings' },
  { name: 'holidays', route: '/holidays', path: '/holidays', element: <HolidaysPage />, heading: 'Holidays' },
  { name: 'audit log', route: '/admin/audit', path: '/admin/audit', element: <AuditLogPage />, heading: 'Audit log' },
  { name: 'payslip details', route: '/payslips/:id', path: `/payslips/${ID}`, element: <PayslipDetailsPage />, heading: 'Payslip' },
];

describe('admin pages render through their routes', () => {
  it.each(CASES)('$name', ({ route, path, element, heading }) => {
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={element} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toBeInTheDocument();
    if (heading) expect(title).toHaveTextContent(heading);
  });
});
