import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { formatAccount, formatMoney } from '../lib/format';
import { Text, colors } from './ui';

/** Dark evergreen balance card. The eye button hides the balance on screen (e.g. in public). */
export default function AccountSummary({ account, style }) {
  const [hidden, setHidden] = useState(false);
  return (
    <View style={[s.card, style]}>
      <View style={s.row}>
        <Text style={s.label} numberOfLines={1}>{account.bankName}</Text>
        <Text style={s.number}>{formatAccount(account.accountNumber)}</Text>
      </View>
      <Text style={[s.label, { fontWeight: '400', marginTop: 6 }]}>
        Available balance{account.isActive ? '' : ' · account inactive'}
      </Text>
      <View style={[s.row, { alignItems: 'center' }]}>
        <Text style={s.balance} accessibilityLabel={hidden ? 'Balance hidden' : `Balance ${formatMoney(account.balance)}`}>
          {hidden ? '••••••' : formatMoney(account.balance)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'}
          onPress={() => setHidden((h) => !h)}
          style={s.eye}
          hitSlop={6}
        >
          <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.heroInk} />
        </Pressable>
      </View>
    </View>
  );
}

const s = {
  card: {
    backgroundColor: colors.heroRaised, borderColor: colors.heroLine, borderWidth: 1, borderRadius: 18,
    paddingHorizontal: 20, paddingVertical: 18, gap: 4,
    shadowColor: '#082a20', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { color: colors.heroSoftInk, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  number: { color: colors.heroSoftInk, fontSize: 13, fontFamily: 'monospace' },
  balance: { color: colors.heroInk, fontSize: 30, fontWeight: '600', letterSpacing: -0.6, flexShrink: 1 },
  eye: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.heroLine, alignItems: 'center', justifyContent: 'center' },
};
