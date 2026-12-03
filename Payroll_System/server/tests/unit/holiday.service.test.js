import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { seedSettings } from '../../src/modules/settings/settings.seed.js';
import {
  getHolidaysForYear,
  resolveDayType,
} from '../../src/modules/settings/holiday.service.js';
import { User } from '../../src/modules/users/user.model.js';
import { Employee } from '../../src/modules/employees/employee.model.js';
import { Attendance } from '../../src/modules/attendance/attendance.model.js';
import { approve } from '../../src/modules/attendance/attendance.service.js';
import { ROLES } from '../../src/shared/constants/roles.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Promise.all([
    User.init(),
    Employee.init(),
    Attendance.init(),
    Settings.init(),
  ]);
  await seedSettings();
}, 120000);

afterEach(async () => {
  await clearTestDb();
  await seedSettings();
});

afterAll(async () => {
  await disconnectTestDb();
});

const schedule = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: false,
};

describe('holiday resolution', () => {
  it('resolves Christmas as a regular holiday at 2.0', async () => {
    expect(
      await resolveDayType({ dateKey: '2026-12-25', schedule })
    ).toEqual({
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    });
  });

  it('resolves a Sunday outside the schedule as a rest day at 1.3', async () => {
    expect(
      await resolveDayType({ dateKey: '2026-11-29', schedule })
    ).toEqual({
      dayType: 'rest_day',
      dayMultiplier: 1.3,
    });
  });

  it('keeps a normal Tuesday regular at 1.0', async () => {
    expect(
      await resolveDayType({ dateKey: '2026-12-01', schedule })
    ).toEqual({
      dayType: 'regular',
      dayMultiplier: 1,
    });
  });

  it('returns the year holiday list', async () => {
    const holidays = await getHolidaysForYear(2026);

    expect(holidays).toHaveLength(7);
    expect(holidays.map((entry) => entry.date)).toContain('2026-12-25');
    expect(holidays.find((entry) => entry.date === '2026-12-25')).toMatchObject({
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    });
  });

  it('persists the resolved day type when approving attendance', async () => {
    const admin = await User.create({
      email: 'admin@example.com',
      passwordHash: 'test-hash',
      role: ROLES.ADMIN,
    });
    const employeeUser = await User.create({
      email: 'employee@example.com',
      passwordHash: 'test-hash',
      role: ROLES.USER,
    });
    const employee = await Employee.create({
      userId: employeeUser._id,
      employeeNo: 'EMP-001',
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      department: 'Finance',
      position: 'Officer',
      employmentType: 'full-time',
      dateHired: new Date('2026-01-01T00:00:00.000Z'),
      payType: 'monthly',
      baseRateMinor: 2_600_000,
      schedule,
    });
    const attendance = await Attendance.create({
      employeeId: employee._id,
      dateKey: '2026-12-25',
      timeIn: '08:00',
      timeOut: '17:00',
      breakMinutes: 60,
      status: 'pending',
      source: 'self',
    });

    const approved = await approve(attendance._id, {
      actorId: String(admin._id),
      ip: '',
      requestId: '',
    });

    expect(approved).toMatchObject({
      status: 'approved',
      dayType: 'regular_holiday',
      dayMultiplier: 2,
    });
  });
});
