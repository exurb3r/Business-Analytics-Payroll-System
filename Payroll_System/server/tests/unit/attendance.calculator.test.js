import { describe, expect, it } from 'vitest';
import { computeMinutes } from '../../src/modules/attendance/attendance.calculator.js';

const daySchedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: false,
};

const nightSchedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '22:00',
  endTime: '06:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: true,
};

function compute(overrides = {}) {
  return computeMinutes({
    schedule: daySchedule,
    timeIn: '08:00',
    timeOut: '17:00',
    breakMinutes: 60,
    isAbsent: false,
    ...overrides,
  });
}

describe('attendance minute engine', () => {
  it('computes an on-time full day', () => {
    expect(compute()).toEqual({
      minutesWorked: 480,
      lateMinutes: 0,
      undertimeMinutes: 0,
      overtimeMinutes: 0,
      nightDiffMinutes: 0,
    });
  });

  it('computes late arrival and overtime', () => {
    expect(compute({ timeIn: '08:10', timeOut: '18:00' })).toMatchObject({
      minutesWorked: 530,
      lateMinutes: 10,
      undertimeMinutes: 0,
      overtimeMinutes: 60,
    });
  });

  it('reduces overtime by break overrun before penalizing it', () => {
    expect(
      compute({ timeIn: '08:10', timeOut: '18:00', breakMinutes: 90 })
    ).toMatchObject({
      minutesWorked: 500,
      lateMinutes: 10,
      overtimeMinutes: 30,
    });
  });

  it('computes night diff for an overnight night shift', () => {
    expect(
      compute({
        schedule: nightSchedule,
        timeIn: '22:00',
        timeOut: '06:00',
      })
    ).toEqual({
      minutesWorked: 420,
      lateMinutes: 0,
      undertimeMinutes: 0,
      overtimeMinutes: 0,
      nightDiffMinutes: 480,
    });
  });

  it('computes night diff for an early-morning shift', () => {
    expect(
      compute({
        schedule: nightSchedule,
        timeIn: '02:00',
        timeOut: '10:00',
      })
    ).toMatchObject({
      minutesWorked: 420,
      nightDiffMinutes: 240,
    });
  });

  it('returns zeros for an absent row', () => {
    expect(
      compute({
        isAbsent: true,
        timeIn: null,
        timeOut: null,
        breakMinutes: 0,
      })
    ).toEqual({
      minutesWorked: 0,
      lateMinutes: 0,
      undertimeMinutes: 0,
      overtimeMinutes: 0,
      nightDiffMinutes: 0,
    });
  });

  it('isolates late, undertime, and late-plus-overtime combinations', () => {
    expect(compute({ timeIn: '08:10', timeOut: '17:00' })).toMatchObject({
      lateMinutes: 10,
      undertimeMinutes: 0,
      overtimeMinutes: 0,
    });
    expect(compute({ timeIn: '08:00', timeOut: '16:30' })).toMatchObject({
      lateMinutes: 0,
      undertimeMinutes: 30,
      overtimeMinutes: 0,
    });
    expect(compute({ timeIn: '08:10', timeOut: '18:00' })).toMatchObject({
      lateMinutes: 10,
      undertimeMinutes: 0,
      overtimeMinutes: 60,
    });
  });

  it('rejects an overnight row on a non-night schedule', () => {
    expect(() => compute({ timeIn: '22:00', timeOut: '06:00' })).toThrow(
      /night shift/
    );
  });
});
