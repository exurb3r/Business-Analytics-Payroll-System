import { useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';

export function ChangePasswordForm({ onSubmit, loading = false, error = '' }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setLocalError('');

    if (newPassword.length < 12) {
      setLocalError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('The new passwords do not match.');
      return;
    }

    onSubmit({ currentPassword, newPassword });
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <ul className="auth-rules">
        <li>Use at least 12 characters.</li>
        <li>Choose a password different from your temporary one.</li>
        <li>You will be signed in again after the change.</li>
      </ul>

      <Input
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        required
      />
      <Input
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        required
      />
      <Input
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
        required
      />

      {localError || error ? (
        <p className="form-error" role="alert">
          {localError || error}
        </p>
      ) : null}

      <Button
        type="submit"
        className="auth-submit"
        loading={loading}
        disabled={loading}
      >
        Change password
      </Button>
    </form>
  );
}
