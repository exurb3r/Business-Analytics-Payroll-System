import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Modal } from '../../../components/ui/Modal/Modal.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';
import { monthStartKey, todayKey } from '../../../utils/formatDate.js';
import { payrollApi } from '../api/payroll.api.js';

function emptyForm() {
  return {
    label: '',
    startDate: monthStartKey(),
    endDate: todayKey(),
    payDate: todayKey(),
  };
}

export function CreatePayPeriodDialog({ open, onClose, onCreated }) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(emptyForm());
    setErrors({});
    setFormError('');
  }, [open]);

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
    if (!form.label.trim()) nextErrors.label = 'Label is required';
    if (!form.startDate) nextErrors.startDate = 'Start date is required';
    if (!form.endDate) nextErrors.endDate = 'End date is required';
    if (!form.payDate) nextErrors.payDate = 'Pay date is required';
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      nextErrors.endDate = 'End date must be on or after the start date';
    }
    if (form.endDate && form.payDate && form.payDate < form.endDate) {
      nextErrors.payDate = 'Pay date must be on or after the end date';
    }
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await payrollApi.createPeriod({
        label: form.label.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        payDate: form.payDate,
      });
      onCreated();
      onClose();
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
      title="New pay period"
      description="The server rejects overlapping ranges and labels."
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="pay-period-form" loading={saving}>
            Create period
          </Button>
        </>
      }
    >
      <form id="pay-period-form" className="stack" onSubmit={submit}>
        {formError ? (
          <div className="form-error" role="alert">
            {formError}
          </div>
        ) : null}
        <Input
          label="Label"
          placeholder="December 2026 — first half"
          value={form.label}
          error={errors.label}
          onChange={(event) => set('label', event.target.value)}
          required
        />
        <div className="form-grid">
          <DatePicker
            label="Start date"
            value={form.startDate}
            error={errors.startDate}
            onChange={(event) => set('startDate', event.target.value)}
            required
          />
          <DatePicker
            label="End date"
            value={form.endDate}
            error={errors.endDate}
            onChange={(event) => set('endDate', event.target.value)}
            required
          />
        </div>
        <DatePicker
          label="Pay date"
          hint="Must be on or after the end date."
          value={form.payDate}
          error={errors.payDate}
          onChange={(event) => set('payDate', event.target.value)}
          required
        />
      </form>
    </Modal>
  );
}
