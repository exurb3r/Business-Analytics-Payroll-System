import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { navigationForRole } from '../../config/navigation.js';

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const sections = navigationForRole(user?.role);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="brand-mark">₱</span>
          <span>Payroll</span>
        </div>

        <nav>
          {sections.map((section) => (
            <div key={section.label} className="nav-section">
              <p className="nav-section-label">{section.label}</p>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <button type="button" className="button-ghost sidebar-logout" onClick={handleLogout}>
          <LogOut size={16} aria-hidden="true" />
          Log out
        </button>
      </aside>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
