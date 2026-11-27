import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fieldErrorsOf } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button, ErrorBox, Input, Text, colors, styles } from '../components/ui';

export default function SignIn() {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    // Same rules as the server's LoginRequest.
    const errs = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Enter a valid email address.';
    if (password.length < 8 || password.length > 100) errs.password = 'Password must be 8-100 characters.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      const fieldErrs = fieldErrorsOf(e);
      setErrors(fieldErrs);
      setError(Object.keys(fieldErrs).length ? null : e); // field messages already explain validation errors
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { paddingTop: insets.top + 32 }]}>
          <View style={s.brand}>
            <View style={s.mark}><Text style={s.markText}>B</Text></View>
            <Text style={s.brandName}>Banking App</Text>
          </View>
          <Text style={s.heading}>Welcome back</Text>
          <Text style={s.sub}>Sign in to see your balance, statement and payees, and to send money.</Text>
        </View>

        <View style={s.form}>
          <Input
            label="Email" value={email} onChangeText={setEmail} error={errors.email}
            autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" maxLength={256}
          />
          <Input
            label="Password" value={password} onChangeText={setPassword} error={errors.password}
            secureTextEntry autoComplete="password" textContentType="password" maxLength={100} onSubmitEditing={submit}
          />
          <ErrorBox error={error} />
          <Button title="Sign in" onPress={submit} busy={busy} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = {
  hero: {
    backgroundColor: colors.hero, paddingHorizontal: 24, paddingBottom: 80, gap: 10,
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 28 },
  mark: { width: 36, height: 36, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  markText: { color: colors.accentInk, fontSize: 18, fontWeight: '600' },
  brandName: { color: colors.heroInk, fontSize: 17, fontWeight: '600' },
  heading: { color: colors.heroInk, fontSize: 30, fontWeight: '600', letterSpacing: -0.6 },
  sub: { color: colors.heroMuted, fontSize: 15, lineHeight: 21 },
  form: {
    marginTop: -52, marginHorizontal: 18, padding: 20, borderRadius: 18, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: '#082a20', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 4,
  },
};
