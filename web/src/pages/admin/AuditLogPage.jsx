import { useState } from 'react';
import { ErrorMessage, Field, PageHeader, Pager } from '../../components/common';
import { formatDateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { EARLIEST_DATE, dateRangeErrors, serverFieldErrors, todayLocal } from '../../lib/validation';

const ACTIONS = [
  'Login', 'LoginFailed', 'BankCreated', 'BankUpdated', 'UserCreated', 'UserUpdated', 'PasswordReset',
  'TransferCompleted', 'BeneficiaryAdded', 'BeneficiaryRemoved',
];
const PAGE_SIZE = 50;

/** Local calendar date (yyyy-mm-dd) -> UTC ISO string at local midnight, optionally days later. */
const toUtc = (date, addDays = 0) => {
  if (!date) return undefined;
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + addDays);
  return d.toISOString();
};

export default function AuditLogPage() {
  const [form, setForm] = useState({ from: '', to: '', action: '', userId: '' });
  const [filters, setFilters] = useState(form);
  const [formError, setFormError] = useState({});
  const [page, setPage] = useState(1);

  const { data, error, loading } = useApi('/api/admin/audit-logs', {
    from: toUtc(filters.from),
    to: toUtc(filters.to, 1), // "to" date is inclusive
    action: filters.action,
    userId: filters.userId,
    page,
    pageSize: PAGE_SIZE,
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const shown = { ...serverFieldErrors(error), ...formError };
  const apply = (e) => {
    e.preventDefault();
    const errs = dateRangeErrors(form, todayLocal());
    if (form.userId && !/^\d{1,9}$/.test(form.userId.trim())) errs.userId = 'Enter a numeric user ID.';
    setFormError(errs);
    if (Object.keys(errs).length) return;
    setFilters({ ...form, userId: form.userId.trim() });
    setPage(1);
  };

  return (
    <>
      <PageHeader eyebrow="Sign-ins and every change, with references" title="Audit log" />
      <form className="card form-row" onSubmit={apply} noValidate>
        <Field label="From" name="from" type="date" min={EARLIEST_DATE} max={form.to || todayLocal()} value={form.from} onChange={set('from')} error={shown.from} />
        <Field label="To" name="to" type="date" min={form.from || EARLIEST_DATE} max={todayLocal()} value={form.to} onChange={set('to')} error={shown.to} />
        <Field label="Action" name="action" value={form.action} onChange={set('action')}>
          <option value="">All actions</option>
          {ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
        </Field>
        <Field label="User ID" name="userId" inputMode="numeric" value={form.userId} onChange={set('userId')} error={shown.userId} />
        <button type="submit">Apply</button>
      </form>

      <ErrorMessage error={error} />
      {loading && !data && <p className="muted">Loading...</p>}
      {data && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Time</th><th>User</th><th>Action</th><th>Details</th><th>IP</th><th>Reference</th></tr>
              </thead>
              <tbody>
                {data.items.map((l) => (
                  <tr key={l.id}>
                    <td className="nowrap">{formatDateTime(l.createdAt)}</td>
                    <td>{l.userEmail ?? <span className="muted">-</span>}{l.userId && <span className="muted"> #{l.userId}</span>}</td>
                    <td><span className={`badge ${l.action === 'LoginFailed' ? 'off' : ''}`}>{l.action}</span></td>
                    <td className="details">{l.details}</td>
                    <td className="mono">{l.ipAddress}</td>
                    <td className="mono small">{l.correlationId}</td>
                  </tr>
                ))}
                {data.items.length === 0 && <tr><td colSpan={6} className="muted">No entries match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}
