import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RouteFocus } from '../src/app/RouteFocus.jsx';
import { ToastProvider } from '../src/components/ui/Toast/Toast.jsx';
import { EmployeeDetailsPage } from '../src/features/employees/pages/EmployeeDetailsPage.jsx';
import { RunDetailsPage } from '../src/features/payroll/pages/RunDetailsPage.jsx';

const mocks = vi.hoisted(() => ({
  getRun: vi.fn(),
  listRunPayslips: vi.fn(),
  getEmployee: vi.fn(),
}));

vi.mock('../src/features/payroll/api/payroll.api.js', () => ({
  payrollApi: {
    getRun: mocks.getRun,
    listRunPayslips: mocks.listRunPayslips,
  },
}));

vi.mock('../src/features/employees/api/employee.api.js', () => ({
  employeeApi: {
    get: mocks.getEmployee,
    update: vi.fn(),
    revealBank: vi.fn(),
  },
}));

function Page({ title }) {
  return (
    <main>
      <h1>{title}</h1>
      <Link to="/two">Next page</Link>
    </main>
  );
}

describe('route focus', () => {
  it('moves focus to the page heading and announces the route', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/one']}>
        <RouteFocus />
        <Routes>
          <Route path="/one" element={<Page title="First page" />} />
          <Route path="/two" element={<Page title="Second page" />} />
        </Routes>
      </MemoryRouter>
    );

    const firstHeading = screen.getByRole('heading', { name: 'First page' });
    expect(firstHeading).toHaveAttribute('tabindex', '-1');
    expect(firstHeading).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Navigated to First page');

    await user.click(screen.getByRole('link', { name: 'Next page' }));

    const secondHeading = screen.getByRole('heading', { name: 'Second page' });
    expect(secondHeading).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Navigated to Second page');
  });
});

describe('detail not-found states', () => {
  it('renders a payroll run not-found screen instead of a retry error', async () => {
    mocks.getRun.mockRejectedValue({ status: 404, message: 'Not found' });
    mocks.listRunPayslips.mockResolvedValue({ items: [] });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/admin/payroll/run-1']}>
          <Routes>
            <Route path="/admin/payroll/:runId" element={<RunDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText('Payroll run not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('renders an employee not-found screen instead of a retry error', async () => {
    mocks.getEmployee.mockRejectedValue({ status: 404, message: 'Not found' });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/admin/employees/emp-1']}>
          <Routes>
            <Route path="/admin/employees/:id" element={<EmployeeDetailsPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText('Employee not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
