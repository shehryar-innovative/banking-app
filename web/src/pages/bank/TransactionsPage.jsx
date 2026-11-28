import { useState } from 'react';
import { ErrorMessage, Field, PageHeader, Pager } from '../../components/common';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { EARLIEST_DATE, dateRangeErrors, serverFieldErrors, todayUtc } from '../../lib/validation';

const PAGE_SIZE = 25;
const EMPTY = { from: '', to: '', type: '', accountNumber: '', reference: '' };
const DIRECTION = { In: 'Cash in', Out: 'Cash out', Internal: 'Internal' };

function AccountCell({ number, bankCode }) {
  if (!number) return <span className="muted">-</span>;
  return (
    <>
      <span className="mono">{number}</span>
      {bankCode && <span className="muted small"> {bankCode}</span>}
    </>
  );
}

export default function TransactionsPage() {
  const [form, setForm] = useState(EMPTY);
  const [filters, setFilters] = useState(EMPTY);
  const [formError, setFormError] = useState({});
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi('/api/bank/transactions', { ...filters, page, pageSize: PAGE_SIZE });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const apply = (e) => {
    e.preventDefault();
    const f = { ...form, accountNumber: form.accountNumber.trim(), reference: form.reference.trim() };
    const errs = dateRangeErrors(f, todayUtc());
    if (f.accountNumber && !/^\d{12}$/.test(f.accountNumber)) errs.accountNumber = 'Account number must be 12 digits.';
    if (f.reference.length > 40) errs.reference = 'At most 40 characters.';
    setFormError(errs);
    if (Object.keys(errs).length) return;
    setFilters(f);
    setPage(1);
  };
  const clear = () => { setForm(EMPTY); setFilters(EMPTY); setFormError({}); setPage(1); };
  const shown = { ...serverFieldErrors(error), ...formError };

  return (
    <>
      <PageHeader eyebrow="All money movements involving your bank" title="Transactions" />
      <form className="card form-row" onSubmit={apply} noValidate>
        <Field label="From (UTC)" name="from" type="date" min={EARLIEST_DATE} max={form.to || todayUtc()} value={form.from} onChange={set('from')} error={shown.from} />
        <Field label="To (UTC)" name="to" type="date" min={form.from || EARLIEST_DATE} max={todayUtc()} value={form.to} onChange={set('to')} error={shown.to} />
        <Field label="Type" name="type" value={form.type} onChange={set('type')}>
          <option value="">All types</option>
          <option value="Transfer">Transfer</option>
          <option value="Deposit">Deposit</option>
          <option value="Withdrawal">Withdrawal</option>
        </Field>
        <Field label="Account number" name="accountNumber" inputMode="numeric" maxLength={12} value={form.accountNumber} onChange={set('accountNumber')} error={shown.accountNumber} />
        <Field label="Reference" name="reference" maxLength={40} value={form.reference} onChange={set('reference')} error={shown.reference} />
        <div className="form-row-buttons">
          <button type="submit">Apply</button>
          <button type="button" className="secondary" onClick={clear}>Clear</button>
        </div>
      </form>

      <ErrorMessage error={error} />
      {loading && !data && <p className="muted">Loading...</p>}
      {data && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th><th>Reference</th><th>Type</th><th>Flow</th><th className="num">Amount</th>
                  <th>From</th><th>To</th><th>Status</th><th>Description</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id}>
                    <td className="nowrap">{formatDateTime(t.createdAt)}</td>
                    <td className="mono small">{t.reference}</td>
                    <td>{t.type}</td>
                    <td><span className={`badge flow-${t.direction.toLowerCase()}`}>{DIRECTION[t.direction]}</span></td>
                    <td className="num nowrap">{formatMoney(t.amount)}</td>
                    <td className="nowrap"><AccountCell number={t.fromAccount} bankCode={t.fromBankCode} /></td>
                    <td className="nowrap"><AccountCell number={t.toAccount} bankCode={t.toBankCode} /></td>
                    <td><span className={`badge ${t.status === 'Completed' ? 'ok' : 'off'}`}>{t.status}</span></td>
                    <td className="details">{t.description}</td>
                  </tr>
                ))}
                {data.items.length === 0 && <tr><td colSpan={9} className="muted">No transactions match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />
          <p className="muted small">Account numbers at other banks show only their last 4 digits.</p>
        </>
      )}
    </>
  );
}
