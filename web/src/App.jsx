import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { HOME_BY_ROLE, useAuth } from './auth/useAuth';
import { RequireRole } from './components/common';
import PortalLayout from './components/PortalLayout';
import LoginPage from './pages/LoginPage';
import AdminHome from './pages/admin/AdminHome';
import AuditLogPage from './pages/admin/AuditLogPage';
import BanksPage from './pages/admin/BanksPage';
import UsersPage from './pages/admin/UsersPage';
import BankHome from './pages/bank/BankHome';
import CashReportPage from './pages/bank/CashReportPage';
import TransactionsPage from './pages/bank/TransactionsPage';

function Home() {
  const { user } = useAuth();
  return <Navigate to={(user && HOME_BY_ROLE[user.role]) || '/login'} replace />;
}

function Message({ title, text }) {
  return (
    <div className="login-wrap">
      <div className="card login-card">
        <h1>{title}</h1>
        <p className="muted">{text}</p>
        <Link to="/">Go to my home page</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forbidden" element={<Message title="Access denied" text="You do not have access to that page." />} />

      <Route path="/admin" element={<RequireRole roles={['Admin']}><PortalLayout /></RequireRole>}>
        <Route index element={<AdminHome />} />
        <Route path="banks" element={<BanksPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="audit-log" element={<AuditLogPage />} />
      </Route>

      <Route path="/bank" element={<RequireRole roles={['Bank']}><PortalLayout /></RequireRole>}>
        <Route index element={<BankHome />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="reports" element={<CashReportPage />} />
      </Route>

      <Route path="/" element={<Home />} />
      <Route path="*" element={<Message title="Page not found" text="That page does not exist." />} />
    </Routes>
  );
}
