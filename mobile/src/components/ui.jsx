import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const colors = {
  bg: '#f5f6f8',
  surface: '#ffffff',
  text: '#1c2430',
  muted: '#5d6b7e',
  border: '#dde2e8',
  primary: '#1f5fbf',
  danger: '#a12626',
  dangerBg: '#fdecec',
  credit: '#1d6b35',
};

export function Button({ title, onPress, busy, disabled, variant = 'primary' }) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [styles.button, variant === 'secondary' && styles.buttonSecondary, variant === 'danger' && { backgroundColor: colors.danger }, (pressed || off) && { opacity: 0.7 }]}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.primary : '#fff'} />
      ) : (
        <Text style={[styles.buttonText, variant === 'secondary' && { color: colors.primary }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Input({ label, error, ...props }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, error && { borderColor: colors.danger }]}
        {...props}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/** Shows an ApiError with its support reference (correlation ID). */
export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <View style={styles.alert} accessibilityRole="alert">
      <Text style={styles.alertText}>{error.message}</Text>
      {error.correlationId ? <Text style={styles.alertRef}>Reference: {error.correlationId}</Text> : null}
    </View>
  );
}

/** In-app confirmation dialog (Alert.alert does not work on web). */
export function ConfirmDialog({ visible, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={[styles.title, { fontSize: 18 }]}>{title}</Text>
          <Text style={{ color: colors.text, marginVertical: 12 }}>{message}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Cancel" variant="secondary" onPress={onCancel} /></View>
            <View style={{ flex: 1 }}><Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} busy={busy} onPress={onConfirm} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted },
  card: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 16 },
  field: { marginBottom: 12 },
  label: { fontSize: 14, color: colors.text, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 16, color: colors.text, backgroundColor: colors.surface,
  },
  fieldError: { color: colors.danger, fontSize: 13, marginTop: 4 },
  button: { backgroundColor: colors.primary, borderRadius: 8, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  buttonSecondary: { backgroundColor: '#e7eefb' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  alert: { backgroundColor: colors.dangerBg, borderRadius: 8, padding: 12 },
  alertText: { color: colors.danger },
  alertRef: { color: colors.danger, opacity: 0.8, fontSize: 12, marginTop: 4, fontFamily: 'monospace' },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,15,25,0.5)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
