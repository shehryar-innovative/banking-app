import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { ErrorMessage, PageHeader, StatCard } from '../../components/common';
import { Icon } from '../../components/icons';
import { formatDateTime, formatMoney, greeting, longDate, utcDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';

const DIRECTION = { In: 'Cash in', Out: 'Cash out', Internal: 'Internal' };
const weekday = (s) => new Date(s).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });

function change(today, yesterday) {
  if (!yesterday) return today ? 'None yesterday' : 'Same as yesterday';
  const pct = ((today - yesterday) / yesterday) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% vs yesterday`;
}

/** Cash in / out per day for the last 7 UTC days. */
function WeekChart({ rows }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.cashIn, r.cashOut)));
  const h = (v) => `${Math.round((v / max) * 150)}px`;
  const summary = rows.map((r) => `${weekday(r.periodStart)}: in ${formatMoney(r.cashIn)}, out ${formatMoney(r.cashOut)}`).join('; ');
  return (
    <>
      <div className="columns" role="img" aria-label={`Cash in and out per day. ${summary}`}>
        {rows.map((r) => (
          <div className="col" key={r.label} title={`${weekday(r.periodStart)}: in ${formatMoney(r.cashIn)} / out ${formatMoney(r.cashOut)}`}>
            <span className="in" style={{ height: h(r.cashIn) }} />
            <span className="out" style={{ height: h(r.cashOut) }} />
          </div>
        ))}
      </div>
      <div className="col-labels" aria-hidden="true">
        {rows.map((r) => <span key={r.label}>{weekday(r.periodStart)}</span>)}
      </div>
    </>
  );
}

export default function BankHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const today = utcDay(0);
  const summary = useApi('/api/bank/summary');
  const week = useApi('/api/bank/reports/cash', { period: 'Daily', from: utcDay(-6), to: today });
  const month = useApi('/api/bank/reports/cash', { period: 'Monthly', from: `${today.slice(0, 8)}01`, to: today });
  const recent = useApi('/api/bank/transactions', { page: 1, pageSize: 5 });

  const s = summary.data;
  const days = week.data?.rows ?? [];
  const yesterday = days.length > 1 ? days[days.length - 2] : null;
  const m = month.data;
  const mMax = m ? Math.max(1, m.totalCashIn, m.totalCashOut) : 1;
  const firstName = user.fullName.split(' ')[0];

  return (
    <>
      <PageHeader eyebrow={`${s ? `${s.bankName} · ` : ''}${longDate()}`} title={`${greeting()}, ${firstName}`}>
        <button className="secondary" onClick={() => navigate('/bank/transactions')}><Icon name="list" size={16} /> Transactions</button>
        <button onClick={() => navigate('/bank/reports')}><Icon name="download" size={16} /> Cash reports</button>
      </PageHeader>

      <ErrorMessage error={summary.error || week.error || month.error || recent.error} />
      {summary.loading && !s && <p className="muted">Loading...</p>}

      {s && (
        <div className="stats">
          <StatCard label="Cash in today" value={formatMoney(s.cashInToday)}
            sub={yesterday ? change(s.cashInToday, yesterday.cashIn) : null} subClass={yesterday && s.cashInToday >= yesterday.cashIn ? 'pos' : ''} />
          <StatCard label="Cash out today" value={formatMoney(s.cashOutToday)}
            sub={yesterday ? change(s.cashOutToday, yesterday.cashOut) : null} />
          <StatCard label="Net flow today" value={`${s.cashInToday - s.cashOutToday >= 0 ? '+' : ''}${formatMoney(s.cashInToday - s.cashOutToday)}`}
            sub="Money in minus money out" />
          <StatCard label="Transactions today" value={s.transactionsToday}
            sub={`${s.customers} customers · ${s.activeAccounts} active accounts`} />
        </div>
      )}

      <div className="panel-row">
        <section className="panel">
          <div className="panel-head">
            <h2>Cash in and out, last 7 days</h2>
            <div className="legend">
              <span><i className="swatch in" /> Cash in</span>
              <span><i className="swatch out" /> Cash out</span>
            </div>
          </div>
          {days.length > 0 ? <WeekChart rows={days} /> : <p className="muted">{week.loading ? 'Loading...' : 'No data.'}</p>}
        </section>

        <section className="panel hero">
          <h2>This month</h2>
          {m ? (
            <>
              <div className="hero-figure">
                <span className="hero-muted">Cash in</span>
                <strong>{formatMoney(m.totalCashIn)}</strong>
                <div className="meter"><div style={{ width: `${(m.totalCashIn / mMax) * 100}%` }} /></div>
              </div>
              <div className="hero-figure">
                <span className="hero-muted">Cash out</span>
                <strong>{formatMoney(m.totalCashOut)}</strong>
                <div className="meter"><div className="accent" style={{ width: `${(m.totalCashOut / mMax) * 100}%` }} /></div>
              </div>
              {s && <span className="hero-muted small">Total balance held: {formatMoney(s.totalBalance)}</span>}
            </>
          ) : <span className="hero-muted">{month.loading ? 'Loading...' : 'No data.'}</span>}
          <Link to="/bank/reports" style={{ marginTop: 'auto', fontWeight: 600 }}>Open cash reports</Link>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent transactions</h2>
          <Link to="/bank/transactions">View all</Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Reference</th><th>Time</th><th>Type</th><th>From</th><th>To</th><th className="num">Amount</th><th>Flow</th></tr>
            </thead>
            <tbody>
              {(recent.data?.items ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="mono">{t.reference}</td>
                  <td className="nowrap">{formatDateTime(t.createdAt)}</td>
                  <td>{t.type}</td>
                  <td className="mono nowrap">{t.fromAccount ?? '-'}</td>
                  <td className="mono nowrap">{t.toAccount ?? '-'}</td>
                  <td className="num nowrap"><strong>{formatMoney(t.amount)}</strong></td>
                  <td><span className={`badge flow-${t.direction.toLowerCase()}`}>{DIRECTION[t.direction]}</span></td>
                </tr>
              ))}
              {recent.data?.items.length === 0 && <tr><td colSpan={7} className="muted">No transactions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
