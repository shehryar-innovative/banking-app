import { ErrorMessage, StatCard } from '../../components/common';
import { formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export default function BankHome() {
  const { data, error, loading } = useApi('/api/bank/summary');

  return (
    <>
      <h2>{data ? `${data.bankName} (${data.bankCode})` : 'Dashboard'}</h2>
      <ErrorMessage error={error} />
      {loading && <p className="muted">Loading...</p>}
      {data && (
        <div className="stats">
          <StatCard label="Customers" value={data.customers} />
          <StatCard label="Accounts (active)" value={`${data.accounts} (${data.activeAccounts})`} />
          <StatCard label="Total balance held" value={formatMoney(data.totalBalance)} />
          <StatCard label="Cash-in today" value={formatMoney(data.cashInToday)} />
          <StatCard label="Cash-out today" value={formatMoney(data.cashOutToday)} />
          <StatCard label="Transactions today" value={data.transactionsToday} />
        </div>
      )}
    </>
  );
}
