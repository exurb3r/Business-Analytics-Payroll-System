import { describe, expect, it } from 'vitest';
import { deriveAttendanceStatus } from '../../src/utils/status.js';

describe('deriveAttendanceStatus', () => {
  it('returns rejected and pending without flags', () => {
    expect(deriveAttendanceStatus({ status: 'rejected' })).toEqual({
      key: 'rejected',
      label: 'Rejected',
    });
    expect(deriveAttendanceStatus({ status: 'pending' })).toEqual({
      key: 'pending',
      label: 'Pending',
    });
  });

  it('returns absent for an approved absent row', () => {
    expect(deriveAttendanceStatus({ status: 'approved', isAbsent: true })).toEqual({
      key: 'absent',
      label: 'Absent',
    });
  });

  it('returns on time when every minute flag is zero', () => {
    expect(
      deriveAttendanceStatus({
        status: 'approved',
        lateMinutes: 0,
        undertimeMinutes: 0,
        overtimeMinutes: 0,
        nightDiffMinutes: 0,
      })
    ).toEqual({
      key: 'approved',
      label: 'Approved',
      flags: ['On time'],
    });
  });

  it('returns every applicable flag without precedence', () => {
    expect(
      deriveAttendanceStatus({
        status: 'approved',
        lateMinutes: 10,
        undertimeMinutes: 20,
        overtimeMinutes: 60,
        nightDiffMinutes: 30,
      })
    ).toEqual({
      key: 'approved',
      label: 'Approved',
      flags: ['Late', 'Undertime', 'Overtime', 'Night diff'],
    });
  });

  it('keeps late and overtime together', () => {
    expect(
      deriveAttendanceStatus({
        status: 'approved',
        lateMinutes: 10,
        overtimeMinutes: 60,
      }).flags
    ).toEqual(['Late', 'Overtime']);
  });
});
