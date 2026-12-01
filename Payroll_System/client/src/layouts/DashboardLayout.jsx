import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge/Badge.jsx';
import { Button } from '../components/ui/Button/Button.jsx';
import { ROUTES } from '../config/routes.js';
import { navigationForRole } from '../config/navigation.js';
import { useAuth } from '../features/auth/hooks/useAuth.js';

export function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();
  const items = navigationForRole(user?.role);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // The local session is cleared even if the server call fails.
    } finally {
      setSigningOut(false);
      navigate(ROUTES.login, { replace: true });
    }
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="dashboard-topbar">
        <Link className="brand" to={ROUTES.dashboard}>
          Payroll System
        </Link>

        <nav className="topbar-nav" aria-label="Primary">
          {items.map((item) => (
            <NavLink
              key={item.to}
              className={({ isActive }) =>
                `topbar-link${isActive ? ' is-active' : ''}`
              }
              to={item.to}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="topbar-actions">
          <span className="user-email">{user?.email}</span>
          <Badge tone="muted">{user?.role}</Badge>
          <Button
            variant="ghost"
            size="sm"
            loading={signingOut}
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>
      </header>
      <main id="main-content" className="page">
        {children}
      </main>
    </>
  );
}
