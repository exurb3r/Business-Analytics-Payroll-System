import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';

export function ContactForm({ employee, onSubmit }) {
  const [form, setForm] = useState({
    phone: employee?.contact?.phone ?? '',
    address: employee?.contact?.address ?? '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      phone: employee?.contact?.phone ?? '',
      address: employee?.contact?.address ?? '',
    });
    setErrors({});
    setFormError('');
  }, [employee]);

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setFormError('');
    try {
      await onSubmit({
        phone: form.phone.trim(),
        address: form.address.trim(),
      });
    } catch (error) {
      setErrors(fieldErrors(error));
      setFormError(firstError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      {formError ? (
        <div className="form-error" role="alert">
          {formError}
        </div>
      ) : null}
      <div className="form-grid">
        <Input
          label="Phone"
          value={form.phone}
          error={errors['contact.phone'] ?? errors.phone}
          onChange={(event) => set('phone', event.target.value)}
        />
        <Input
          label="Address"
          value={form.address}
          error={errors['contact.address'] ?? errors.address}
          onChange={(event) => set('address', event.target.value)}
        />
      </div>
      <p className="field__hint">
        Only phone and address can be edited here. Salary, bank, schedule, and employment status
        changes go through payroll/HR.
      </p>
      <div className="form-actions">
        <Button type="submit" loading={saving}>
          Save contact details
        </Button>
      </div>
    </form>
  );
}
