import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { api, fieldErrorsOf } from '../../../api/client';
import { Button, Card, ErrorBox, Input, Text, colors, styles } from '../../../components/ui';
import { formatAccount, formatDateTime, formatMoney } from '../../../lib/format';
import { useApi } from '../../../lib/useApi';

const EMPTY = { fromAccountId: null, toAccountNumber: '', amount: '', description: '' };

function Chip({ label, sub, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={onPress}
      style={[t.chip, selected && t.chipActive]}
    >
      <Text style={[t.chipLabel, selected && { color: colors.heroInk }]}>{label}</Text>
      {sub ? <Text style={[t.chipSub, selected && { color: colors.heroSoftInk }]}>{sub}</Text> : null}
    </Pressable>
  );
}

function Row({ label, value, mono }) {
  return (
    <View style={t.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[t.rowValue, mono && { fontFamily: 'monospace' }]}>{value}</Text>
    </View>
  );
}

export default function Transfer() {
  const params = useLocalSearchParams(); // ?to=<account number> from the Beneficiaries tab
  const accounts = useApi('/api/customer/accounts');
  const beneficiaries = useApi('/api/customer/beneficiaries');
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [step, setStep] = useState('form'); // form -> review -> done
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);

  // Refresh balances and beneficiaries whenever the tab is opened again.
  const firstFocus = useRef(true);
  const { refresh: refreshAccounts } = accounts;
  const { refresh: refreshBeneficiaries } = beneficiaries;
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    refreshAccounts();
    refreshBeneficiaries();
  }, [refreshAccounts, refreshBeneficiaries]));

  // Prefill the recipient when opened from a beneficiary.
  useEffect(() => {
    if (params.to) {
      setForm((f) => ({ ...f, toAccountNumber: String(params.to) }));
      setStep('form');
      setErrors({});
      setError(null);
    }
  }, [params.to]);

  const myAccounts = (accounts.data ?? []).filter((a) => a.isActive);
  const fromId = form.fromAccountId ?? myAccounts[0]?.id ?? null; // default to the first account
  const from = myAccounts.find((a) => a.id === fromId);
  const toNumber = form.toAccountNumber.replace(/\s/g, '');
  const beneficiary = (beneficiaries.data ?? []).find((b) => b.accountNumber === toNumber);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const review = () => {
    // Same rules as the server's TransferRequest; the balance check is repeated atomically on the server.
    const errs = {};
    const amountText = form.amount.trim();
    const amount = Number(amountText);
    if (!from) errs.fromAccountId = 'Choose the account to transfer from.';
    if (!/^\d{12}$/.test(toNumber)) errs.toAccountNumber = 'Account number must be 12 digits.';
    else if (from && toNumber === from.accountNumber) errs.toAccountNumber = 'You cannot transfer to the same account.';
    if (!/^\d+(\.\d{1,2})?$/.test(amountText) || amount < 0.01) errs.amount = 'Enter an amount of at least 0.01 with at most 2 decimals.';
    else if (amount > 1e9) errs.amount = 'Amount is too large.';
    else if (from && amount > from.balance) errs.amount = `Insufficient balance (available ${formatMoney(from.balance)}).`;
    if (form.description.length > 140) errs.description = 'At most 140 characters.';
    setErrors(errs);
    setError(null);
    if (!Object.keys(errs).length) setStep('review');
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api('/api/customer/transfers', {
        method: 'POST',
        body: { fromAccountId: from.id, toAccountNumber: toNumber, amount: Number(form.amount), description: form.description.trim() || null },
      });
      setReceipt(result);
      setStep('done');
      refreshAccounts();
    } catch (e) {
      const fieldErrs = fieldErrorsOf(e);
      setErrors(fieldErrs);
      setError(Object.keys(fieldErrs).length ? null : e);
      setStep('form'); // let the user fix and retry
      refreshAccounts();
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setForm({ ...EMPTY, fromAccountId: form.fromAccountId });
    setReceipt(null);
    setErrors({});
    setError(null);
    setStep('form');
    if (params.to) router.setParams({ to: undefined });
  };

  if (step === 'done' && receipt) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Card>
          <Text style={[styles.title, { color: colors.credit }]}>Transfer complete</Text>
          <Text style={t.bigAmount}>{formatMoney(receipt.amount)}</Text>
          <Row label="To" value={receipt.toAccountHolder || 'Recipient'} />
          <Row label="To account" value={formatAccount(receipt.toAccountNumber)} mono />
          <Row label="From account" value={formatAccount(receipt.fromAccountNumber)} mono />
          <Row label="Balance after" value={formatMoney(receipt.balanceAfter)} />
          <Row label="Date" value={formatDateTime(receipt.createdAt)} />
          <Row label="Reference" value={receipt.reference} mono />
        </Card>
        <Button title="New transfer" onPress={reset} />
        <Button title="View statement" variant="secondary" onPress={() => { const id = from?.id; reset(); router.push(`/account/${id}`); }} />
      </ScrollView>
    );
  }

  if (step === 'review') {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Review transfer</Text>
        <Card>
          <Text style={t.bigAmount}>{formatMoney(Number(form.amount))}</Text>
          <Row label="From" value={formatAccount(from.accountNumber)} mono />
          <Row label="To" value={beneficiary ? `${beneficiary.nickname} (${beneficiary.accountHolder})` : 'Account number'} />
          <Row label="To account" value={formatAccount(toNumber)} mono />
          {form.description.trim() ? <Row label="Description" value={form.description.trim()} /> : null}
          <Row label="Balance after" value={formatMoney(from.balance - Number(form.amount))} />
        </Card>
        <Text style={styles.muted}>Transfers are immediate and cannot be undone.</Text>
        <ErrorBox error={error} />
        <Button title={`Send ${formatMoney(Number(form.amount))}`} onPress={send} busy={busy} />
        <Button title="Edit" variant="secondary" onPress={() => setStep('form')} disabled={busy} />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ErrorBox error={accounts.error || error} />

        <Text style={t.section}>From</Text>
        <View style={t.chips} accessibilityRole="radiogroup">
          {myAccounts.map((a) => (
            <Chip key={a.id} label={formatAccount(a.accountNumber)} sub={`${a.bankCode} · ${formatMoney(a.balance)}`}
              selected={a.id === fromId} onPress={() => set('fromAccountId')(a.id)} />
          ))}
          {accounts.data && myAccounts.length === 0 && <Text style={styles.muted}>You have no active accounts.</Text>}
        </View>
        {errors.fromAccountId ? <Text style={styles.fieldError}>{errors.fromAccountId}</Text> : null}

        <Text style={t.section}>To</Text>
        {(beneficiaries.data ?? []).length > 0 && (
          <View style={t.chips} accessibilityRole="radiogroup">
            {beneficiaries.data.map((b) => (
              <Chip key={b.id} label={b.nickname} sub={b.accountHolder}
                selected={b.accountNumber === toNumber} onPress={() => set('toAccountNumber')(b.accountNumber)} />
            ))}
          </View>
        )}
        <Card>
          <Input
            label="Account number" value={form.toAccountNumber} onChangeText={set('toAccountNumber')} error={errors.toAccountNumber}
            keyboardType="number-pad" maxLength={14} placeholder="12 digits"
          />
          <Input
            label="Amount" value={form.amount} onChangeText={set('amount')} error={errors.amount}
            keyboardType="decimal-pad" placeholder="0.00" maxLength={13}
          />
          <Input
            label="Description (optional)" value={form.description} onChangeText={set('description')} error={errors.description}
            maxLength={140} placeholder="e.g. Rent"
          />
          <Button title="Review" onPress={review} disabled={!accounts.data} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const t = {
  section: styles.section,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.hero, borderColor: colors.hero },
  chipLabel: { color: colors.text, fontWeight: '600', fontSize: 14 },
  chipSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowValue: { color: colors.text, flexShrink: 1, textAlign: 'right', fontWeight: '500' },
  bigAmount: { fontSize: 34, fontWeight: '600', letterSpacing: -0.8, color: colors.text, marginVertical: 8 },
};
