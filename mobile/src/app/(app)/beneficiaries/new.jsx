import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { api, fieldErrorsOf } from '../../../api/client';
import { Button, Card, ErrorBox, Input, Text, colors, styles } from '../../../components/ui';
import { formatAccount } from '../../../lib/format';

export default function AddBeneficiary() {
  const [nickname, setNickname] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(null);

  const submit = async () => {
    // Same rules as the server's AddBeneficiaryRequest.
    const number = accountNumber.replace(/\s/g, '');
    const errs = {};
    if (!nickname.trim() || nickname.trim().length > 50) errs.nickname = 'Nickname must be 1-50 characters.';
    if (!/^\d{12}$/.test(number)) errs.accountNumber = 'Account number must be 12 digits.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      setAdded(await api('/api/customer/beneficiaries', { method: 'POST', body: { nickname: nickname.trim(), accountNumber: number } }));
    } catch (e) {
      const fieldErrs = fieldErrorsOf(e);
      setErrors(fieldErrs);
      setError(Object.keys(fieldErrs).length ? null : e); // field messages already explain validation errors
    } finally {
      setBusy(false);
    }
  };

  if (added) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Card>
          <Text style={[styles.title, { fontSize: 18, color: colors.credit }]}>Beneficiary saved</Text>
          <Text style={{ marginTop: 12, fontSize: 16, fontWeight: '600' }}>{added.nickname}</Text>
          <Text style={styles.muted}>Account holder: {added.accountHolder}</Text>
          <Text style={styles.muted}>{added.bankName}</Text>
          <Text style={{ fontFamily: 'monospace', marginTop: 4 }}>{formatAccount(added.accountNumber)}</Text>
        </Card>
        <Button title="Done" onPress={() => router.back()} />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <Input label="Nickname" value={nickname} onChangeText={setNickname} error={errors.nickname} maxLength={50} placeholder="e.g. Mom" />
          <Input
            label="Account number" value={accountNumber} onChangeText={setAccountNumber} error={errors.accountNumber}
            keyboardType="number-pad" maxLength={14} placeholder="12 digits"
          />
          <Text style={[styles.muted, { marginBottom: 8 }]}>We check the account exists and show the holder's name so you can confirm it.</Text>
          <ErrorBox error={error} />
          <Button title="Save beneficiary" onPress={submit} busy={busy} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
