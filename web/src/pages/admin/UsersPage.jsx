import { useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { ErrorMessage, Field, Modal, PageHeader, Pager, StatusBadge } from '../../components/common';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { check, rules, serverFieldErrors } from '../../lib/validation';

const ROLE_LABEL = { User: 'Customer', Bank: 'Bank staff', Admin: 'Admin' };
const PAGE_SIZE = 20;

/** Runs an API call with busy/error state; returns true on success. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function NewUserForm({ banks, onCreated, onCancel }) {
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'User', bankId: '', initialDeposit: '' });
  const [errors, setErrors] = useState({});
  const { busy, error, run } = useAction();
  const needsBank = form.role !== 'Admin';
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const errs = check({
      fullName: rules.name(form.fullName),
      email: rules.email(form.email),
      password: rules.password(form.password),
      bankId: needsBank && !form.bankId ? 'Bank is required for this role.' : null,
      initialDeposit: form.role === 'User' ? rules.money(form.initialDeposit) : null,
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    let created;
    const ok = await run(async () => {
      created = await api('/api/admin/users', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          bankId: needsBank ? Number(form.bankId) : null,
          initialDeposit: form.role === 'User' && form.initialDeposit !== '' ? Number(form.initialDeposit) : null,
        },
      });
    });
    if (ok) onCreated(created);
  };

  // Show server field errors next to their inputs too.
  const shown = { ...serverFieldErrors(error), ...errors };
  return (
    <form className="card" onSubmit={submit} noValidate>
      <h3>New user</h3>
      <div className="grid-2">
        <Field label="Full name" name="fullName" value={form.fullName} onChange={set('fullName')} error={shown.fullName} maxLength={100} />
        <Field label="Email" name="email" type="email" value={form.email} onChange={set('email')} error={shown.email} maxLength={256} />
        <Field label="Temporary password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={shown.password} />
        <Field label="Role" name="role" value={form.role} onChange={set('role')} error={shown.role}>
          {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Field>
        {needsBank && (
          <Field label={form.role === 'User' ? 'Bank (opens an account)' : 'Bank'} name="bankId" value={form.bankId} onChange={set('bankId')} error={shown.bankId}>
            <option value="">Select a bank...</option>
            {banks.filter((b) => b.isActive).map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
          </Field>
        )}
        {form.role === 'User' && (
          <Field label="Opening deposit (optional)" name="initialDeposit" inputMode="decimal" value={form.initialDeposit} onChange={set('initialDeposit')} error={shown.initialDeposit} />
        )}
      </div>
      <ErrorMessage error={error} />
      <div className="buttons">
        <button type="submit" disabled={busy}>{busy ? 'Creating...' : 'Create user'}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function UserDetail({ id, onChanged, onClose }) {
  const { user: me } = useAuth();
  const { data: user, error: loadError, loading, reload } = useApi(`/api/admin/users/${id}`);
  const [name, setName] = useState(null); // null = not editing
  const [password, setPassword] = useState(null); // null = not resetting
  const [fieldError, setFieldError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useAction();

  if (!user) {
    return (
      <Modal title="User details" onClose={onClose}>
        {loading ? <p className="muted">Loading...</p> : <ErrorMessage error={loadError} />}
      </Modal>
    );
  }
  const isMe = String(user.id) === String(me.id);

  const update = async (patch, message) => {
    const body = { fullName: user.fullName, isActive: user.isActive, ...patch };
    const err = rules.name(body.fullName);
    setFieldError(err);
    setNotice(null);
    if (err) return;
    const ok = await run(() => api(`/api/admin/users/${user.id}`, { method: 'PUT', body: { ...body, fullName: body.fullName.trim() } }));
    setConfirming(false);
    if (ok) {
      setName(null);
      setNotice(message);
      reload();
      onChanged();
    }
  };

  const resetPassword = async () => {
    const err = rules.password(password);
    setFieldError(err);
    setNotice(null);
    if (err) return;
    if (await run(() => api(`/api/admin/users/${user.id}/reset-password`, { method: 'POST', body: { newPassword: password } }))) {
      setPassword(null);
      setNotice('Password reset. Give the new password to the user securely.');
    }
  };

  return (
    <Modal title={user.fullName} onClose={onClose} width={560}>
      <dl className="detail-list">
        <dt>Email</dt><dd>{user.email}</dd>
        <dt>Role</dt><dd>{ROLE_LABEL[user.role]}</dd>
        {user.bankName && (<><dt>Bank</dt><dd>{user.bankName}</dd></>)}
        <dt>Status</dt><dd><StatusBadge active={user.isActive} /></dd>
        <dt>Created</dt><dd>{formatDateTime(user.createdAt)}</dd>
      </dl>

      {user.accounts.length > 0 && (
        <>
          <h4>Accounts</h4>
          <table>
            <thead><tr><th>Number</th><th>Bank</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {user.accounts.map((a) => (
                <tr key={a.id}><td className="mono">{a.accountNumber}</td><td>{a.bankName}</td><td className="num">{formatMoney(a.balance)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {name !== null && (
        <div className="inline-form">
          <Field label="Full name" name="editName" value={name} onChange={(e) => setName(e.target.value)} error={fieldError} maxLength={100} />
          <div className="buttons">
            <button disabled={busy} onClick={() => update({ fullName: name }, 'Name updated.')}>Save</button>
            <button className="secondary" onClick={() => { setName(null); setFieldError(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {password !== null && (
        <div className="inline-form">
          <Field label="New password" name="newPassword" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fieldError} />
          <div className="buttons">
            <button disabled={busy} onClick={resetPassword}>Reset password</button>
            <button className="secondary" onClick={() => { setPassword(null); setFieldError(null); }}>Cancel</button>
          </div>
        </div>
      )}

      {notice && <p className="notice">{notice}</p>}
      <ErrorMessage error={error} />

      {confirming && (
        <div className="confirm-box">
          <p>Deactivate {user.fullName}? They lose access immediately.</p>
          <div className="buttons">
            <button className="danger-solid" disabled={busy} onClick={() => update({ isActive: false }, 'User deactivated.')}>Deactivate</button>
            <button className="secondary" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      )}

      {name === null && password === null && !confirming && (
        <div className="buttons">
          <button className="secondary" onClick={() => { setName(user.fullName); setFieldError(null); }}>Edit name</button>
          <button className="secondary" onClick={() => { setPassword(''); setFieldError(null); }}>Reset password</button>
          {!isMe && (
            <button className={user.isActive ? 'danger' : 'secondary'} disabled={busy}
              onClick={() => (user.isActive ? setConfirming(true) : update({ isActive: true }, 'User activated.'))}>
              {user.isActive ? 'Deactivate' : 'Activate'}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function UsersPage() {
  const [filters, setFilters] = useState({ role: '', bankId: '', isActive: '', search: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const banks = useApi('/api/admin/banks');
  const users = useApi('/api/admin/users', { ...filters, page, pageSize: PAGE_SIZE });

  const setFilter = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };
  const applySearch = (e) => { e.preventDefault(); setFilters({ ...filters, search: search.trim() }); setPage(1); };

  return (
    <>
      <PageHeader eyebrow="Customers, bank staff and administrators" title="Users">
        {!creating && <button onClick={() => { setCreating(true); setSelected(null); }}>New user</button>}
      </PageHeader>

      {creating && (
        <NewUserForm
          banks={banks.data ?? []}
          onCancel={() => setCreating(false)}
          onCreated={(u) => { setCreating(false); setSelected(u.id); users.reload(); }}
        />
      )}

      <form className="filters" onSubmit={applySearch}>
        <select aria-label="Role" value={filters.role} onChange={setFilter('role')}>
          <option value="">All roles</option>
          {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Bank" value={filters.bankId} onChange={setFilter('bankId')}>
          <option value="">All banks</option>
          {(banks.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select aria-label="Status" value={filters.isActive} onChange={setFilter('isActive')}>
          <option value="">Any status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <input aria-label="Search" placeholder="Name, email or account number" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="submit" className="secondary">Search</button>
      </form>

      <ErrorMessage error={users.error} />
      <div>
        <div>
          {users.loading && !users.data && <p className="muted">Loading...</p>}
          {users.data && (
            <>
              <div className="table-wrap">
                <table className="clickable">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Bank</th><th>Status</th></tr></thead>
                  <tbody>
                    {users.data.items.map((u) => (
                      <tr key={u.id} className={u.id === selected ? 'selected' : ''} onClick={() => { setSelected(u.id); setCreating(false); }}
                        tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(u.id)}>
                        <td>{u.fullName}</td>
                        <td>{u.email}</td>
                        <td>{ROLE_LABEL[u.role]}</td>
                        <td>{u.bankName ?? u.accounts.map((a) => a.bankName).join(', ')}</td>
                        <td><StatusBadge active={u.isActive} /></td>
                      </tr>
                    ))}
                    {users.data.items.length === 0 && <tr><td colSpan={5} className="muted">No users match these filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pager page={page} pageSize={PAGE_SIZE} total={users.data.total} onPage={setPage} />
            </>
          )}
        </div>
        {selected && <UserDetail key={selected} id={selected} onChanged={users.reload} onClose={() => setSelected(null)} />}
      </div>
    </>
  );
}
