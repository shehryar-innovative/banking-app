import { Stack } from 'expo-router';
import { headerTheme } from '../../components/ui';

// Signed-in area: tabs at the root, detail screens pushed on top.
export default function AppStack() {
  return (
    <Stack screenOptions={headerTheme}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="account/[id]" options={{ title: 'Statement' }} />
      <Stack.Screen name="beneficiaries/new" options={{ title: 'Add payee' }} />
    </Stack>
  );
}
