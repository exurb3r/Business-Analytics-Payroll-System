import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Checkbox } from '../../../components/ui/Checkbox/Checkbox.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Modal } from '../../../components/ui/Modal/Modal.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { Textarea } from '../../../components/ui/Textarea/Textarea.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';
import { todayKey } from '../../../utils/formatDate.js';

const DAY_TYPES = [
  { value: 'regular', label: 'Regular day' },
  { value: 'rest_day', label: 'Rest day' },
  { value: 'special_working', label: 'Special working day' },
  { value: 'special_non_working', label: 'Special non-working day' },
  { value: 'regular_holiday', label: 'Regular holiday' },
];

function initialForm(record) {
  if (!record) {
    return {
      employeeId: '',
      date: todayKey(),
      timeIn: '08:00',
      timeOut: '17:00',
      breakMinutes: 60,
      isAbsent: false,
      dayType: '',
      dayMultiplier: '1',
      note: '',
    };
  }

  return {
    employeeId: record.employeeId,
    date: record.date,
    timeIn: record.timeIn ?? '08:00',
    timeOut: record.timeOut ?? '17:00',
    breakMinutes: record.breakMinutes ?? 60,
    isAbsent: Boolean(record.isAbsent),
    dayType: '',
    dayMultiplier: String(record.dayMultiplier ?? 1),
    note: record.note ?? '',
  };
}

export function AttendanceForm({ open, mode, record, employees, onClose, onSubmit }) {
  const [form, setForm] = useState(() => initialForm(record));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(record));
    setErrors({});
    setFormError('');
  }, [open, record]);

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function close() {
    if (saving) return;
    setForm(initialForm(record));
    setErrors({});
    setFormError('');
    onClose();
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (mode === 'create' && !form.employeeId) {
      nextErrors.employeeId = 'Choose an employee';
    }
    if (!form.date) nextErrors.date = 'Choose a date';
    if (!form.isAbsent) {
      if (!form.timeIn) nextErrors.timeIn = 'Time in is required';
      if (!form.timeOut) nextErrors.timeOut = 'Time out is required';
    }
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      timeIn: form.isAbsent ? null : form.timeIn,
      timeOut: form.isAbsent ? null : form.timeOut,
      breakMinutes: Number(form.breakMinutes),
      isAbsent: form.isAbsent,
      note: form.note.trim(),
    };

    if (mode === 'create') {
      payload.employeeId = form.employeeId;
      payload.date = form.date;
    }
    if (form.dayType) {
      payload.dayType = form.dayType;
      payload.dayMultiplier = Number(form.dayMultiplier);
    }

    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (error) {
      setErrors(fieldErrors(error));
      setFormError(firstError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Add attendance' : 'Correct attendance'}
      description={
        mode === 'create'
          ? 'The record is approved immediately and audited.'
          : 'The corrected record is approved and audited. Calculated periods are locked.'
      }
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="attendance-form" loading={saving}>
            {mode === 'create' ? 'Add record' : 'Save correction'}
          </Button>
        </>
      }
    >
      <form id="attendance-form" className="stack" onSubmit={submit}>
        {formError ? (
          <div className="form-error" role="alert">
            {formError}
          </div>
        ) : null}

        {mode === 'create' ? (
          <Select
            label="Employee"
            value={form.employeeId}
            error={errors.employeeId}
            onChange={(event) => set('employeeId', event.target.value)}
            required
          >
            <option value="">Choose an employee</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.employeeNo} · {employee.firstName} {employee.lastName}
              </option>
            ))}
          </Select>
        ) : null}

        <div className="form-grid">
          <DatePicker
            label="Date"
            value={form.date}
            error={errors.date}
            onChange={(event) => set('date', event.target.value)}
            disabled={mode === 'edit'}
            required
          />
          <Input
            label="Break minutes"
            type="number"
            min="0"
            max="1440"
            value={form.breakMinutes}
            error={errors.breakMinutes}
            onChange={(event) => set('breakMinutes', event.target.value)}
          />
        </div>

        <Checkbox
          label="Absent for the day"
          checked={form.isAbsent}
          onChange={(event) => set('isAbsent', event.target.checked)}
        />

        {form.isAbsent ? null : (
          <div className="form-grid">
            <Input
              label="Time in"
              type="time"
              value={form.timeIn}
              error={errors.timeIn}
              onChange={(event) => set('timeIn', event.target.value)}
              required
            />
            <Input
              label="Time out"
              type="time"
              value={form.timeOut}
              error={errors.timeOut}
              onChange={(event) => set('timeOut', event.target.value)}
              required
            />
          </div>
        )}

        <div className="form-grid">
          <Select
            label="Day type"
            hint="Leave as auto to resolve weekends and holidays."
            value={form.dayType}
            error={errors.dayType}
            onChange={(event) => set('dayType', event.target.value)}
          >
            <option value="">Auto (resolve schedule and holidays)</option>
            {DAY_TYPES.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </Select>
          {form.dayType ? (
            <Input
              label="Day multiplier"
              type="number"
              min="1"
              step="0.05"
              value={form.dayMultiplier}
              error={errors.dayMultiplier}
              onChange={(event) => set('dayMultiplier', event.target.value)}
            />
          ) : null}
        </div>

        <Textarea
          label="Note"
          hint="Optional context for the correction."
          value={form.note}
          error={errors.note}
          onChange={(event) => set('note', event.target.value)}
        />
      </form>
    </Modal>
  );
}
