import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import { Card, ErrorBox, colors, styles } from '../../components/ui';
import { formatAccount, formatMoney } from '../../lib/format';
import { useApi } from '../../lib/useApi';

function AccountCard({ account }) {
  return (
    <Card>
      <Text style={styles.muted}>{account.bankName} ({account.bankCode})</Text>
      <Text style={{ fontFamily: 'monospace', fontSize: 16, color: colors.text, marginTop: 4 }}>{formatAccount(account.accountNumber)}</Text>
      <Text style={{ fontSize: 26, fontWeight: '600', color: colors.text, marginTop: 10 }}>{formatMoney(account.balance)}</Text>
      <Text style={styles.muted}>Available balance{account.isActive ? '' : ' (account inactive)'}</Text>
    </Card>
  );
}

export default function Accounts() {
  const { user } = useAuth();
  const { data, error, loading, refresh } = useApi('/api/customer/accounts');
  const total = (data ?? []).reduce((sum, a) => sum + a.balance, 0);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={data ?? []}
      keyExtractor={(a) => String(a.id)}
      renderItem={({ item }) => <AccountCard account={item} />}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 4, marginBottom: 4 }}>
          <Text style={styles.title}>Hello, {user.fullName.split(' ')[0]}</Text>
          {data && data.length > 1 && <Text style={styles.muted}>Total across accounts: {formatMoney(total)}</Text>}
          <ErrorBox error={error} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.muted}>{loading ? 'Loading...' : 'You have no accounts yet.'}</Text>}
    />
  );
}
