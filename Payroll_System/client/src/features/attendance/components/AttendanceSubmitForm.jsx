import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Checkbox } from '../../../components/ui/Checkbox/Checkbox.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Modal } from '../../../components/ui/Modal/Modal.jsx';
import { Textarea } from '../../../components/ui/Textarea/Textarea.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';
import { todayKey } from '../../../utils/formatDate.js';

function initialForm(record) {
  if (!record) {
    return {
      date: todayKey(),
      timeIn: '08:00',
      timeOut: '17:00',
      breakMinutes: 60,
      isAbsent: false,
      note: '',
    };
  }
  return {
    date: record.date,
    timeIn: record.timeIn ?? '08:00',
    timeOut: record.timeOut ?? '17:00',
    breakMinutes: record.breakMinutes ?? 60,
    isAbsent: Boolean(record.isAbsent),
    note: record.note ?? '',
  };
}

export function AttendanceSubmitForm({
  open,
  record,
  pendingDates,
  onClose,
  onSubmit,
}) {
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

  const isUpdate = !record && pendingDates.includes(form.date);

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function close() {
    if (saving) return;
    onClose();
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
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
    if (!record) payload.date = form.date;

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
      title={record || isUpdate ? 'Update attendance entry' : 'Submit attendance'}
      description={
        record
          ? 'Only pending entries can change. Saving keeps the entry pending for review.'
          : 'Approved or rejected entries cannot be replaced online.'
      }
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="my-attendance-form" loading={saving}>
            {record ? 'Save changes' : isUpdate ? 'Update entry' : 'Submit attendance'}
          </Button>
        </>
      }
    >
      <form id="my-attendance-form" className="stack" onSubmit={submit}>
        {formError ? (
          <div className="form-error" role="alert">
            {formError}
          </div>
        ) : null}

        <div className="form-grid">
          <DatePicker
            label="Date"
            value={form.date}
            max={todayKey()}
            error={errors.date}
            onChange={(event) => set('date', event.target.value)}
            disabled={Boolean(record)}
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

        {isUpdate ? (
          <p className="callout">
            A pending entry already exists for this date. Saving updates that entry instead of
            creating a second one.
          </p>
        ) : null}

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

        <Textarea
          label="Note"
          hint="Optional context for the reviewer."
          value={form.note}
          error={errors.note}
          onChange={(event) => set('note', event.target.value)}
        />
      </form>
    </Modal>
  );
}
