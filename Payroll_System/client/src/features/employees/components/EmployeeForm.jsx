import { useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { MoneyInput } from '../../../components/ui/MoneyInput/MoneyInput.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';
import { ScheduleEditor } from './ScheduleEditor.jsx';

const EMPTY_SCHEDULE = {
  workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
  startTime: '08:00',
  endTime: '17:00',
  hoursPerDay: 8,
  breakMinutes: 60,
  nightShift: false,
};

function emptyForm() {
  return {
    email: '',
    password: '',
    confirm: '',
    employeeNo: '',
    firstName: '',
    middleName: '',
    lastName: '',
    department: '',
    position: '',
    employmentType: 'full-time',
    dateHired: '',
    payType: 'monthly',
    baseRateMinor: null,
    taxStatus: 'single',
    schedule: { ...EMPTY_SCHEDULE, workDays: [...EMPTY_SCHEDULE.workDays] },
    contact: { phone: '', address: '' },
    bank: { bankName: '', accountName: '', accountNumber: '' },
  };
}

function initialForm(employee) {
  if (!employee) return emptyForm();
  return {
    ...emptyForm(),
    ...employee,
    schedule: {
      ...EMPTY_SCHEDULE,
      ...(employee.schedule ?? {}),
      workDays: [...(employee.schedule?.workDays ?? [])],
    },
    contact: { phone: '', address: '', ...(employee.contact ?? {}) },
    bank: { bankName: '', accountName: '', accountNumber: '' },
  };
}

export function EmployeeForm({
  mode = 'create',
  employee = null,
  onSubmit,
  onCancel,
  saving = false,
}) {
  const [form, setForm] = useState(() => initialForm(employee));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setContact(field, value) {
    setForm((current) => ({
      ...current,
      contact: { ...current.contact, [field]: value },
    }));
  }

  function setBank(field, value) {
    setForm((current) => ({
      ...current,
      bank: { ...current.bank, [field]: value },
    }));
  }

  function payload() {
    const base = {
      firstName: form.firstName.trim(),
      middleName: form.middleName.trim(),
      lastName: form.lastName.trim(),
      department: form.department.trim(),
      position: form.position.trim(),
      employmentType: form.employmentType,
      dateHired: form.dateHired,
      payType: form.payType,
      baseRateMinor: form.baseRateMinor,
      schedule: {
        workDays: form.schedule.workDays,
        startTime: form.schedule.startTime,
        endTime: form.schedule.endTime,
        hoursPerDay: Number(form.schedule.hoursPerDay),
        breakMinutes: Number(form.schedule.breakMinutes),
        nightShift: Boolean(form.schedule.nightShift),
      },
      contact: {
        phone: form.contact.phone.trim(),
        address: form.contact.address.trim(),
      },
    };

    if (mode === 'create') {
      return {
        ...base,
        email: form.email.trim(),
        password: form.password,
        employeeNo: form.employeeNo.trim(),
      };
    }

    const update = { ...base, taxStatus: form.taxStatus };
    const bank = Object.fromEntries(
      Object.entries(form.bank).filter(([, value]) => value.trim() !== '')
    );
    if (Object.keys(bank).length > 0) update.bank = bank;
    return update;
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.schedule.workDays.length === 0) {
      nextErrors['schedule.workDays'] = 'Choose at least one working day';
    }
    if (!form.baseRateMinor || form.baseRateMinor <= 0) {
      nextErrors.baseRateMinor = 'Enter a pay rate greater than zero';
    }
    if (mode === 'create') {
      if (!form.email.trim()) nextErrors.email = 'Email is required';
      if (form.password.length < 12) {
        nextErrors.password = 'Password must be at least 12 characters';
      }
      if (form.password !== form.confirm) {
        nextErrors.confirm = 'Passwords do not match';
      }
      if (!form.employeeNo.trim()) {
        nextErrors.employeeNo = 'Employee number is required';
      }
    }
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length > 0) return;

    try {
      await onSubmit(payload());
    } catch (error) {
      setErrors(fieldErrors(error));
      setFormError(firstError(error));
    }
  }

  const error = (field) => errors[field];

  return (
    <form className="stack" onSubmit={submit}>
      {formError ? (
        <div className="form-error" role="alert">
          {formError}
        </div>
      ) : null}

      {mode === 'create' ? (
        <fieldset className="form-section">
          <legend>Account</legend>
          <div className="form-grid">
            <Input
              label="Email"
              type="email"
              value={form.email}
              error={error('email')}
              onChange={(event) => set('email', event.target.value)}
              required
            />
            <Input
              label="Temporary password"
              type="password"
              hint="At least 12 characters."
              value={form.password}
              error={error('password')}
              onChange={(event) => set('password', event.target.value)}
              required
            />
            <Input
              label="Confirm password"
              type="password"
              value={form.confirm}
              error={error('confirm')}
              onChange={(event) => set('confirm', event.target.value)}
              required
            />
          </div>
        </fieldset>
      ) : null}

      <fieldset className="form-section">
        <legend>Personal</legend>
        <div className="form-grid">
          <Input
            label="First name"
            value={form.firstName}
            error={error('firstName')}
            onChange={(event) => set('firstName', event.target.value)}
            required
          />
          <Input
            label="Middle name"
            value={form.middleName}
            error={error('middleName')}
            onChange={(event) => set('middleName', event.target.value)}
          />
          <Input
            label="Last name"
            value={form.lastName}
            error={error('lastName')}
            onChange={(event) => set('lastName', event.target.value)}
            required
          />
          <Input
            label="Employee number"
            value={form.employeeNo}
            error={error('employeeNo')}
            onChange={(event) => set('employeeNo', event.target.value)}
            disabled={mode === 'edit'}
            required={mode === 'create'}
          />
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Employment</legend>
        <div className="form-grid">
          <Input
            label="Department"
            value={form.department}
            error={error('department')}
            onChange={(event) => set('department', event.target.value)}
            required
          />
          <Input
            label="Position"
            value={form.position}
            error={error('position')}
            onChange={(event) => set('position', event.target.value)}
            required
          />
          <Select
            label="Employment type"
            value={form.employmentType}
            error={error('employmentType')}
            onChange={(event) => set('employmentType', event.target.value)}
          >
            <option value="full-time">Full-time</option>
            <option value="part-time">Part-time</option>
            <option value="contractual">Contractual</option>
          </Select>
          <DatePicker
            label="Date hired"
            value={form.dateHired}
            error={error('dateHired')}
            onChange={(event) => set('dateHired', event.target.value)}
            required
          />
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Pay</legend>
        <div className="form-grid">
          <Select
            label="Pay type"
            value={form.payType}
            error={error('payType')}
            onChange={(event) => set('payType', event.target.value)}
          >
            <option value="monthly">Monthly</option>
            <option value="daily">Daily</option>
            <option value="hourly">Hourly</option>
          </Select>
          <MoneyInput
            label="Base rate"
            hint="Enter pesos; the server receives integer centavos."
            valueMinor={form.baseRateMinor}
            error={error('baseRateMinor')}
            onChangeMinor={(value) => set('baseRateMinor', value)}
            required
          />
          {mode === 'edit' ? (
            <Select
              label="Tax status"
              value={form.taxStatus}
              error={error('taxStatus')}
              onChange={(event) => set('taxStatus', event.target.value)}
            >
              <option value="single">Single</option>
              <option value="married">Married</option>
              <option value="head_of_household">Head of household</option>
            </Select>
          ) : null}
        </div>
        {mode === 'edit' ? (
          <p className="field__hint">
            Salary changes are audited and apply immediately. Existing approved payslips do not change.
          </p>
        ) : null}
      </fieldset>

      <ScheduleEditor
        value={form.schedule}
        errors={errors}
        onChange={(schedule) => set('schedule', schedule)}
      />

      <fieldset className="form-section">
        <legend>Contact</legend>
        <div className="form-grid">
          <Input
            label="Phone"
            value={form.contact.phone}
            error={error('contact.phone')}
            onChange={(event) => setContact('phone', event.target.value)}
          />
          <Input
            label="Address"
            value={form.contact.address}
            error={error('contact.address')}
            onChange={(event) => setContact('address', event.target.value)}
          />
        </div>
      </fieldset>

      {mode === 'edit' ? (
        <fieldset className="form-section">
          <legend>Bank (optional)</legend>
          <p className="field__hint">
            Leave the account number blank to keep the existing encrypted value.
          </p>
          <div className="form-grid">
            <Input
              label="Bank name"
              value={form.bank.bankName}
              error={error('bank.bankName')}
              onChange={(event) => setBank('bankName', event.target.value)}
            />
            <Input
              label="Account name"
              value={form.bank.accountName}
              error={error('bank.accountName')}
              onChange={(event) => setBank('accountName', event.target.value)}
            />
            <Input
              label="Account number"
              value={form.bank.accountNumber}
              error={error('bank.accountNumber')}
              onChange={(event) => setBank('accountNumber', event.target.value)}
              autoComplete="off"
            />
          </div>
        </fieldset>
      ) : null}

      <div className="form-actions">
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          {mode === 'create' ? 'Create employee' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
