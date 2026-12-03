import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CurrencyText } from '../../src/components/common/CurrencyText/CurrencyText.jsx';
import { QueryState } from '../../src/components/common/QueryState/QueryState.jsx';
import { parseMoneyInput } from '../../src/components/ui/MoneyInput/MoneyInput.jsx';
import { AttendanceTable } from '../../src/features/attendance/components/AttendanceTable.jsx';
import { RunActionBar } from '../../src/features/payroll/components/RunActionBar.jsx';
import { fieldErrors, firstError } from '../../src/utils/formErrors.js';

describe('money from minor units', () => {
  it('renders server amounts as pesos without recomputing', () => {
    const { container } = render(<CurrencyText minor={2600000} />);
    expect(container.textContent).toMatch(/26,000\.00/);
  });

  it('converts peso input once at submit time', () => {
    expect(parseMoneyInput('26000')).toBe(2600000);
    expect(parseMoneyInput('26,000.50')).toBe(2600050);
    expect(parseMoneyInput('not money')).toBeNull();
  });
});

describe('form error mapping', () => {
  it('maps server details to named fields and picks the first message', () => {
    const error = {
      message: 'An employee or account with this value already exists',
      details: [
        { field: 'employeeNo', message: 'already exists' },
        { field: 'baseRateMinor', message: 'must be positive' },
      ],
    };

    expect(fieldErrors(error)).toEqual({
      employeeNo: 'already exists',
      baseRateMinor: 'must be positive',
    });
    expect(firstError(error)).toBe('already exists');
  });
});

describe('list query states', () => {
  it('shows a distinct forbidden state and hides rows', () => {
    render(
      <QueryState loading={false} error={{ status: 403 }}>
        <div>employee rows</div>
      </QueryState>
    );

    expect(screen.getByText("You don't have access")).toBeInTheDocument();
    expect(screen.queryByText('employee rows')).not.toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    const onRetry = vi.fn();
    render(
      <QueryState
        loading={false}
        error={{ status: 500, message: 'Server unavailable' }}
        onRetry={onRetry}
      >
        <div>employee rows</div>
      </QueryState>
    );

    expect(screen.getByText('Could not load this page')).toBeInTheDocument();
    expect(screen.getByText('Server unavailable')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders children only when there is no loading or error', () => {
    render(
      <QueryState loading={false} error={null}>
        <div>employee rows</div>
      </QueryState>
    );

    expect(screen.getByText('employee rows')).toBeInTheDocument();
  });
});

describe('locked attendance', () => {
  const handlers = {
    onApprove: vi.fn(),
    onReject: vi.fn(),
    onCorrect: vi.fn(),
  };

  it('renders the locking run and hides actions for a locked row', () => {
    render(
      <AttendanceTable
        readOnly={false}
        {...handlers}
        rows={[
          {
            id: 'a1',
            employee: { employeeNo: 'EMP-0001', name: 'Juan Dela Cruz' },
            date: '2026-12-01',
            timeIn: '08:00',
            timeOut: '17:00',
            minutesWorked: 480,
            lateMinutes: 0,
            undertimeMinutes: 0,
            overtimeMinutes: 0,
            nightDiffMinutes: 0,
            isAbsent: false,
            status: 'approved',
            locked: true,
            lockedReason: 'Locked by payroll run run-123 (calculated).',
          },
        ]}
      />
    );

    expect(screen.getByText(/Locked by payroll run run-123/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Correct' })).not.toBeInTheDocument();
  });

  it('renders row approval as a secondary action', () => {
    render(
      <AttendanceTable
        readOnly={false}
        {...handlers}
        rows={[
          {
            id: 'a2',
            employee: { employeeNo: 'EMP-0001', name: 'Juan Dela Cruz' },
            date: '2026-12-01',
            timeIn: '08:00',
            timeOut: '17:00',
            minutesWorked: 480,
            isAbsent: false,
            status: 'pending',
            locked: false,
          },
        ]}
      />
    );

    expect(screen.getByRole('button', { name: 'Approve' })).toHaveClass('btn--secondary');
  });
});

describe('run lifecycle actions', () => {
  const handlers = {
    onCalculate: vi.fn(),
    onApprove: vi.fn(),
    onPay: vi.fn(),
  };

  it('shows calculate for a draft run', () => {
    render(<RunActionBar status="draft" busy={false} {...handlers} />);
    expect(screen.getByRole('button', { name: 'Calculate payroll' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve run' })).not.toBeInTheDocument();
  });

  it('shows approve for a calculated run', () => {
    render(<RunActionBar status="calculated" busy={false} {...handlers} />);
    expect(screen.getByRole('button', { name: 'Approve run' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Calculate payroll' })).not.toBeInTheDocument();
  });

  it('shows mark paid for an approved run', () => {
    render(<RunActionBar status="approved" busy={false} {...handlers} />);
    expect(screen.getByRole('button', { name: 'Mark paid' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve run' })).not.toBeInTheDocument();
  });

  it('shows no action for a paid run', () => {
    render(<RunActionBar status="paid" busy={false} {...handlers} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/paid and immutable/i)).toBeInTheDocument();
  });
});
