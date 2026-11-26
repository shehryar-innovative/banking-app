import { Text } from 'react-native';
import { formatAccount, formatMoney } from '../lib/format';
import { colors, styles } from './ui';

export default function AccountSummary({ account }) {
  return (
    <>
      <Text style={styles.muted}>{account.bankName} ({account.bankCode})</Text>
      <Text style={{ fontFamily: 'monospace', fontSize: 16, color: colors.text, marginTop: 4 }}>{formatAccount(account.accountNumber)}</Text>
      <Text style={{ fontSize: 26, fontWeight: '600', color: colors.text, marginTop: 10 }}>{formatMoney(account.balance)}</Text>
      <Text style={styles.muted}>Available balance{account.isActive ? '' : ' (account inactive)'}</Text>
    </>
  );
}
