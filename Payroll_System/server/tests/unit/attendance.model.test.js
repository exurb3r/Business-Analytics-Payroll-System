import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Attendance } from '../../src/modules/attendance/attendance.model.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Attendance.init();
}, 120000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

function attendanceInput(overrides = {}) {
  return {
    employeeId: new mongoose.Types.ObjectId(),
    dateKey: '2026-12-01',
    timeIn: '08:00',
    timeOut: '17:00',
    breakMinutes: 60,
    isAbsent: false,
    minutesWorked: 480,
    lateMinutes: 0,
    undertimeMinutes: 0,
    overtimeMinutes: 0,
    nightDiffMinutes: 0,
    ...overrides,
  };
}

describe('Attendance model', () => {
  it('derives date from dateKey at UTC midnight', async () => {
    const record = await Attendance.create(attendanceInput());

    expect(record.date.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects a duplicate employee and date', async () => {
    const employeeId = new mongoose.Types.ObjectId();
    await Attendance.create(attendanceInput({ employeeId }));

    await expect(
      Attendance.create(attendanceInput({ employeeId }))
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('normalizes an absent row to null times and zero minutes', async () => {
    const record = await Attendance.create(
      attendanceInput({
        isAbsent: true,
        timeIn: '08:00',
        timeOut: '17:00',
        minutesWorked: 480,
        lateMinutes: 10,
        undertimeMinutes: 20,
        overtimeMinutes: 30,
        nightDiffMinutes: 40,
      })
    );

    expect(record.timeIn).toBeNull();
    expect(record.timeOut).toBeNull();
    expect(record.minutesWorked).toBe(0);
    expect(record.lateMinutes).toBe(0);
    expect(record.undertimeMinutes).toBe(0);
    expect(record.overtimeMinutes).toBe(0);
    expect(record.nightDiffMinutes).toBe(0);
  });

  it('rejects an invalid dateKey and time', async () => {
    const badDate = new Attendance(attendanceInput({ dateKey: '2026-02-30' }));
    await expect(badDate.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });

    const badTime = new Attendance(attendanceInput({ timeIn: '8:00' }));
    await expect(badTime.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  it('requires both times unless the row is absent', async () => {
    const record = new Attendance(attendanceInput({ timeOut: null }));

    await expect(record.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });
});
