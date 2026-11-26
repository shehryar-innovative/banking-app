import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

const NAV = {
  Admin: [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/banks', label: 'Banks' },
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/audit-log', label: 'Audit log' },
  ],
  Bank: [
    { to: '/bank', label: 'Dashboard', end: true },
    { to: '/bank/transactions', label: 'Transactions' },
    { to: '/bank/reports', label: 'Cash reports' },
  ],
};

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Banking Portal</span>
        <nav>
          {(NAV[user.role] ?? []).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>
          ))}
        </nav>
        <span className="who">
          {user.fullName} <span className="badge">{user.role}</span>
        </span>
        <button className="link" onClick={onLogout}>Sign out</button>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
