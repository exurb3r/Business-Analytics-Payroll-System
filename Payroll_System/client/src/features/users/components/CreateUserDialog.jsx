import { useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';
import { Modal } from '../../../components/ui/Modal/Modal.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { userApi } from '../api/user.api.js';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';

const EMPTY = { email: '', password: '', confirm: '', role: 'user' };

export function CreateUserDialog({ open, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function close() {
    if (saving) return;
    setForm(EMPTY);
    setErrors({});
    setFormError('');
    onClose();
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!form.email.trim()) nextErrors.email = 'Email is required';
    if (form.password.length < 12) {
      nextErrors.password = 'Password must be at least 12 characters';
    }
    if (form.password !== form.confirm) {
      nextErrors.confirm = 'Passwords do not match';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setFormError('');
    try {
      await userApi.create({
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      });
      setForm(EMPTY);
      setErrors({});
      onCreated?.();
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
      title="Create user"
      description="The user must change this temporary password after signing in."
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="create-user-form" loading={saving}>
            Create user
          </Button>
        </>
      }
    >
      <form id="create-user-form" className="stack" onSubmit={submit}>
        {formError ? (
          <div className="form-error" role="alert">
            {formError}
          </div>
        ) : null}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          error={errors.email}
          onChange={(event) => update('email', event.target.value)}
          required
        />
        <Input
          label="Temporary password"
          type="password"
          autoComplete="new-password"
          hint="At least 12 characters. It is never shown again."
          value={form.password}
          error={errors.password}
          onChange={(event) => update('password', event.target.value)}
          required
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          error={errors.confirm}
          onChange={(event) => update('confirm', event.target.value)}
          required
        />
        <Select
          label="Role"
          value={form.role}
          error={errors.role}
          onChange={(event) => update('role', event.target.value)}
        >
          <option value="user">Employee</option>
          <option value="admin">Admin</option>
        </Select>
      </form>
    </Modal>
  );
}
