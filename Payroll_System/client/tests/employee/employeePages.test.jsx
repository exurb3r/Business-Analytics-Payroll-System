import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/ui/Toast/Toast.jsx';
import { AuthContext } from '../../src/features/auth/context/AuthContext.jsx';
import { EmployeeDashboardPage } from '../../src/features/dashboard/pages/EmployeeDashboardPage.jsx';
import { MyAttendancePage } from '../../src/features/attendance/pages/MyAttendancePage.jsx';
import { MyPayslipsPage } from '../../src/features/payslips/pages/MyPayslipsPage.jsx';
import { ProfilePage } from '../../src/features/profile/pages/ProfilePage.jsx';
import { ApiError } from '../../src/lib/apiClient.js';
import { dashboardApi } from '../../src/features/dashboard/api/dashboard.api.js';
import { attendanceApi } from '../../src/features/attendance/api/attendance.api.js';
import { payslipApi } from '../../src/features/payslips/api/payslip.api.js';
import { profileApi } from '../../src/features/profile/api/profile.api.js';

vi.mock('../../src/features/dashboard/api/dashboard.api.js', () => ({
  dashboardApi: { me: vi.fn() },
}));
vi.mock('../../src/features/attendance/api/attendance.api.js', () => ({
  attendanceApi: {
    listMine: vi.fn(),
    submitMine: vi.fn(),
    updateMine: vi.fn(),
  },
}));
vi.mock('../../src/features/payslips/api/payslip.api.js', () => ({
  payslipApi: {
    listMine: vi.fn(),
    get: vi.fn(),
    pdfUrl: vi.fn(),
    list: vi.fn(),
  },
}));
vi.mock('../../src/features/profile/api/profile.api.js', () => ({
  profileApi: { me: vi.fn(), updateContact: vi.fn() },
}));

const EMPLOYEE = {
  id: 'e1',
  employeeNo: 'EMP-DEMO-001',
  firstName: 'Ana',
  middleName: '',
  lastName: 'Reyes',
  email: 'ana.reyes@example.com',
  department: 'Finance',
  position: 'Analyst',
  employmentType: 'full-time',
  dateHired: '2026-01-01',
  payType: 'monthly',
  baseRateMinor: 2600000,
  taxStatus: 'single',
  status: 'active',
  contact: { phone: '0917 000 0000', address: 'Manila' },
};

function renderPage(page) {
  return render(
    <ToastProvider>
      <AuthContext.Provider
        value={{
          status: 'ready',
          user: {
            id: 'u1',
            email: 'ana.reyes@example.com',
            role: 'user',
            employeeId: 'e1',
            mustChangePassword: false,
          },
          login: vi.fn(),
          logout: vi.fn(),
          refreshUser: vi.fn(),
          changePassword: vi.fn(),
          clearSession: vi.fn(),
        }}
      >
        <MemoryRouter>{page}</MemoryRouter>
      </AuthContext.Provider>
    </ToastProvider>
  );
}

describe('employee pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the dashboard net pay, month summary, and next pay date', async () => {
    dashboardApi.me.mockResolvedValue({
      latestPayslip: {
        id: 's1',
        period: { label: '2026-12' },
        netMinor: 2500000,
        runStatus: 'paid',
      },
      attendanceThisMonth: {
        presentDays: 12,
        lateDays: 0,
        overtimeMinutes: 60,
        pendingCount: 0,
      },
      nextPayDate: '2027-01-05',
    });

    renderPage(<EmployeeDashboardPage />);

    expect(await screen.findByText('12 days')).toBeInTheDocument();
    expect(screen.getByText('1h 0m')).toBeInTheDocument();
    expect(screen.getAllByText('2026-12').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/25,000.00/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'View payslip' })).toHaveAttribute(
      'href',
      '/payslips/s1'
    );
    expect(screen.getByRole('link', { name: 'Submit attendance' })).toHaveAttribute(
      'href',
      '/attendance'
    );
  });

  it('lists only the employee payslips returned by the self endpoint', async () => {
    payslipApi.listMine.mockResolvedValue({
      data: [
        {
          id: 's1',
          period: {
            label: '2026-12',
            startDate: '2026-12-01',
            endDate: '2026-12-31',
          },
          grossMinor: 3000000,
          deductionsMinor: 500000,
          netMinor: 2500000,
          runStatus: 'paid',
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });

    renderPage(<MyPayslipsPage />);

    expect(await screen.findByRole('link', { name: '2026-12' })).toHaveAttribute(
      'href',
      '/payslips/s1'
    );
    expect(screen.getAllByText(/25,000.00/).length).toBeGreaterThan(0);
    expect(screen.getByText('paid')).toBeInTheDocument();
    expect(payslipApi.listMine).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  it('saves contact fields only from the profile page', async () => {
    profileApi.me.mockResolvedValue(EMPLOYEE);
    profileApi.updateContact.mockResolvedValue(EMPLOYEE);

    renderPage(<ProfilePage />);

    expect(await screen.findByText('EMP-DEMO-001')).toBeInTheDocument();
    expect(screen.getByText('Analyst')).toBeInTheDocument();
    const phone = screen.getByLabelText('Phone');
    expect(phone).toHaveValue('0917 000 0000');

    const user = userEvent.setup();
    await user.clear(phone);
    await user.type(phone, '0917 111 1111');
    await user.click(screen.getByRole('button', { name: 'Save contact details' }));

    await waitFor(() =>
      expect(profileApi.updateContact).toHaveBeenCalledWith({
        phone: '0917 111 1111',
        address: 'Manila',
      })
    );
    expect(profileApi.updateContact.mock.calls[0][0]).toEqual({
      phone: '0917 111 1111',
      address: 'Manila',
    });
  });

  it('corrects a pending attendance entry without creating a duplicate', async () => {
    attendanceApi.listMine.mockResolvedValue({
      data: [
        {
          id: 'a1',
          date: '2026-12-03',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
          minutesWorked: 480,
          lateMinutes: 0,
          overtimeMinutes: 0,
          status: 'pending',
          note: '',
        },
        {
          id: 'a2',
          date: '2026-12-02',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
          minutesWorked: 480,
          lateMinutes: 0,
          overtimeMinutes: 0,
          status: 'approved',
          note: '',
        },
      ],
      meta: { page: 1, limit: 20, total: 2 },
    });
    attendanceApi.updateMine.mockResolvedValue({});

    renderPage(<MyAttendancePage />);

    const editButtons = await screen.findAllByRole('button', { name: 'Edit' });
    expect(editButtons).toHaveLength(1);

    const user = userEvent.setup();
    await user.click(editButtons[0]);
    expect(
      screen.getByRole('heading', { name: 'Update attendance entry' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(attendanceApi.updateMine).toHaveBeenCalled());
    expect(attendanceApi.updateMine.mock.calls[0][0]).toBe('a1');
    expect(attendanceApi.updateMine.mock.calls[0][1]).toEqual({
      timeIn: '08:00',
      timeOut: '17:00',
      breakMinutes: 60,
      isAbsent: false,
      note: '',
    });
    expect(attendanceApi.submitMine).not.toHaveBeenCalled();
  });

  it('locks attendance changes when the server reports a locked period', async () => {
    attendanceApi.listMine.mockResolvedValue({
      data: [
        {
          id: 'a1',
          date: '2026-12-03',
          timeIn: '08:00',
          timeOut: '17:00',
          breakMinutes: 60,
          isAbsent: false,
          minutesWorked: 480,
          lateMinutes: 0,
          overtimeMinutes: 0,
          status: 'pending',
          note: '',
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
    attendanceApi.updateMine.mockRejectedValue(
      new ApiError('PAYROLL_LOCKED', 'The pay period is locked', 409)
    );

    renderPage(<MyAttendancePage />);

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText(/changes are disabled/i)
    ).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', {
      name: 'Submit attendance',
    })) {
      expect(button).toBeDisabled();
    }
  });
});
