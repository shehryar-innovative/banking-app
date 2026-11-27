import { useState } from 'react';
import { api } from '../../api/client';
import { ConfirmDialog, ErrorMessage, Field, PageHeader, StatusBadge } from '../../components/common';
import { formatDateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { check, rules, serverFieldErrors } from '../../lib/validation';

function AddBankForm({ onAdded }) {
  const [form, setForm] = useState({ name: '', code: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = check({ name: rules.name(form.name), code: rules.bankCode(form.code) });
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api('/api/admin/banks', { method: 'POST', body: { name: form.name.trim(), code: form.code.trim() } });
      setForm({ name: '', code: '' });
      onAdded();
    } catch (err) {
      setErrors(serverFieldErrors(err));
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <form className="card form-row" onSubmit={submit} noValidate>
      <Field label="Bank name" name="name" value={form.name} onChange={set('name')} error={errors.name} maxLength={100} />
      <Field label="Code" name="code" value={form.code} onChange={set('code')} error={errors.code} maxLength={10} />
      <button type="submit" disabled={busy}>{busy ? 'Adding...' : 'Add bank'}</button>
      <div className="form-row-full"><ErrorMessage error={error} /></div>
    </form>
  );
}

function BankRow({ bank, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(bank.name);
  const [nameError, setNameError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const save = async (patch) => {
    const body = { name: bank.name, isActive: bank.isActive, ...patch };
    const err = rules.name(body.name);
    setNameError(err);
    setError(null);
    if (err) return;
    setBusy(true);
    try {
      await api(`/api/admin/banks/${bank.id}`, { method: 'PUT', body: { ...body, name: body.name.trim() } });
      setEditing(false);
      setConfirming(false);
      onChanged();
    } catch (e) {
      setConfirming(false);
      setNameError(serverFieldErrors(e).name ?? null);
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <tr>
        <td>
          {editing ? (
            <>
              <input aria-label="Bank name" aria-invalid={!!nameError} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
              {nameError && <div className="field-error">{nameError}</div>}
            </>
          ) : (
            bank.name
          )}
        </td>
        <td className="mono">{bank.code}</td>
        <td><StatusBadge active={bank.isActive} /></td>
        <td className="num">{bank.staffCount}</td>
        <td className="num">{bank.accountCount}</td>
        <td>{formatDateTime(bank.createdAt)}</td>
        <td className="actions">
          {editing ? (
            <>
              <button className="link" disabled={busy} onClick={() => save({ name })}>Save</button>
              <button className="link" disabled={busy} onClick={() => { setEditing(false); setName(bank.name); setNameError(null); }}>Cancel</button>
            </>
          ) : (
            <>
              <button className="link" onClick={() => setEditing(true)}>Rename</button>
              <button className="link" disabled={busy} onClick={() => (bank.isActive ? setConfirming(true) : save({ isActive: true }))}>
                {bank.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </>
          )}
          {confirming && (
            <ConfirmDialog
              title="Deactivate bank"
              message={`Deactivate ${bank.name}? Its staff lose access immediately.`}
              confirmLabel="Deactivate"
              danger
              busy={busy}
              onConfirm={() => save({ isActive: false })}
              onCancel={() => setConfirming(false)}
            />
          )}
        </td>
      </tr>
      {error && (
        <tr><td colSpan={7}><ErrorMessage error={error} /></td></tr>
      )}
    </>
  );
}

export default function BanksPage() {
  const { data, error, loading, reload } = useApi('/api/admin/banks');

  return (
    <>
      <PageHeader eyebrow="Banks on the platform and their staff and accounts" title="Banks" />
      <AddBankForm onAdded={reload} />
      <ErrorMessage error={error} />
      {loading && !data && <p className="muted">Loading...</p>}
      {data && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Code</th><th>Status</th><th className="num">Staff</th><th className="num">Accounts</th><th>Created</th><th /></tr>
            </thead>
            <tbody>
              {data.map((b) => <BankRow key={`${b.id}-${b.name}-${b.isActive}`} bank={b} onChanged={reload} />)}
              {data.length === 0 && <tr><td colSpan={7} className="muted">No banks yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
