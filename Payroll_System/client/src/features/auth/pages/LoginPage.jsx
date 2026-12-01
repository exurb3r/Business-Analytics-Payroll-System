import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Spinner } from '../../../components/ui/Spinner/Spinner.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useAuth } from '../hooks/useAuth.js';
import { changePasswordPath, safeNext } from '../redirect.js';
import { LoginForm } from '../components/LoginForm.jsx';

export function LoginPage() {
  const { status, user, login } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const next = safeNext(searchParams.get('next'));
  const notice =
    searchParams.get('changed') === '1'
      ? 'Password updated. Sign in with your new password.'
      : '';

  if (status === 'loading') {
    return (
      <div className="auth-loading">
        <Spinner size="lg" label="Restoring your session" />
      </div>
    );
  }

  if (status === 'ready' && user) {
    return (
      <Navigate
        to={
          user.mustChangePassword ? changePasswordPath(next) : next
        }
        replace
      />
    );
  }

  async function handleSubmit(credentials) {
    setError('');
    setLoading(true);
    try {
      const signedIn = await login(credentials);
      if (signedIn.mustChangePassword) {
        navigate(changePasswordPath(next), { replace: true });
      } else {
        navigate(next, { replace: true });
      }
    } catch (requestError) {
      setError(
        requestError.code === 'INVALID_CREDENTIALS'
          ? 'Invalid email or password.'
          : requestError.message || 'Unable to sign in right now.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack auth-stack">
      <header className="auth-heading">
        <h1>Sign in</h1>
        <p>Use the account your payroll administrator created for you.</p>
      </header>

      <LoginForm
        onSubmit={handleSubmit}
        loading={loading}
        error={error}
        notice={notice}
      />

      <p className="auth-alt">
        Need access or forgot your password? Contact your payroll administrator.
      </p>

      <p className="auth-alt">
        <Link to={ROUTES.sessionExpired}>Session help</Link>
      </p>
    </div>
  );
}
