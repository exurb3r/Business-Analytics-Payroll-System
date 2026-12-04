import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar/Navbar.jsx';
import { Sidebar } from '../components/common/Sidebar/Sidebar.jsx';
import { ROUTES } from '../config/routes.js';
import { navigationForRole } from '../config/navigation.js';
import { useAuth } from '../features/auth/hooks/useAuth.js';
import styles from './DashboardLayout.module.css';

export function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const items = navigationForRole(user?.role);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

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
    <div className={styles.shell} data-app-shell="true">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Sidebar
        items={items}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <div className={styles.main}>
        <Navbar
          email={user?.email}
          role={user?.role}
          onMenu={() => setMenuOpen(true)}
          onSignOut={handleSignOut}
          signingOut={signingOut}
          menuOpen={menuOpen}
        />
        <main id="main-content" className={styles.content}>
          {children}
        </main>
      </div>
    </div>
  );
}
