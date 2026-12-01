import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../lib/apiClient.js';
import { useAuth } from '../AuthContext.jsx';

export function ChangePasswordPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.patch('/users/me/password', { currentPassword, newPassword });
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card card" aria-labelledby="change-password-title">
        <p className="eyebrow">Account security</p>
        <h1 id="change-password-title">Change password</h1>
        <p>Your administrator created a temporary password. Choose a new one to continue.</p>

        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="current-password">Current password</label>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />

          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />

          <label htmlFor="confirm-password">Confirm new password</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />

          {error ? <p className="form-error" role="alert">{error}</p> : null}

          <button className="button-primary" type="submit" disabled={loading}>
            {loading ? 'Saving…' : 'Change password'}
          </button>
        </form>
      </section>
    </main>
  );
}
