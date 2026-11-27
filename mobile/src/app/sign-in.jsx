import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fieldErrorsOf } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button, ErrorBox, Input, Logo, Text, colors } from '../components/ui';

export default function SignIn() {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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

  const eye = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
      onPress={() => setShowPassword((v) => !v)}
      style={s.eye}
      hitSlop={6}
    >
      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
    </Pressable>
  );

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      {/* Decorative rings behind the header */}
      <View pointerEvents="none" style={[s.ring, { width: 420, height: 420, top: -170, right: -170 }]} />
      <View pointerEvents="none" style={[s.ring, { width: 260, height: 260, top: -90, right: -90, backgroundColor: 'rgba(61,220,151,0.05)' }]} />
      <View pointerEvents="none" style={[s.ring, { width: 220, height: 220, top: 210, left: -130 }]} />

      <ScrollView
        contentContainerStyle={[s.page, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.hero}>
          <Logo size={56} />
          <Text style={s.appName}>Banking App</Text>
          <Text style={s.tagline}>Your account, payees and transfers, wherever you are.</Text>
        </View>

        <View style={s.card}>
          <Text style={s.title}>Sign in</Text>
          <Text style={s.sub}>Welcome back. Enter your details to continue.</Text>

          <Input
            label="Email address" icon="mail-outline" value={email} onChangeText={setEmail} error={errors.email}
            placeholder="name@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address"
            textContentType="username" maxLength={256}
          />
          <Input
            label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} error={errors.password}
            placeholder="Your password" secureTextEntry={!showPassword} autoComplete="password" textContentType="password"
            maxLength={100} onSubmitEditing={submit} right={eye}
          />
          <ErrorBox error={error} />
          <Button title="Sign in" onPress={submit} busy={busy} />

          <View style={s.help}>
            <Ionicons name="help-circle-outline" size={18} color={colors.credit} />
            <Text style={s.helpText}>Forgot your password or locked out? Contact your bank to reset it.</Text>
          </View>
        </View>

        <View style={s.secure}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.heroMuted} />
          <Text style={s.secureText}>Secure, encrypted sign-in</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = {
  screen: { flex: 1, backgroundColor: colors.hero, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(61,220,151,0.16)' },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18 },
  hero: { alignItems: 'center', gap: 6, marginBottom: 28 },
  appName: { color: colors.heroInk, fontSize: 28, fontWeight: '600', letterSpacing: -0.6, marginTop: 16 },
  tagline: { color: colors.heroMuted, fontSize: 15, lineHeight: 21, maxWidth: 280, textAlign: 'center' },
  card: {
    backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 20,
    width: '100%', maxWidth: 440, alignSelf: 'center',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 30, shadowOffset: { width: 0, height: 16 }, elevation: 10,
  },
  title: { fontSize: 26, fontWeight: '600', letterSpacing: -0.5 },
  sub: { color: colors.muted, fontSize: 14, marginTop: 4, marginBottom: 20 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 3 },
  help: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18, padding: 12, borderRadius: 12,
    backgroundColor: colors.soft,
  },
  helpText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 18 },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20 },
  secureText: { color: colors.heroMuted, fontSize: 12 },
};
