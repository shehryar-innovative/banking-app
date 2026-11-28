import { useEffect } from 'react';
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

/** Labelled input/select with its validation message. Pass children for a <select>. */
export function Field({ label, name, error, children, ...props }) {
  const id = `f-${name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? (
        <select id={id} name={name} aria-invalid={!!error} {...props}>{children}</select>
      ) : (
        <input id={id} name={name} aria-invalid={!!error} {...props} />
      )}
      {error && <div className="field-error">{error}</div>}
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pager">
      <span className="muted">{total} result{total === 1 ? '' : 's'}</span>
      <button className="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button className="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

/** Pop-up dialog with a close (x) button; closes on Escape or backdrop click. */
export function Modal({ title, onClose, children, width = 520 }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon" onClick={onClose} aria-label="Close" autoFocus>&times;</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** In-app replacement for window.confirm (which embedded browsers may block). */
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} width={420}>
      <p>{message}</p>
      <div className="buttons modal-actions">
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
        <button type="button" className={danger ? 'danger-solid' : ''} disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function StatusBadge({ active }) {
  return <span className={`badge ${active ? 'ok' : 'off'}`}>{active ? 'Active' : 'Inactive'}</span>;
}

export function StatCard({ label, value, sub, subClass = '' }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className={`stat-sub ${subClass}`}>{sub}</div>}
    </div>
  );
}

/** Page title row: small eyebrow line, title, and optional action buttons on the right. */
export function PageHeader({ eyebrow, title, children }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}
