import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

/** Shows an ApiError with its support reference (correlation ID). */
export function ErrorMessage({ error }) {
  if (!error) return null;
  return (
    <div className="alert" role="alert">
      {error.message}
      {error.correlationId && <div className="alert-ref">Reference: {error.correlationId}</div>}
    </div>
  );
}

/** Route guard: must be signed in with one of the given roles. The server enforces the same rule. */
export function RequireRole({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(user.role)) return <Navigate to="/forbidden" replace />;
  return children;
}

export function StatCard({ label, value }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
