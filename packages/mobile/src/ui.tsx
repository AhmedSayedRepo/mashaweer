import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, fontSize, radius, space, touch } from './theme';

/* ---------- Sign header: the petrol enamel plaque every screen hangs from ---------- */

export type SignProps = {
  title: string;
  sub?: string;
  /** A line under the plaque; turns the bar into the taller welcome version used on sign-in. */
  tagline?: string;
  action?: { label: string; onPress: () => void };
};

export function SignHeader({ title, sub, tagline, action }: SignProps) {
  return (
    <SafeAreaView edges={['top']} style={styles.signBar}>
      <View style={styles.signRow}>
        <View style={[styles.plaque, tagline && styles.plaqueXl]} accessibilityRole="header">
          <Text style={[styles.plaqueWord, tagline && styles.plaqueWordXl]}>{title}</Text>
          {sub ? <Text style={styles.plaqueSub}>{sub}</Text> : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="button"
            onPress={action.onPress}
            hitSlop={8}
            style={({ pressed }) => [styles.signAction, pressed && { backgroundColor: colors.signDeep }]}
          >
            <Text style={styles.signActionText}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </SafeAreaView>
  );
}

export function Screen({ children, sign }: { children: ReactNode; sign?: SignProps }) {
  return (
    <View style={styles.page}>
      {sign ? <SignHeader {...sign} /> : null}
      <SafeAreaView edges={sign ? ['bottom', 'left', 'right'] : undefined} style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/* ---------- Type ---------- */

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

export function Body({ children, muted, testID }: { children: ReactNode; muted?: boolean; testID?: string }) {
  return (
    <Text testID={testID} style={[styles.body, muted && { color: colors.muted }]}>
      {children}
    </Text>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View style={[styles.edgeBox, { backgroundColor: colors.dangerBg }]}>
      <View style={[styles.edge, { backgroundColor: colors.danger }]} />
      <Text accessibilityRole="alert" style={[styles.edgeBody, styles.errorText]} testID="error-text">
        {children}
      </Text>
    </View>
  );
}

/* ---------- Containers ---------- */

/** A white panel; the optional title sits on a tinted band like the admin's panel headings. */
export function Panel({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.panel, style]}>
      {title ? (
        <View style={styles.panelHead}>
          <Text accessibilityRole="header" style={styles.panelTitle}>
            {title}
          </Text>
        </View>
      ) : null}
      <View style={styles.panelBody}>{children}</View>
    </View>
  );
}

type Tone = 'info' | 'success' | 'warning' | 'danger';
const TONE: Record<Tone, { fg: string; bg: string }> = {
  info: { fg: colors.sign, bg: colors.signTint },
  success: { fg: colors.success, bg: colors.successBg },
  warning: { fg: colors.warning, bg: colors.warningBg },
  danger: { fg: colors.danger, bg: colors.dangerBg },
};

/** A state block: a coloured edge, a short headline and one or two lines of what to do. */
export function StatusNote({ tone, title, children, testID }: { tone: Tone; title: string; children?: ReactNode; testID?: string }) {
  const t = TONE[tone];
  return (
    <View testID={testID} style={[styles.edgeBox, { backgroundColor: t.bg }]}>
      {/* The coloured edge is a View, not borderStart, so it sits on the reading-start side on every platform. */}
      <View style={[styles.edge, { backgroundColor: t.fg }]} />
      <View style={[styles.edgeBody, { gap: space[1] }]}>
        <Text style={[styles.noteTitle, { color: t.fg }]}>{title}</Text>
        {children ? <Text style={styles.noteBody}>{children}</Text> : null}
      </View>
    </View>
  );
}

/** A labelled value on one line, e.g. "ساري لحد | 23 ديسمبر 2026". */
export function InfoRow({ label, children, testID }: { label: string; children: ReactNode; testID?: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text testID={testID} style={styles.infoValue}>
        {children}
      </Text>
    </View>
  );
}

/* ---------- Sign pieces ---------- */

/** A zone name as a small white street plaque with a petrol frame. */
export function ZoneSign({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <View style={[styles.zoneSign, size === 'lg' && styles.zoneSignLg]}>
      <Text style={[styles.zoneSignText, size === 'lg' && { fontSize: fontSize.xl }]}>{name}</Text>
    </View>
  );
}

/** A motorcycle plate number, set like a plate. */
export function Plate({ value }: { value: string }) {
  return (
    <View style={styles.plate}>
      <Text style={styles.plateText}>{value}</Text>
    </View>
  );
}

/* ---------- Inputs ---------- */

export function Field({
  label,
  hint,
  ltr,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label: string; hint?: string; ltr?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space[2] }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, ltr && styles.inputLtr, focused && styles.inputFocused, style]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'quiet';
  testID?: string;
}) {
  const inactive = disabled || loading;
  const primary = variant === 'primary';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'quiet' && styles.buttonQuiet,
        pressed && (primary ? { backgroundColor: colors.signDeep } : { backgroundColor: colors.signTint }),
        inactive && { opacity: 0.55 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.onSign : colors.sign} />
      ) : (
        <Text style={[styles.buttonText, !primary && { color: colors.sign }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Loading() {
  return (
    <View style={styles.loading}>
      <View style={styles.plaque}>
        <Text style={styles.plaqueWord}>مشاوير</Text>
      </View>
      <ActivityIndicator size="large" color={colors.onSign} accessibilityLabel="بنحمّل" />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },

  signBar: { backgroundColor: colors.sign },
  signRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[4],
    gap: space[3],
  },
  plaque: {
    borderWidth: 1.5,
    borderColor: colors.signKeyline,
    borderRadius: radius.sm,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    alignItems: 'flex-start',
  },
  plaqueXl: { paddingHorizontal: space[5], paddingVertical: space[3] },
  plaqueWordXl: { fontSize: 34, lineHeight: 46 },
  tagline: {
    fontFamily: font.regular,
    fontSize: fontSize.lg,
    lineHeight: 26,
    color: colors.onSign,
    paddingHorizontal: space[4],
    paddingBottom: space[6],
  },
  plaqueWord: { fontFamily: font.heavy, fontSize: fontSize['2xl'], color: colors.onSign, lineHeight: 32 },
  plaqueSub: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.onSignMuted, lineHeight: 18 },
  signAction: {
    minHeight: touch - 8,
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.signKeyline,
    justifyContent: 'center',
  },
  signActionText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.onSign },

  title: { fontFamily: font.heavy, fontSize: fontSize['3xl'] - 2, lineHeight: 38, color: colors.ink },
  body: { fontFamily: font.regular, fontSize: fontSize.lg, color: colors.inkSoft, lineHeight: 26 },

  edgeBox: { flexDirection: 'row', borderRadius: radius.md, overflow: 'hidden' },
  edge: { width: 4 },
  edgeBody: { flex: 1, paddingVertical: space[3], paddingHorizontal: space[4] },
  errorText: { fontFamily: font.medium, color: colors.danger, fontSize: fontSize.md, lineHeight: 22 },

  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  panelHead: {
    backgroundColor: colors.signTint,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  panelTitle: { fontFamily: font.bold, fontSize: fontSize.md, color: colors.sign },
  panelBody: { padding: space[4], gap: space[4] },

  noteTitle: { fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 24 },
  noteBody: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 22, color: colors.inkSoft },

  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[3] },
  infoLabel: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
  infoValue: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink, fontVariant: ['tabular-nums'], flexShrink: 1 },

  zoneSign: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.sign,
    borderRadius: radius.xs,
    paddingHorizontal: space[3],
    paddingVertical: 2,
  },
  zoneSignLg: { paddingHorizontal: space[4], paddingVertical: space[1] },
  zoneSignText: { fontFamily: font.heavy, fontSize: fontSize.md, color: colors.sign, lineHeight: 24 },

  plate: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: radius.sm,
    paddingHorizontal: space[3],
    paddingVertical: 2,
  },
  plateText: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.ink, letterSpacing: 1, fontVariant: ['tabular-nums'] },

  label: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  hint: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  input: {
    minHeight: touch + 4,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    fontFamily: font.regular,
    fontSize: fontSize.lg + 1,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  inputLtr: { writingDirection: 'ltr', fontVariant: ['tabular-nums'], letterSpacing: 0.5 },
  inputFocused: { borderColor: colors.sign, borderWidth: 2 },

  button: {
    minHeight: touch + 4,
    backgroundColor: colors.sign,
    borderRadius: radius.md,
    paddingHorizontal: space[5],
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.sign },
  buttonQuiet: { backgroundColor: 'transparent' },
  buttonText: { fontFamily: font.bold, color: colors.onSign, fontSize: fontSize.lg + 1 },

  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[6], backgroundColor: colors.sign },
});
