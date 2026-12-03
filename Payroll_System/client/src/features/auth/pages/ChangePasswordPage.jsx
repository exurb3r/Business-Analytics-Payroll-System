import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ROUTES } from '../../../config/routes.js';
import { useAuth } from '../hooks/useAuth.js';
import { safeNext } from '../redirect.js';
import { ChangePasswordForm } from '../components/ChangePasswordForm.jsx';

function errorMessage(requestError) {
  if (requestError.code === 'INVALID_CREDENTIALS') {
    return 'Current password is incorrect.';
  }
  if (requestError.code === 'VALIDATION_ERROR' && requestError.details?.length) {
    return requestError.details[0].message;
  }
  return requestError.message || 'Unable to change the password right now.';
}

export function ChangePasswordPage() {
  const { user, changePassword, login, clearSession } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const next = safeNext(searchParams.get('next'));

  async function handleSubmit(values) {
    setError('');
    setLoading(true);
    try {
      await changePassword(values);
      // The server revokes the old session. Sign in again before clearing the
      // local user, otherwise the route guard briefly redirects through login.
      try {
        await login({ email: user.email, password: values.newPassword });
        navigate(next, { replace: true });
      } catch {
        clearSession();
        navigate(`${ROUTES.login}?changed=1`, { replace: true });
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack auth-stack">
      <header className="auth-heading">
        <h1>Change password</h1>
        <p>
          {user?.mustChangePassword
            ? 'Your temporary password must be changed before you can continue.'
            : 'Choose a new password for your account.'}
        </p>
      </header>

      <ChangePasswordForm
        onSubmit={handleSubmit}
        loading={loading}
        error={error}
      />
    </div>
  );
}
