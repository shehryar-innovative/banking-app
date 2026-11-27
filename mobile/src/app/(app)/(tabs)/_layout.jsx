import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { colors, fonts, headerTheme } from '../../../components/ui';

const icon = (name) => ({ color, size }) => <Ionicons name={name} color={color} size={size} />;

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        ...headerTheme,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarAccessibilityLabel: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="transfer" options={{ title: 'Transfer', tabBarAccessibilityLabel: 'Transfer', tabBarIcon: icon('arrow-up-circle-outline') }} />
      <Tabs.Screen name="beneficiaries" options={{ title: 'Payees', tabBarAccessibilityLabel: 'Payees', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarAccessibilityLabel: 'Profile', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
