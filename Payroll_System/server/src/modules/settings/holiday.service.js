import { dayOfWeekKey } from '../../shared/utils/dates.js';
import { resolveSettings } from './settings.service.js';

export async function resolveDayType({ dateKey, schedule }) {
  const { values } = await resolveSettings(dateKey);
  const holiday = (values.holidays ?? []).find((entry) => entry.date === dateKey);

  if (holiday) {
    return {
      dayType: holiday.dayType,
      dayMultiplier: values.dayMultipliers[holiday.dayType] ?? 1,
    };
  }

  const weekday = dayOfWeekKey(dateKey);
  if (!Array.isArray(schedule?.workDays) || !schedule.workDays.includes(weekday)) {
    return {
      dayType: 'rest_day',
      dayMultiplier: values.dayMultipliers.rest_day,
    };
  }

  return {
    dayType: 'regular',
    dayMultiplier: values.dayMultipliers.regular,
  };
}

export async function getHolidaysForYear(year) {
  const { values } = await resolveSettings(`${year}-12-31`);
  return (values.holidays ?? [])
    .filter((entry) => String(entry.date).startsWith(`${year}-`))
    .map((entry) => ({
      ...entry,
      dayMultiplier: values.dayMultipliers[entry.dayType] ?? 1,
    }));
}
