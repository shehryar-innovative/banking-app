import { ScrollView, Text } from 'react-native';
import { useAuth } from '../../../auth/AuthContext';
import { Button, Card, styles } from '../../../components/ui';

export default function Profile() {
  const { user, logout } = useAuth();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card>
        <Text style={styles.muted}>Name</Text>
        <Text style={{ fontSize: 17, marginBottom: 10 }}>{user.fullName}</Text>
        <Text style={styles.muted}>Email</Text>
        <Text style={{ fontSize: 17 }}>{user.email}</Text>
      </Card>
      <Button title="Sign out" variant="secondary" onPress={logout} />
    </ScrollView>
  );
}
