import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Employee } from '../../src/modules/employees/employee.model.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
} from '../setup/memoryServer.js';

beforeAll(async () => {
  await connectTestDb();
  await Employee.init();
}, 120000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

function employeeInput(overrides = {}) {
  return {
    userId: new mongoose.Types.ObjectId(),
    employeeNo: 'EMP-0001',
    firstName: 'Juan',
    lastName: 'Dela Cruz',
    department: 'Finance',
    position: 'Payroll Officer',
    employmentType: 'full-time',
    dateHired: new Date('2026-01-15T00:00:00.000Z'),
    payType: 'monthly',
    baseRateMinor: 2600000,
    schedule: {
      workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
      startTime: '08:00',
      endTime: '17:00',
      breakMinutes: 60,
      hoursPerDay: 8,
      nightShift: false,
    },
    ...overrides,
  };
}

describe('Employee model', () => {
  it('requires at least one working day', async () => {
    const employee = new Employee(
      employeeInput({
        schedule: {
          workDays: [],
          startTime: '08:00',
          endTime: '17:00',
          breakMinutes: 60,
          hoursPerDay: 8,
        },
      })
    );

    await expect(employee.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  it('rejects a fractional base rate', async () => {
    const employee = new Employee(employeeInput({ baseRateMinor: 1234.56 }));

    await expect(employee.validate()).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  it('hides bank details by default and from JSON', async () => {
    const created = await Employee.create(
      employeeInput({
        bank: {
          bankName: 'BPI',
          accountName: 'Juan Dela Cruz',
          accountNumberEncrypted: 'v1:encrypted',
        },
      })
    );

    const plain = await Employee.findById(created._id);
    expect(plain.bank).toBeUndefined();
    expect(created.toJSON().bank).toBeUndefined();

    const withBank = await Employee.findById(created._id).select('+bank');
    expect(withBank.bank.bankName).toBe('BPI');
  });

  it('rejects a duplicate employee number', async () => {
    await Employee.create(employeeInput());

    await expect(
      Employee.create(employeeInput({ userId: new mongoose.Types.ObjectId() }))
    ).rejects.toMatchObject({ code: 11000 });
  });
});
