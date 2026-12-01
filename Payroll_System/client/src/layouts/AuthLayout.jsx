import { Link } from 'react-router-dom';
import { ROUTES } from '../config/routes.js';

export function AuthLayout({ children }) {
  return (
    <main className="auth-shell">
      <div className="auth-card card">
        <Link className="auth-brand" to={ROUTES.home}>
          Payroll System
        </Link>
        {children}
      </div>
    </main>
  );
}
