import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { ErrorMessage } from '../components/common';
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
    <div className="login-wrap">
      <form className="card login-card" onSubmit={onSubmit} noValidate>
        <h1>Banking Portal</h1>
        <p className="muted">Sign in as Bank staff or Admin</p>
        <ErrorMessage error={error} />

        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" value={form.email} onChange={onChange}
          aria-invalid={!!fieldErrors.email} />
        {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}

        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" value={form.password}
          onChange={onChange} aria-invalid={!!fieldErrors.password} />
        {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}

        <button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </div>
  );
}
