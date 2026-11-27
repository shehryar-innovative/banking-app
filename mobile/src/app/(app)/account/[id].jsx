import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../../api/client';
import AccountSummary from '../../../components/AccountSummary';
import { ErrorBox, Text, colors, styles } from '../../../components/ui';
import { formatAccount, formatDateTime, formatMoney } from '../../../lib/format';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];
const PAGE_SIZE = 25;
const TYPE_LABEL = { Transfer: 'Transfer', Deposit: 'Deposit', Withdrawal: 'Withdrawal' };

/** Statement dates are UTC calendar days (yyyy-mm-dd). */
function utcRange(days) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 86400000);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

function Line({ line }) {
  const credit = line.direction === 'Credit';
  const title = line.description || (line.counterpartyAccount
    ? `${credit ? 'From' : 'To'} ${formatAccount(line.counterpartyAccount)}`
    : TYPE_LABEL[line.type]);
  return (
    <View style={lineStyles.row} accessible accessibilityLabel={`${title}, ${credit ? 'credit' : 'debit'} ${formatMoney(line.amount)}, ${formatDateTime(line.date)}`}>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={lineStyles.title} numberOfLines={1}>{title}</Text>
        <Text style={lineStyles.meta}>{formatDateTime(line.date)} · {TYPE_LABEL[line.type]}</Text>
        <Text style={lineStyles.ref}>{line.reference}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[lineStyles.amount, { color: credit ? colors.credit : colors.text }]}>
          {credit ? '+' : '-'}{formatMoney(line.amount)}
        </Text>
        <Text style={lineStyles.meta}>Bal {formatMoney(line.balanceAfter)}</Text>
      </View>
    </View>
  );
}

export default function Statement() {
  const { id } = useLocalSearchParams();
  const [days, setDays] = useState(30);
  const [state, setState] = useState({ statement: null, lines: [], page: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(0); // ignore responses from superseded requests

  const load = useCallback(async (page, reset) => {
    const req = ++request.current;
    setError(null);
    try {
      const s = await api(`/api/customer/accounts/${id}/statement`, { query: { ...utcRange(days), page, pageSize: PAGE_SIZE } });
      if (req !== request.current) return;
      setState((prev) => ({
        statement: s,
        lines: reset ? s.lines.items : [...prev.lines, ...s.lines.items],
        page,
        total: s.lines.total,
      }));
    } catch (e) {
      if (req === request.current) setError(e);
    } finally {
      if (req === request.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [id, days]);

  useEffect(() => { load(1, true); }, [load]);

  const refresh = () => { setLoading(true); load(1, true); };
  const pickRange = (d) => { if (d !== days) { setLoading(true); setDays(d); } };
  const loadMore = () => {
    if (loading || loadingMore || state.lines.length >= state.total) return;
    setLoadingMore(true);
    load(state.page + 1, false);
  };

  const s = state.statement;
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={loading ? [] : state.lines}
      keyExtractor={(l) => String(l.entryId)}
      renderItem={({ item }) => <Line line={item} />}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      refreshControl={<RefreshControl refreshing={loading && !!s} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {s && <AccountSummary account={s.account} />}
          <View style={lineStyles.chips} accessibilityRole="tablist">
            {RANGES.map((r) => (
              <Pressable
                key={r.days}
                accessibilityRole="tab"
                accessibilityLabel={`Last ${r.label}`}
                accessibilityState={{ selected: days === r.days }}
                onPress={() => pickRange(r.days)}
                style={[lineStyles.chip, days === r.days && lineStyles.chipActive]}
              >
                <Text style={[lineStyles.chipText, days === r.days && { color: colors.heroInk }]}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
          {s && !loading && (
            <View style={lineStyles.totals}>
              <View style={{ flex: 1 }}>
                <Text style={styles.muted}>Money in</Text>
                <Text style={[lineStyles.total, { color: colors.credit }]}>+{formatMoney(s.totalCredits)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.muted}>Money out</Text>
                <Text style={lineStyles.total}>-{formatMoney(s.totalDebits)}</Text>
              </View>
            </View>
          )}
          <ErrorBox error={error} />
        </View>
      }
      ListEmptyComponent={
        loading
          ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
          : !error && <Text style={styles.muted}>No transactions in this period.</Text>
      }
      ListFooterComponent={
        loadingMore ? <ActivityIndicator color={colors.primary} />
          : !loading && state.total > 0 ? <Text style={[styles.muted, { textAlign: 'center' }]}>{state.lines.length} of {state.total} transactions</Text>
          : null
      }
    />
  );
}

const lineStyles = {
  row: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 12,
  },
  title: { fontSize: 15, fontWeight: '500', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  ref: { fontSize: 11, color: colors.muted, marginTop: 2, fontFamily: 'monospace' },
  amount: { fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.hero, borderColor: colors.hero },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  totals: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14 },
  total: { fontSize: 18, fontWeight: '600', color: colors.text, marginTop: 2 },
};
