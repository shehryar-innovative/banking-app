import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useAuth } from '../../../auth/AuthContext';
import AccountSummary from '../../../components/AccountSummary';
import { Card, ErrorBox, colors, styles } from '../../../components/ui';
import { formatAccount, formatMoney } from '../../../lib/format';
import { useApi } from '../../../lib/useApi';

function AccountCard({ account }) {
  return (
    <Link href={`/account/${account.id}`} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`Account ${formatAccount(account.accountNumber)}, balance ${formatMoney(account.balance)}. View statement`}>
        {({ pressed }) => (
          <Card style={pressed && { opacity: 0.8 }}>
            <AccountSummary account={account} />
            <Text style={{ color: colors.primary, marginTop: 10, fontWeight: '500' }}>View statement ›</Text>
          </Card>
        )}
      </Pressable>
    </Link>
  );
}

export default function Accounts() {
  const { user } = useAuth();
  const { data, error, loading, refresh } = useApi('/api/customer/accounts');
  // Refresh balances when returning to this tab (e.g. after a transfer).
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    refresh();
  }, [refresh]));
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
