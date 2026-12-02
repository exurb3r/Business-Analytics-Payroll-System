import { toMinutes } from '../../shared/utils/dates.js';

const DAY_MINUTES = 24 * 60;
const NIGHT_START = 22 * 60;
const NIGHT_END = 30 * 60;

function zeroMinutes() {
  return {
    minutesWorked: 0,
    lateMinutes: 0,
    undertimeMinutes: 0,
    overtimeMinutes: 0,
    nightDiffMinutes: 0,
  };
}

function nightDiffMinutes(timeIn, timeOut) {
  let total = 0;

  for (const offset of [-1, 0, 1]) {
    const windowStart = offset * DAY_MINUTES + NIGHT_START;
    const windowEnd = offset * DAY_MINUTES + NIGHT_END;
    total += Math.max(
      0,
      Math.min(timeOut, windowEnd) - Math.max(timeIn, windowStart)
    );
  }

  return total;
}

export function computeMinutes({
  schedule,
  timeIn,
  timeOut,
  breakMinutes = 0,
  isAbsent = false,
}) {
  if (isAbsent) return zeroMinutes();
  if (!schedule) throw new Error('schedule is required');

  const actualIn = toMinutes(timeIn);
  let actualOut = toMinutes(timeOut);

  if (actualOut <= actualIn) {
    if (!schedule.nightShift) {
      throw new Error(
        'timeOut must be after timeIn unless the schedule is a night shift'
      );
    }
    actualOut += DAY_MINUTES;
  }

  const scheduledIn = toMinutes(schedule.startTime);
  let scheduledOut = toMinutes(schedule.endTime);
  if (schedule.nightShift && scheduledOut <= scheduledIn) {
    scheduledOut += DAY_MINUTES;
  }

  const actualBreak = Math.max(0, Number(breakMinutes) || 0);
  const scheduledBreak = Math.max(0, Number(schedule.breakMinutes) || 0);

  const lateMinutes = Math.max(0, actualIn - scheduledIn);
  const undertimeMinutes = Math.max(0, scheduledOut - actualOut);
  const rawOvertime = Math.max(0, actualOut - scheduledOut);
  const breakOverrun = Math.max(0, actualBreak - scheduledBreak);
  const overtimeMinutes = Math.max(0, rawOvertime - breakOverrun);
  const minutesWorked = Math.max(0, actualOut - actualIn - actualBreak);

  return {
    minutesWorked,
    lateMinutes,
    undertimeMinutes,
    overtimeMinutes,
    nightDiffMinutes: nightDiffMinutes(actualIn, actualOut),
  };
}
