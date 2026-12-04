import { LogOut, Menu } from 'lucide-react';
import { Badge } from '../../ui/Badge/Badge.jsx';
import { Button } from '../../ui/Button/Button.jsx';
import styles from './Navbar.module.css';

export function Navbar({
  email,
  role,
  onMenu,
  onSignOut,
  signingOut,
  menuOpen,
}) {
  return (
    <header className={styles.navbar} data-app-chrome="true">
      <button
        type="button"
        className={styles.menu}
        onClick={onMenu}
        aria-label="Open navigation"
        aria-controls="app-sidebar"
        aria-expanded={menuOpen}
      >
        <Menu size={20} aria-hidden="true" />
      </button>

      <div className={styles.context}>
        <span className={styles.eyebrow}>Payroll workspace</span>
        <span className={styles.session}>
          {email}
          <Badge tone={role === 'admin' ? 'ink' : 'muted'}>{role}</Badge>
        </span>
      </div>

      <Button
        variant="ghost"
        size="sm"
        loading={signingOut}
        onClick={onSignOut}
      >
        <LogOut size={15} aria-hidden="true" />
        Sign out
      </Button>
    </header>
  );
}
