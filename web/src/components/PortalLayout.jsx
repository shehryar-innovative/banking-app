import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { initials } from '../lib/format';
import { Icon } from './icons';

const NAV = {
  Admin: [
    { to: '/admin', label: 'Overview', icon: 'home', end: true },
    { to: '/admin/banks', label: 'Banks', icon: 'bank' },
    { to: '/admin/users', label: 'Users', icon: 'users' },
    { to: '/admin/audit-log', label: 'Audit log', icon: 'shield' },
  ],
  Bank: [
    { to: '/bank', label: 'Dashboard', icon: 'home', end: true },
    { to: '/bank/transactions', label: 'Transactions', icon: 'list' },
    { to: '/bank/reports', label: 'Cash reports', icon: 'chart' },
  ],
};

const SUBTITLE = { Admin: 'Admin console', Bank: 'Bank portal' };
const ROLE_LABEL = { Admin: 'Administrator', Bank: 'Bank staff' };

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span className="brand-text">
            <span className="brand-name">Banking App</span>
            <span className="brand-sub">{SUBTITLE[user.role]}</span>
          </span>
        </div>
        <nav className="side-nav" aria-label="Main">
          {(NAV[user.role] ?? []).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <Icon name={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="user-card">
          <span className="avatar" aria-hidden="true">{initials(user.fullName)}</span>
          <span className="user-text">
            <span className="user-name">{user.fullName}</span>
            <span className="user-role">{ROLE_LABEL[user.role] ?? user.role}</span>
          </span>
          <button className="icon-btn" onClick={onLogout} aria-label="Sign out" title="Sign out">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
