import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Modal, Pressable, Text as RNText, StyleSheet, TextInput, View } from 'react-native';

/** Emerald & Mint theme (same palette as the web portal). */
export const colors = {
  bg: '#f3f6f4',
  surface: '#ffffff',
  soft: '#edf2ef',
  text: '#0a1f18',
  muted: '#56675f',
  border: '#e2e8e5',
  hero: '#082a20',
  heroInk: '#f2faf6',
  heroMuted: '#93b3a7',
  heroRaised: '#10392d',
  heroLine: '#1d4a3d',
  heroSoftInk: '#9cbcb0',
  accent: '#3ddc97',
  accentInk: '#04261a',
  primary: '#082a20',
  danger: '#a8251a',
  dangerBg: '#fdecea',
  credit: '#0f7a52',
};

/** Geist faces loaded in the root layout (see app/_layout.jsx). */
export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  mono: 'GeistMono_400Regular',
};

/** Screen header style shared by the tab and stack navigators. */
export const headerTheme = {
  headerStyle: { backgroundColor: colors.bg },
  headerShadowVisible: false,
  headerTintColor: colors.text,
  headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 19, color: colors.text },
};

const FACE = { 100: 'regular', 200: 'regular', 300: 'regular', 400: 'regular', normal: 'regular', 500: 'medium', 600: 'semibold', 700: 'bold', bold: 'bold', 800: 'bold', 900: 'bold' };

/**
 * Text in the app's typeface. Custom fonts need one family per weight, so `fontWeight` is mapped to the
 * matching Geist face and `fontFamily: 'monospace'` to Geist Mono. Figures are tabular.
 */
export function Text({ style, ...props }) {
  const { fontWeight, fontFamily, ...rest } = StyleSheet.flatten(style) ?? {};
  const family = fontFamily === 'monospace' ? fonts.mono : fontFamily ?? fonts[FACE[fontWeight ?? 400] ?? 'regular'];
  return <RNText {...props} style={[base.text, rest, { fontFamily: family }]} />;
}

export function Button({ title, onPress, busy, disabled, variant = 'primary' }) {
  const off = disabled || busy;
  const secondary = variant === 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, variant === 'danger' && { backgroundColor: colors.danger }, pressed && { opacity: 0.85 }, off && { opacity: 0.55 }]}
    >
      {busy ? (
        <ActivityIndicator color={secondary ? colors.text : colors.heroInk} />
      ) : (
        <Text style={[styles.buttonText, secondary && { color: colors.text }]}>{title}</Text>
      )}
    </Pressable>
  );
}

/** Labelled text field. Optional `icon` (Ionicons name) on the left and `right` element (e.g. a show-password button). */
export function Input({ label, error, icon, right, style, ...props }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputBox, error && { borderColor: colors.danger }, style]}>
        {icon ? <Ionicons name={icon} size={19} color={colors.muted} style={{ marginLeft: 14 }} /> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#8a9a93"
          style={[styles.input, icon && { paddingLeft: 10 }]}
          {...props}
        />
        {right}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/** App logo: jade tile with a bank-building mark (same as the web portal). */
export function Logo({ size = 44 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.25, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="bank-outline" size={size * 0.56} color={colors.accentInk} />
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
          <Text style={[styles.title, { fontSize: 19 }]}>{title}</Text>
          <Text style={{ color: colors.muted, marginVertical: 12, lineHeight: 20 }}>{message}</Text>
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

/** Round initials badge. */
export function Avatar({ name, size = 40, tone = 'soft' }) {
  const bg = { soft: colors.soft, accent: colors.accent, light: colors.heroInk }[tone];
  const fg = tone === 'accent' ? colors.accentInk : tone === 'light' ? colors.hero : colors.text;
  const letters = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Text style={{ fontWeight: '700', fontSize: size * 0.34, color: fg }}>{letters}</Text>
    </View>
  );
}

const base = StyleSheet.create({
  text: { color: colors.text, fontVariant: ['tabular-nums'] },
});

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, gap: 14 },
  title: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.5 },
  muted: { color: colors.muted },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '500', color: colors.text, marginBottom: 6 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    height: 50, backgroundColor: colors.surface,
  },
  input: {
    flex: 1, alignSelf: 'stretch', paddingHorizontal: 14, minWidth: 0,
    fontSize: 16, color: colors.text, fontFamily: fonts.regular,
  },
  fieldError: { color: colors.danger, fontSize: 13, marginTop: 4 },
  button: { backgroundColor: colors.primary, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 4, paddingHorizontal: 16 },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: colors.heroInk, fontSize: 16, fontWeight: '600' },
  alert: { backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12 },
  alertText: { color: colors.danger },
  alertRef: { color: colors.danger, opacity: 0.85, fontSize: 12, marginTop: 4, fontFamily: 'monospace' },
  backdrop: { flex: 1, backgroundColor: 'rgba(4,20,15,0.55)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: colors.surface, borderRadius: 20, padding: 22, width: '100%', maxWidth: 420, alignSelf: 'center' },
  section: { fontSize: 13, fontWeight: '600', color: colors.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
});
