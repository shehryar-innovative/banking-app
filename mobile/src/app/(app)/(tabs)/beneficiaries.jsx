import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../../api/client';
import { Avatar, Button, ConfirmDialog, ErrorBox, Text, colors, styles } from '../../../components/ui';
import { formatAccount } from '../../../lib/format';
import { useApi } from '../../../lib/useApi';

function Row({ b, onRemove }) {
  return (
    <View style={rowStyles.row}>
      <Avatar name={b.nickname} />
      <View style={{ flex: 1 }}>
        <Text style={rowStyles.name}>{b.nickname}</Text>
        <Text style={styles.muted}>{b.accountHolder} · {b.bankName}</Text>
        <Text style={rowStyles.number}>{formatAccount(b.accountNumber)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 14 }}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={`Send money to ${b.nickname}`} hitSlop={8}
          onPress={() => router.navigate({ pathname: '/transfer', params: { to: b.accountNumber } })}
        >
          <Text style={{ color: colors.credit, fontWeight: '600' }}>Send</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${b.nickname}`} onPress={() => onRemove(b)} hitSlop={8}>
          <Text style={{ color: colors.danger, fontWeight: '500' }}>Remove</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function Beneficiaries() {
  const { data, error, loading, refresh } = useApi('/api/customer/beneficiaries');
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Reload when returning from the Add screen (skip the first focus; useApi already loaded).
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    refresh();
  }, [refresh]));

  const remove = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api(`/api/customer/beneficiaries/${removing.id}`, { method: 'DELETE' });
      refresh();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  return (
    <>
      <FlatList
        style={styles.screen}
        contentContainerStyle={styles.content}
        data={data ?? []}
        keyExtractor={(b) => String(b.id)}
        renderItem={({ item }) => <Row b={item} onRemove={setRemoving} />}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Link href="/beneficiaries/new" asChild>
              <Button title="Add payee" />
            </Link>
            <ErrorBox error={error || actionError} />
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.muted}>{loading ? 'Loading...' : 'No saved beneficiaries. Add one to send money faster.'}</Text>
        }
      />
      <ConfirmDialog
        visible={!!removing}
        title="Remove beneficiary"
        message={removing ? `Remove ${removing.nickname} (${formatAccount(removing.accountNumber)})?` : ''}
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

const rowStyles = {
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14,
  },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  number: { fontFamily: 'monospace', color: colors.muted, marginTop: 4, fontSize: 13 },
};
