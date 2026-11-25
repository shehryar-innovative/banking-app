import { ErrorMessage, StatCard } from '../../components/common';
import { formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export default function AdminHome() {
  const { data, error, loading } = useApi('/api/admin/overview');

  return (
    <>
      <h2>System overview</h2>
      <ErrorMessage error={error} />
      {loading && <p className="muted">Loading...</p>}
      {data && (
        <div className="stats">
          <StatCard label="Banks (active)" value={`${data.banks} (${data.activeBanks})`} />
          <StatCard label="Customers" value={data.customers} />
          <StatCard label="Bank staff" value={data.bankStaff} />
          <StatCard label="Admins" value={data.admins} />
          <StatCard label="Accounts" value={data.accounts} />
          <StatCard label="Total balance" value={formatMoney(data.totalBalance)} />
          <StatCard label="Transactions today" value={data.transactionsToday} />
          <StatCard label="Volume today" value={formatMoney(data.volumeToday)} />
          <StatCard label="Failed logins today" value={data.failedLoginsToday} />
        </div>
      )}
    </>
  );
}
