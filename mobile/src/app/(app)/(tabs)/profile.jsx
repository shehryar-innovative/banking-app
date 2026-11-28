import { ScrollView, View } from 'react-native';
import { useAuth } from '../../../auth/AuthContext';
import { Avatar, Button, Card, Text, colors, styles } from '../../../components/ui';

function Row({ label, value, last }) {
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: 16, fontWeight: '500', marginTop: 2 }}>{value}</Text>
    </View>
  );
}

export default function Profile() {
  const { user, logout } = useAuth();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <Avatar name={user.fullName} size={72} tone="accent" />
        <Text style={[styles.title, { fontSize: 22 }]}>{user.fullName}</Text>
      </View>
      <Card style={{ paddingVertical: 6 }}>
        <Row label="Name" value={user.fullName} />
        <Row label="Email" value={user.email} last />
      </Card>
      <Button title="Sign out" variant="secondary" onPress={logout} />
    </ScrollView>
  );
}
