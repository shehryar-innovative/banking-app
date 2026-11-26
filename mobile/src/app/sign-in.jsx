import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fieldErrorsOf } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button, Card, ErrorBox, Input, styles } from '../components/ui';

export default function SignIn() {
  const { login } = useAuth();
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
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Banking</Text>
          <Text style={styles.muted}>Sign in to your account</Text>
          <Card>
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
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
