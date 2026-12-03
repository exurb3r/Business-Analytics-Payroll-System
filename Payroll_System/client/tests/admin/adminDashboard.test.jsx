import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboardPage } from '../../src/features/dashboard/pages/AdminDashboardPage.jsx';
import { dashboardApi } from '../../src/features/dashboard/api/dashboard.api.js';
import { formatDate } from '../../src/utils/formatDate.js';

vi.mock('../../src/features/dashboard/api/dashboard.api.js', () => ({
  dashboardApi: { me: vi.fn(), admin: vi.fn() },
}));

const SUMMARY = {
  headcount: 14,
  activeEmployees: 12,
  pendingAttendance: 3,
  currentRun: {
    id: 'r1',
    status: 'calculated',
    periodLabel: '2026-12',
    netMinor: 1234500,
  },
  upcomingPayDate: '2027-01-05',
  monthToDate: { approvedDays: 42, overtimeMinutes: 90 },
  recentAudit: [
    {
      id: 'a1',
      action: 'payroll.calculate',
      entity: 'payroll',
      entityId: 'r1',
      actorEmail: 'admin@example.com',
      createdAt: '2026-12-03T10:00:00.000Z',
    },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminDashboardPage />
    </MemoryRouter>
  );
}

describe('admin dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders server counts, the current run, and the next lifecycle action', async () => {
    dashboardApi.admin.mockResolvedValue(SUMMARY);
    renderPage();

    expect(await screen.findByText('14')).toBeInTheDocument();
    expect(screen.getByText('12 active')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(formatDate('2027-01-05'))).toBeInTheDocument();
    expect(screen.getByText('42 days')).toBeInTheDocument();
    expect(screen.getByText('1h 30m overtime')).toBeInTheDocument();
    expect(screen.getByText('2026-12')).toBeInTheDocument();
    expect(screen.getByText('calculated')).toBeInTheDocument();
    expect(screen.getByText(/12,345.00/)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Approve run' })).toHaveAttribute(
      'href',
      '/admin/payroll/r1'
    );
    expect(screen.getByRole('link', { name: 'Review pending' })).toHaveAttribute(
      'href',
      '/admin/attendance?status=pending'
    );
    expect(screen.getByText('payroll.calculate')).toBeInTheDocument();
    expect(screen.getByText(/admin@example.com/)).toBeInTheDocument();
    expect(screen.getByText('View full audit log')).toHaveAttribute(
      'href',
      '/admin/audit'
    );
  });

  it('offers Create run and explains the first step when no run exists', async () => {
    dashboardApi.admin.mockResolvedValue({
      ...SUMMARY,
      currentRun: null,
      recentAudit: [],
    });
    renderPage();

    expect(await screen.findByText('No payroll run yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create run' })).toHaveAttribute(
      'href',
      '/admin/payroll'
    );
    expect(screen.getByText('No audit entries yet.')).toBeInTheDocument();
  });
});
