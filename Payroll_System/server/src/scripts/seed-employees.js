import { pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../modules/users/user.model.js';
import { Employee } from '../modules/employees/employee.model.js';
import { hashPassword } from '../modules/auth/auth.password.js';
import { normalizeEmail } from '../modules/auth/auth.service.js';
import { ROLES } from '../shared/constants/roles.js';
import { utcMidnight } from '../shared/utils/dates.js';

// Demo records only. Replace or remove before production.
export const DEMO_EMPLOYEES = Object.freeze([
  {
    email: 'ana.reyes@example.com',
    employeeNo: 'EMP-DEMO-001',
    firstName: 'Ana',
    middleName: 'D.',
    lastName: 'Reyes',
    department: 'Information Technology',
    position: 'Software Engineer',
    employmentType: 'full-time',
    dateHired: '2026-01-05',
    payType: 'monthly',
    baseRateMinor: 4_500_000,
    contact: { phone: '+63 917 100 0001', address: 'Makati City' },
    taxStatus: 'single',
  },
  {
    email: 'ben.cruz@example.com',
    employeeNo: 'EMP-DEMO-002',
    firstName: 'Ben',
    middleName: 'S.',
    lastName: 'Cruz',
    department: 'Finance',
    position: 'Accountant',
    employmentType: 'full-time',
    dateHired: '2026-02-16',
    payType: 'monthly',
    baseRateMinor: 3_800_000,
    contact: { phone: '+63 917 100 0002', address: 'Quezon City' },
    taxStatus: 'married',
  },
  {
    email: 'carla.santos@example.com',
    employeeNo: 'EMP-DEMO-003',
    firstName: 'Carla',
    middleName: 'M.',
    lastName: 'Santos',
    department: 'Operations',
    position: 'HR Officer',
    employmentType: 'full-time',
    dateHired: '2026-03-02',
    payType: 'monthly',
    baseRateMinor: 3_500_000,
    contact: { phone: '+63 917 100 0003', address: 'Pasig City' },
    taxStatus: 'single',
  },
]);

const DEFAULT_SCHEDULE = Object.freeze({
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  hoursPerDay: 8,
  nightShift: false,
});

function employeeDocument(sample, userId) {
  return {
    userId,
    employeeNo: sample.employeeNo,
    firstName: sample.firstName,
    middleName: sample.middleName ?? '',
    lastName: sample.lastName,
    department: sample.department,
    position: sample.position,
    employmentType: sample.employmentType ?? 'full-time',
    dateHired: utcMidnight(sample.dateHired),
    payType: sample.payType,
    baseRateMinor: sample.baseRateMinor,
    schedule: { ...DEFAULT_SCHEDULE, workDays: [...DEFAULT_SCHEDULE.workDays] },
    contact: { ...sample.contact },
    taxStatus: sample.taxStatus ?? 'single',
    status: 'active',
  };
}

export async function seedEmployees({ password, samples = DEMO_EMPLOYEES } = {}) {
  if (!password || String(password).length < 12) {
    throw new Error('EMPLOYEE_SEED_PASSWORD must be at least 12 characters');
  }

  const passwordHash = await hashPassword(password);
  const result = { created: 0, skipped: 0 };

  for (const sample of samples) {
    const email = normalizeEmail(sample.email);
    let user = await User.findOne({ email });
    let createdUser = false;

    if (user && user.role !== ROLES.USER) {
      result.skipped += 1;
      console.warn(`[seed-employees] skipped ${email}: account is not an employee`);
      continue;
    }

    if (!user) {
      user = await User.create({
        email,
        passwordHash,
        role: ROLES.USER,
        isActive: true,
        mustChangePassword: true,
      });
      createdUser = true;
    }

    const existing = await Employee.findOne({
      $or: [{ employeeNo: sample.employeeNo }, { userId: user._id }],
    });
    if (existing) {
      result.skipped += 1;
      continue;
    }

    try {
      await Employee.create(employeeDocument(sample, user._id));
      result.created += 1;
    } catch (error) {
      if (createdUser) await User.deleteOne({ _id: user._id });
      throw error;
    }
  }

  return result;
}

async function main() {
  if (!env.employeeSeedPassword) {
    console.error('[seed-employees] EMPLOYEE_SEED_PASSWORD is required');
    process.exitCode = 1;
    return;
  }

  await connectDatabase();
  try {
    const result = await seedEmployees({ password: env.employeeSeedPassword });
    console.log(
      `[seed-employees] created ${result.created}, skipped ${result.skipped}`
    );
    console.warn(
      '[seed-employees] DEMO employees use @example.com addresses; remove or replace them before production.'
    );
  } finally {
    await disconnectDatabase();
  }
}

const isDirectRun =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  main().catch((error) => {
    console.error(`[seed-employees] failed: ${error.message}`);
    process.exitCode = 1;
  });
}
