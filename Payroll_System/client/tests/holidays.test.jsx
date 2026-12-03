import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidaysPage } from '../src/features/settings/pages/HolidaysPage.jsx';
import { settingsApi } from '../src/features/settings/api/settings.api.js';
import { navigationForRole } from '../src/config/navigation.js';
import { formatDate, todayKey } from '../src/utils/formatDate.js';

vi.mock('../src/features/settings/api/settings.api.js', () => ({
  settingsApi: {
    holidays: vi.fn(),
  },
}));

const HOLIDAYS_2026 = {
  year: 2026,
  holidays: [
    {
      date: '2026-12-25',
      name: 'Christmas Day',
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    },
    {
      date: '2026-12-30',
      name: 'Rizal Day',
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <HolidaysPage />
    </MemoryRouter>
  );
}

describe('holidays page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the server holiday list with day type and multiplier', async () => {
    settingsApi.holidays.mockResolvedValue(HOLIDAYS_2026);
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Holidays' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Christmas Day')).toBeInTheDocument();
    expect(screen.getByText(formatDate('2026-12-25'))).toBeInTheDocument();
    expect(screen.getAllByText('Regular holiday')).toHaveLength(2);
    expect(screen.getAllByText('2×')).toHaveLength(2);
    expect(screen.getByText('2 holidays shown.')).toBeInTheDocument();
    expect(settingsApi.holidays).toHaveBeenCalledWith(
      Number(todayKey().slice(0, 4))
    );
  });

  it('loads another year and shows its empty state', async () => {
    settingsApi.holidays.mockImplementation((year) =>
      Promise.resolve(year === 2026 ? HOLIDAYS_2026 : { year, holidays: [] })
    );
    renderPage();

    expect(await screen.findByText('Christmas Day')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Year'), '2027');

    expect(await screen.findByText('No holidays for 2027')).toBeInTheDocument();
    expect(settingsApi.holidays).toHaveBeenCalledWith(2027);
  });

  it('is available in both role navigations', () => {
    for (const role of ['admin', 'user']) {
      expect(
        navigationForRole(role).find((item) => item.to === '/holidays')
      ).toBeTruthy();
    }
  });
});
