import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../../auth/AuthContext';
import AccountSummary from '../../../components/AccountSummary';
import { Avatar, ErrorBox, Text, colors, fonts, styles } from '../../../components/ui';
import { formatAccount, formatMoney } from '../../../lib/format';
import { useApi } from '../../../lib/useApi';

const TYPE_LABEL = { Transfer: 'Transfer', Deposit: 'Deposit', Withdrawal: 'Withdrawal' };
const utcDay = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const shortDate = (s) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Refreshes when the screen regains focus (e.g. after a transfer), skipping the first focus. */
function useRefreshOnFocus(refresh) {
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    refresh();
  }, [refresh]));
}

function Action({ label, icon, primary, onPress }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, flex: 1 }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed }) => [h.tile, primary && h.tilePrimary, pressed && { opacity: 0.8 }]}
      >
        <Ionicons name={icon} size={22} color={primary ? colors.accent : colors.text} />
      </Pressable>
      <Text style={{ fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

function ActivityRow({ line, last }) {
  const credit = line.direction === 'Credit';
  const title = line.description || (line.counterpartyAccount
    ? `${credit ? 'From' : 'To'} ${formatAccount(line.counterpartyAccount)}`
    : TYPE_LABEL[line.type]);
  const meta = `${credit ? 'Received' : 'Sent'} · ${shortDate(line.date)}`;
  const amount = `${credit ? '+' : '−'}${formatMoney(line.amount)}`;
  return (
    <View style={[h.row, last && { borderBottomWidth: 0 }]} accessible accessibilityLabel={`${title}, ${meta}, ${amount}`}>
      <Avatar name={line.description || (credit ? 'In' : 'Out')} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{title}</Text>
        <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{meta}</Text>
      </View>
      <Text style={{ fontSize: 14, fontWeight: '600', color: credit ? colors.credit : colors.text }}>{amount}</Text>
    </View>
  );
}

function RecentActivity({ accountId }) {
  const { data, error, loading, refresh } = useApi(`/api/customer/accounts/${accountId}/statement`, {
    from: utcDay(-90), to: utcDay(0), page: 1, pageSize: 5,
  });
  useRefreshOnFocus(refresh);
  const lines = data?.lines.items ?? [];
  return (
    <View style={h.activity}>
      <View style={h.activityHead}>
        <Text style={{ fontSize: 19, fontWeight: '600', letterSpacing: -0.3 }}>Recent activity</Text>
        <Link href={`/account/${accountId}`} style={{ fontSize: 13, color: colors.text, fontFamily: fonts.semibold }}>See all</Link>
      </View>
      <ErrorBox error={error} />
      {lines.map((l, i) => <ActivityRow key={l.entryId} line={l} last={i === lines.length - 1} />)}
      {!loading && !error && lines.length === 0 && <Text style={[styles.muted, { paddingVertical: 12 }]}>No transactions in the last 90 days.</Text>}
      {loading && !data && <Text style={[styles.muted, { paddingVertical: 12 }]}>Loading...</Text>}
    </View>
  );
}

export default function Home() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { data, error, loading, refresh } = useApi('/api/customer/accounts');
  useRefreshOnFocus(refresh);

  const accounts = data ?? [];
  const main = accounts.find((a) => a.isActive) ?? accounts[0];
  const others = accounts.filter((a) => a !== main);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 28 }}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} />}
    >
      <View style={[h.hero, { paddingTop: insets.top + 24 }]}>
        <Avatar name={user.fullName} size={48} tone="accent" />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.heroMuted, fontSize: 14 }}>{greeting()}</Text>
          <Text style={{ color: colors.heroInk, fontSize: 22, fontWeight: '600', letterSpacing: -0.4 }} numberOfLines={1}>{user.fullName}</Text>
        </View>
      </View>

      <View style={{ marginTop: -86, marginHorizontal: 18 }}>
        {main ? (
          <Link href={`/account/${main.id}`} asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={`Account ${formatAccount(main.accountNumber)}. View statement`}>
              <AccountSummary account={main} />
            </Pressable>
          </Link>
        ) : (
          <View style={[h.empty]}>
            <Text style={{ color: colors.heroInk }}>{loading ? 'Loading your account...' : 'You have no accounts yet.'}</Text>
          </View>
        )}
      </View>

      <View style={{ paddingHorizontal: 18, marginTop: 14 }}><ErrorBox error={error} /></View>

      <View style={h.actions}>
        <Action label="Transfer" icon="arrow-up-outline" primary onPress={() => router.navigate('/transfer')} />
        <Action label="Payees" icon="people-outline" onPress={() => router.navigate('/beneficiaries')} />
        <Action label="Statement" icon="document-text-outline" onPress={() => main && router.push(`/account/${main.id}`)} />
        <Action label="Profile" icon="person-outline" onPress={() => router.navigate('/profile')} />
      </View>

      {others.length > 0 && (
        <View style={[h.activity, { marginBottom: 0 }]}>
          <Text style={{ fontSize: 19, fontWeight: '600', marginBottom: 6 }}>Other accounts</Text>
          {others.map((a, i) => (
            <Link key={a.id} href={`/account/${a.id}`} asChild>
              <Pressable style={[h.row, i === others.length - 1 && { borderBottomWidth: 0 }]} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: 'monospace' }}>{formatAccount(a.accountNumber)}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{a.bankName}{a.isActive ? '' : ' · inactive'}</Text>
                </View>
                <Text style={{ fontWeight: '600' }}>{formatMoney(a.balance)}</Text>
              </Pressable>
            </Link>
          ))}
        </View>
      )}

      {main && <RecentActivity accountId={main.id} />}
    </ScrollView>
  );
}

const h = {
  hero: {
    height: 190, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'flex-start', gap: 14,
    backgroundColor: colors.hero, borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  empty: { backgroundColor: colors.heroRaised, borderRadius: 18, padding: 22 },
  actions: { flexDirection: 'row', paddingHorizontal: 18, marginTop: 8, gap: 12 },
  tile: {
    width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  tilePrimary: { backgroundColor: colors.hero, borderColor: colors.hero },
  activity: {
    marginTop: 22, marginHorizontal: 18, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 4,
    backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border,
  },
  activityHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
};
