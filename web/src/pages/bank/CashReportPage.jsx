import { useState } from 'react';
import { ErrorMessage, Field, PageHeader, StatCard } from '../../components/common';
import { Icon } from '../../components/icons';
import { formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { EARLIEST_DATE, dateRangeErrors, serverFieldErrors, todayUtc } from '../../lib/validation';

const PERIODS = ['Daily', 'Weekly', 'Monthly'];
const DEFAULT_RANGE = { Daily: 'last 30 days', Weekly: 'last 12 weeks', Monthly: 'last 12 months' };
const DAY_MS = 86400000;

/** Report dates are UTC calendar dates; show them as-is (no time-zone shift). */
const dateOnly = (s) => (s ? s.slice(0, 10) : '');

function downloadCsv(report) {
  const header = ['Period', 'Start', 'End', 'Cash-in', 'Cash-in count', 'Cash-out', 'Cash-out count', 'Net'];
  const lines = report.rows.map((r) =>
    [r.label, dateOnly(r.periodStart), dateOnly(r.periodEnd), r.cashIn.toFixed(2), r.inCount, r.cashOut.toFixed(2), r.outCount, r.net.toFixed(2)].join(','));
  lines.push(['Total', dateOnly(report.from), dateOnly(report.to), report.totalCashIn.toFixed(2), report.inCount,
    report.totalCashOut.toFixed(2), report.outCount, report.net.toFixed(2)].join(','));
  const blob = new Blob([[header.join(','), ...lines].join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cash-report-${report.bankCode}-${report.period.toLowerCase()}-${dateOnly(report.from)}-to-${dateOnly(report.to)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function CashReportPage() {
  const [period, setPeriod] = useState('Daily');
  const [form, setForm] = useState({ from: '', to: '' });
  const [range, setRange] = useState({ from: '', to: '' });
  const [formError, setFormError] = useState({});
  const { data, error, loading } = useApi('/api/bank/reports/cash', { period, ...range });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const apply = (e) => {
    e.preventDefault();
    const errs = dateRangeErrors(form, todayUtc());
    if (!Object.keys(errs).length && form.from && form.to) {
      const days = (Date.parse(form.to) - Date.parse(form.from)) / DAY_MS;
      if (days > (period === 'Daily' ? 366 : 3 * 366))
        errs.from = period === 'Daily' ? 'A daily report can cover at most one year.' : 'A weekly or monthly report can cover at most three years.';
    }
    setFormError(errs);
    if (!Object.keys(errs).length) setRange(form);
  };
  const reset = () => { setForm({ from: '', to: '' }); setRange({ from: '', to: '' }); setFormError({}); };
  const shown = { ...serverFieldErrors(error), ...formError };
  const max = data ? Math.max(1, ...data.rows.map((r) => Math.max(r.cashIn, r.cashOut))) : 1;

  return (
    <>
      <PageHeader eyebrow={data ? `${data.bankName} · ${data.period} · ${dateOnly(data.from)} to ${dateOnly(data.to)} (UTC)` : 'Cash-in and cash-out by period'} title="Cash reports">
        {data && <button onClick={() => downloadCsv(data)}><Icon name="download" size={16} /> Export CSV</button>}
      </PageHeader>

      <div className="tabs" role="tablist" aria-label="Report period">
        {PERIODS.map((p) => (
          <button key={p} role="tab" aria-selected={period === p} className={period === p ? 'tab active' : 'tab'} onClick={() => setPeriod(p)}>
            {p}
          </button>
        ))}
      </div>

      <form className="card form-row" onSubmit={apply} noValidate>
        <Field label="From (UTC)" name="from" type="date" min={EARLIEST_DATE} max={form.to || todayUtc()} value={form.from} onChange={set('from')} error={shown.from} />
        <Field label="To (UTC)" name="to" type="date" min={form.from || EARLIEST_DATE} max={todayUtc()} value={form.to} onChange={set('to')} error={shown.to} />
        <div className="form-row-buttons">
          <button type="submit">Apply</button>
          <button type="button" className="secondary" onClick={reset}>Reset</button>
        </div>
        <p className="muted small form-row-full">
          Leave dates empty for the {DEFAULT_RANGE[period]}. Cash-in is money credited to this bank's accounts; cash-out is money debited from them.
        </p>
      </form>

      <ErrorMessage error={error} />
      {loading && !data && <p className="muted">Loading...</p>}
      {data && (
        <>
          <div className="stats">
            <StatCard label={`Cash-in (${data.inCount})`} value={formatMoney(data.totalCashIn)} />
            <StatCard label={`Cash-out (${data.outCount})`} value={formatMoney(data.totalCashOut)} />
            <StatCard label="Net" value={formatMoney(data.net)} />
          </div>

          <div className="legend" style={{ marginBottom: 8 }}>
            <span><i className="swatch in" /> Cash-in</span>
            <span><i className="swatch out" /> Cash-out</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Period</th><th className="num">Cash-in</th><th className="num">Cash-out</th><th className="num">Net</th><th className="bar-col">Flow</th></tr>
              </thead>
              <tbody>
                {[...data.rows].reverse().map((r) => (
                  <tr key={r.label}>
                    <td className="nowrap" title={`${dateOnly(r.periodStart)} to ${dateOnly(r.periodEnd)}`}>{r.label}</td>
                    <td className="num">{formatMoney(r.cashIn)} <span className="muted small">({r.inCount})</span></td>
                    <td className="num">{formatMoney(r.cashOut)} <span className="muted small">({r.outCount})</span></td>
                    <td className={`num ${r.net < 0 ? 'neg' : ''}`}>{formatMoney(r.net)}</td>
                    <td className="bar-col">
                      <div className="bar in" style={{ width: `${(r.cashIn / max) * 100}%` }} />
                      <div className="bar out" style={{ width: `${(r.cashOut / max) * 100}%` }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
