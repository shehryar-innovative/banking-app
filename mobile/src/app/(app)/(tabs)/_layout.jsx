import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { colors } from '../../../components/ui';

const icon = (name) => ({ color, size }) => <Ionicons name={name} color={color} size={size} />;

export default function AppTabs() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary, headerTitleStyle: { fontWeight: '600' } }}>
      <Tabs.Screen name="index" options={{ title: 'Accounts', tabBarAccessibilityLabel: 'Accounts', tabBarIcon: icon('wallet-outline') }} />
      <Tabs.Screen name="transfer" options={{ title: 'Transfer', tabBarAccessibilityLabel: 'Transfer', tabBarIcon: icon('swap-horizontal-outline') }} />
      <Tabs.Screen name="beneficiaries" options={{ title: 'Beneficiaries', tabBarAccessibilityLabel: 'Beneficiaries', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarAccessibilityLabel: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
