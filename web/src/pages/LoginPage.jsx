import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { ErrorMessage } from '../components/common';
import { Icon, Logo } from '../components/icons';

const YEAR = new Date().getFullYear();
const FEATURES = [
  { icon: 'list', title: 'Transaction logs', text: 'Every transfer in and out of your bank, with filters.' },
  { icon: 'chart', title: 'Cash reports', text: 'Daily, weekly and monthly totals, with CSV export.' },
  { icon: 'users', title: 'Banks & users', text: 'Create banks and staff, reset passwords, audit activity.' },
];
import { HOME_BY_ROLE, useAuth } from '../auth/useAuth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Client-side checks mirror the server's LoginRequest rules; the server validates again.
function validate({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(email.trim()) || email.length > 256) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  else if (password.length < 8 || password.length > 100) errors.password = 'Password must be 8-100 characters.';
  return errors;
}

export default function LoginPage() {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (user && HOME_BY_ROLE[user.role]) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    try {
      const u = await login(form.email.trim(), form.password);
      const home = HOME_BY_ROLE[u.role];
      if (!home) {
        logout();
        setError(new ApiError('Customers sign in through the mobile app.'));
        return;
      }
      const from = location.state?.from;
      navigate(from?.startsWith(home) ? from : home, { replace: true });
    } catch (err) {
      setError(err);
      const fe = err.fieldErrors ?? {};
      setFieldErrors({ email: fe.Email?.[0], password: fe.Password?.[0] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <header className="auth-top">
        <div className="brand">
          <Logo size={40} />
          <span className="brand-text">
            <span className="brand-name">Banking App</span>
            <span className="brand-sub">Bank &amp; Admin portal</span>
          </span>
        </div>
        <span className="auth-pill"><Icon name="lock" size={14} /> Secure sign-in</span>
      </header>

      <main className="auth-main">
        <section className="auth-intro">
          <span className="auth-eyebrow">For bank staff and administrators</span>
          <h1>Banking operations, in one secure place.</h1>
          <p>Monitor every transaction, run cash-in and cash-out reports, and manage banks and users from a single portal.</p>
          <div className="auth-features">
            {FEATURES.map((f) => (
              <div className="auth-feature" key={f.title}>
                <span className="auth-feature-icon"><Icon name={f.icon} /></span>
                <strong>{f.title}</strong>
                <span>{f.text}</span>
              </div>
            ))}
          </div>
        </section>

        <form className="auth-card" onSubmit={onSubmit} noValidate>
          <div className="auth-card-head">
            <Logo size={44} />
            <h2>Sign in</h2>
            <p className="muted">Use your work email and password.</p>
          </div>
          <ErrorMessage error={error} />

          <label htmlFor="email">Email address</label>
          <div className="input-icon">
            <Icon name="mail" />
            <input id="email" name="email" type="email" autoComplete="username" placeholder="name@bank.com"
              value={form.email} onChange={onChange} aria-invalid={!!fieldErrors.email} />
          </div>
          {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}

          <label htmlFor="password">Password</label>
          <div className="input-icon">
            <Icon name="lock" />
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
              placeholder="Your password" value={form.password} onChange={onChange} aria-invalid={!!fieldErrors.password} />
            <button type="button" className="input-toggle" onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
              <Icon name={showPassword ? 'eyeOff' : 'eye'} />
            </button>
          </div>
          {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}

          <button type="submit" className="auth-submit" disabled={busy}>
            {busy ? 'Signing in...' : <>Sign in <Icon name="arrowRight" size={16} /></>}
          </button>

          <div className="auth-note">
            <Icon name="phone" />
            <span>Customers sign in with the <strong>Banking App</strong> on their phone.</span>
          </div>
        </form>
      </main>

      <footer className="auth-foot">
        <span>© {YEAR} Banking App</span>
        <span><Icon name="shield" size={14} /> Role-based access · every sign-in is recorded</span>
      </footer>
    </div>
  );
}
