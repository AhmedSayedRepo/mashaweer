import Ionicons from '@expo/vector-icons/Ionicons';
import { callPhone, colors, font, fontSize, logged, radius, space, touch, shadow, type ScreenScroll, glass, HeaderSwitches } from '@mashaweer/mobile';
import { toLocalEgyptPhone, tr, currentLang } from '@mashaweer/shared';
import { useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Tone } from '../lib/format';
import { MenuButton } from './SideMenu';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------------------------------------------------------------- header */

/** The chevron that points into a row: the way the language reads. */
const INTO = currentLang() === 'en' ? 'chevron-forward' : 'chevron-back';

/** The petrol sign bar every screen hangs from: title on the reading-start side, one action on the other. */
export function AppHeader({
  title,
  meta,
  onBack,
  action,
}: {
  title: string;
  meta?: string;
  onBack?: () => void;
  action?: { icon: IconName; label: string; onPress: () => void };
}) {
  return (
    <SafeAreaView edges={['top']} style={s.header}>
      <View style={s.headerRow}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('رجوع')}
            onPress={logged('رجوع', onBack)}
            hitSlop={10}
            style={s.headerIcon}
          >
            {/* "Back" points to where the page started from: right in Arabic, left in English. */}
            <Ionicons name={currentLang() === 'en' ? 'arrow-back' : 'arrow-forward'} size={22} color={colors.onSign} />
          </Pressable>
        ) : (
          // A section of the dashboard, not a page inside one: it has the side menu.
          <MenuButton />
        )}
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.headerTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {title}
          </Text>
          {meta ? (
            <Text style={s.headerMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={logged(action.label, action.onPress)}
            hitSlop={8}
            style={({ pressed }) => [s.headerAction, pressed && { backgroundColor: colors.signDeep }]}
          >
            <Ionicons name={action.icon} size={18} color={colors.onSign} />
            <Text style={s.headerActionText}>{action.label}</Text>
          </Pressable>
        ) : null}
        {onBack ? null : <HeaderSwitches />}
      </View>
    </SafeAreaView>
  );
}

/** A scrolling screen body with pull to refresh. */
export function Page({
  children,
  refreshing,
  onRefresh,
  padded = true,
  scroller,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  /** For a screen that moves its own page. */
  scroller?: Ref<ScreenScroll>;
}) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroller}
        style={{ flex: 1, ...glass.page }}
        contentContainerStyle={[padded && s.page]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Spinner() {
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={colors.accent} accessibilityLabel={tr('بنحمّل')} />
    </View>
  );
}

/* --------------------------------------------------------------- panels */

/** A white panel with a tinted heading band and an optional count plate. */
export function Section({
  title,
  count,
  hint,
  children,
  tone,
}: {
  title: string;
  count?: number;
  hint?: string;
  children: ReactNode;
  tone?: 'warn' | 'bad';
}) {
  return (
    <View style={s.panel}>
      <View
        style={[
          s.panelHead,
          tone === 'bad' && glass.band.danger,
          tone === 'warn' && glass.band.warning,
        ]}
      >
        <Text
          accessibilityRole="header"
          style={[
            s.panelTitle,
            tone === 'bad' && { color: colors.danger },
            tone === 'warn' && { color: colors.warning },
          ]}
        >
          {title}
        </Text>
        {count != null ? (
          <View
            style={[
              s.count,
              tone === 'bad' && { backgroundColor: colors.dangerFill },
              tone === 'warn' && { backgroundColor: colors.warningFill },
            ]}
          >
            <Text style={s.countText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {hint ? <Text style={s.panelHint}>{hint}</Text> : null}
      <View>{children}</View>
    </View>
  );
}

/** One row of a list: a title line, detail lines, and buttons underneath. Tapping opens the detail. */
export function Row({
  kind,
  title,
  badge,
  lines,
  figures,
  meta,
  actions,
  onPress,
  testID,
}: {
  kind?: string;
  title: string;
  badge?: ReactNode;
  lines?: (string | null | undefined | false)[];
  /** The row's numbers, side by side, each with its name. `wide` gives a longer value more room. */
  figures?: { label: string; value: string | number; wide?: boolean }[];
  meta?: ReactNode;
  actions?: ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const body = (
    <View style={{ flex: 1, gap: space[1] }}>
      <View style={s.rowTitleLine}>
        {kind ? <Text style={s.kind}>{kind}</Text> : null}
        <Text style={s.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {/* At the far end, so the states of a list line up under each other. */}
        {badge ? <View style={s.rowBadge}>{badge}</View> : null}
      </View>
      {(lines ?? []).filter(Boolean).map((l, i) => (
        <Text key={i} style={[s.rowLine, i > 0 && s.rowSub]} numberOfLines={2}>
          {l as string}
        </Text>
      ))}
      {figures ? (
        <View style={s.figures}>
          {figures.map((f, i) => (
            <View key={f.label} style={[s.figure, f.wide && { flex: 2 }, i > 0 && s.figureLine]}>
              <Text style={s.figureValue}>{f.value}</Text>
              <Text style={s.figureLabel}>{f.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {meta ? <View style={s.rowMeta}>{meta}</View> : null}
    </View>
  );
  return (
    <View style={s.row} testID={testID}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [s.rowPress, pressed && { opacity: 0.6 }]}
        >
          {body}
          {/* RTL: "open" points to the left. */}
          <Ionicons name={INTO} size={18} color={colors.lineStrong} />
        </Pressable>
      ) : (
        <View style={s.rowPress}>{body}</View>
      )}
      {actions ? <View style={s.rowActions}>{actions}</View> : null}
    </View>
  );
}

export function Empty({
  icon = 'checkmark-done-circle-outline',
  title,
  children,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <View style={s.empty}>
      <Ionicons name={icon} size={36} color={colors.success} />
      <Text style={s.emptyTitle}>{title}</Text>
      {children ? <Text style={s.emptyBody}>{children}</Text> : null}
    </View>
  );
}

export function LoadError({ show, onRetry }: { show: boolean; onRetry?: () => void }) {
  if (!show) return null;
  return (
    <View style={[s.note, { backgroundColor: colors.dangerBg }, glass.band.danger]}>
      <Ionicons name="cloud-offline-outline" size={20} color={colors.danger} />
      <Text style={[s.noteText, { color: colors.danger }]}>{tr('مقدرناش نجيب آخر البيانات. اسحب لتحت عشان تحاول تاني.')}</Text>
      {onRetry ? <Btn small variant="quiet" title={tr('حاول تاني')} onPress={onRetry} /> : null}
    </View>
  );
}

export function Note({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'ok';
  children: ReactNode;
}) {
  const c = {
    info: [colors.accent, colors.signTint, 'information-circle'],
    warn: [colors.warning, colors.warningBg, 'warning'],
    bad: [colors.danger, colors.dangerBg, 'alert-circle'],
    ok: [colors.success, colors.successBg, 'checkmark-circle'],
  } as const;
  const [fg, bg, icon] = c[tone];
  return (
    <View style={[s.note, { backgroundColor: bg }, glass.band[tone === 'warn' ? 'warning' : tone === 'bad' ? 'danger' : tone === 'ok' ? 'success' : 'info']]}>
      <Ionicons name={icon} size={20} color={fg} />
      <Text style={[s.noteText, { color: tone === 'info' ? colors.inkSoft : fg }]}>{children}</Text>
    </View>
  );
}

/* ----------------------------------------------------------------- bits */

const BADGE: Record<Tone, [string, string]> = {
  ok: [colors.success, colors.successBg],
  warn: [colors.warning, colors.warningBg],
  bad: [colors.danger, colors.dangerBg],
  none: [colors.muted, colors.ground],
};

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const [fg, bg] = BADGE[tone];
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeText, { color: fg }]}>{children}</Text>
    </View>
  );
}

/** A count set like a house-number plate. */
export function NumPlate({ value, small }: { value: number | string; small?: boolean }) {
  return (
    <View style={[s.numPlate, small && { paddingHorizontal: space[2] }]}>
      <Text style={[s.numPlateText, small && { fontSize: fontSize.lg }]}>{value}</Text>
    </View>
  );
}

/** A grid of headline numbers. */
export function Stats({
  items,
  compact,
}: {
  items: { label: string; value: number | string; of?: string; onPress?: () => void; short?: string; total?: number }[];
  /** Three to a row, plain figures: for a screen whose work starts under them. */
  compact?: boolean;
}) {
  if (compact)
    return (
      <View style={s.stats}>
        {items.map((it) => (
          <Pressable
            key={it.label}
            disabled={!it.onPress}
            onPress={it.onPress}
            accessibilityRole={it.onPress ? 'button' : undefined}
            accessibilityLabel={`${it.label}: ${it.value}${it.total != null ? tr(' من {0}', it.total) : ''}`}
            style={({ pressed }) => [s.stat, s.statCompact, pressed && { backgroundColor: colors.signTint }]}
          >
            {it.onPress ? <Ionicons name={INTO} size={14} color={colors.lineStrong} style={s.statOpenCompact} /> : null}
            <Text style={s.compactValue}>{it.total != null ? `${it.value}/${it.total}` : it.value}</Text>
            <Text style={s.compactLabel} numberOfLines={1}>
              {it.short ?? it.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  return (
    <View style={s.stats}>
      {items.map((it) => (
        <Pressable
          key={it.label}
          disabled={!it.onPress}
          onPress={it.onPress}
          accessibilityRole={it.onPress ? 'button' : undefined}
          style={({ pressed }) => [s.stat, pressed && { backgroundColor: colors.signTint }]}
        >
          {/* RTL: "open" points to the left. */}
          {it.onPress ? <Ionicons name={INTO} size={16} color={colors.lineStrong} style={s.statOpen} /> : null}
          <View style={[s.statValue, it.onPress && s.statValueBesideOpen]}>
            {/* A plate is for a count. A time or a sum in words is too long for one. */}
            {typeof it.value === 'number' ? <NumPlate value={it.value} /> : <Text style={s.statText}>{it.value}</Text>}
            {it.of ? <Text style={s.statOf}>{it.of}</Text> : null}
          </View>
          <Text style={s.statLabel}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A heading over a group of panels. */
export function Heading({ children, tone }: { children: string; tone?: 'bad' }) {
  return (
    <Text accessibilityRole="header" style={[s.heading, tone === 'bad' && { color: colors.danger }]}>
      {children}
    </Text>
  );
}

/** One panel holding several folded lists. */
export function Folds({ children }: { children: ReactNode }) {
  return <View style={s.panel}>{children}</View>;
}

/** A list that stays folded to its name and count until it is wanted. */
export function Fold({ title, count, tone, hint, children }: { title: string; count: number; tone?: 'warn'; hint?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.fold}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={logged(title, () => setOpen((o) => !o))}
        style={({ pressed }) => [s.foldHead, pressed && { backgroundColor: colors.signTint }]}
      >
        <Text style={s.foldTitle}>{title}</Text>
        <View style={[s.count, tone === 'warn' && { backgroundColor: colors.warningFill }]}>
          <Text style={s.countText}>{count}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : INTO} size={18} color={colors.lineStrong} />
      </Pressable>
      {open ? (
        <View>
          {hint ? <Text style={[s.panelHint, s.foldHint]}>{hint}</Text> : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}

export function ZoneTag({ name }: { name?: string | null }) {
  if (!name) return null;
  return (
    <View style={s.zone}>
      <Text style={s.zoneText}>{name}</Text>
    </View>
  );
}

/** A phone number that dials when tapped. */
export function PhoneLink({ value }: { value?: string | null }) {
  if (!value) return null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={tr('اتصل {0}', value)}
      onPress={() => callPhone(value)}
      hitSlop={6}
      style={s.phone}
    >
      <Ionicons name="call-outline" size={14} color={colors.accent} />
      <Text style={s.phoneText}>{`\u2066${toLocalEgyptPhone(value)}\u2069`}</Text>
    </Pressable>
  );
}

/** Segmented choice, e.g. محلات | طيارين. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[s.seg, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={logged(o.label, () => onChange(o.value))}
            style={[s.segItem, on && s.segItemOn]}
          >
            <Text style={[s.segText, on && { color: colors.onSign }]} numberOfLines={1}>
              {o.label}
              {o.count != null ? ` (${o.count})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Filter chips that scroll sideways. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={logged(o.label, () => onChange(o.value))}
            style={[s.chip, on && s.chipOn]}
          >
            <Text style={[s.chipText, on && { color: colors.onSign }]}>
              {o.label}
              {o.count != null ? `  ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Btn({
  title,
  onPress,
  icon,
  variant = 'primary',
  small,
  busy,
  disabled,
  testID,
  grow,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'quiet' | 'danger';
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
  grow?: boolean;
}) {
  const fg = variant === 'primary' ? colors.onSign : variant === 'danger' ? colors.danger : colors.accent;
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={logged(title, onPress)}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        grow && { flexGrow: 1 },
        variant === 'quiet' && s.btnQuiet,
        variant === 'danger' && s.btnDanger,
        pressed && {
          backgroundImage: 'none',
          backgroundColor:
            variant === 'primary'
              ? colors.signDeep
              : variant === 'danger'
                ? colors.dangerBg
                : colors.signTint,
        },
        off && { opacity: 0.55 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
          <Text style={[s.btnText, small && { fontSize: fontSize.md }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A form that slides up from the bottom (record a payment, assign an order). */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Over the whole screen, so that the sheet reaches its bottom edge and the page does not show under it.
  // Android then no longer makes room for the keyboard by itself, so the padding does.
  return (
    <Modal visible={open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.sheetRoot} behavior="padding">
        <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={tr('اقفل')} />
        <SafeAreaView edges={['bottom']} style={s.sheet}>
          <View style={s.sheetHead}>
            <Text accessibilityRole="header" style={s.sheetTitle} numberOfLines={2}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('اقفل')} onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.sheetBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={s.muted}>{children}</Text>;
}

/** A labelled text box. */
export function Input({
  label,
  hint,
  value,
  onChange,
  keyboardType,
  max = 80,
  multiline,
  secure,
  placeholder,
  onSubmit,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: KeyboardTypeOptions;
  max?: number;
  multiline?: boolean;
  secure?: boolean;
  placeholder?: string;
  onSubmit?: () => void;
}) {
  const [shown, setShown] = useState(false);
  const input = (
      <TextInput
        accessibilityLabel={label}
        style={[s.input, multiline && s.inputTall, secure && s.inputSecret]}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        maxLength={max}
        multiline={multiline}
        secureTextEntry={secure && !shown}
        autoCapitalize={secure || keyboardType === 'email-address' ? 'none' : undefined}
        // Shown as plain text, a password must still not be corrected or learnt by the keyboard.
        autoCorrect={secure ? false : undefined}
        spellCheck={secure ? false : undefined}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        onSubmitEditing={onSubmit}
      />
  );
  return (
    <View style={{ gap: space[1] }}>
      <Label>{label}</Label>
      {secure ? (
        <View>
          {input}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? tr('اخفي المكتوب') : tr('اظهر المكتوب')}
            onPress={() => setShown(!shown)}
            style={s.eye}
          >
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />
          </Pressable>
        </View>
      ) : (
        input
      )}
      {hint ? <Muted>{hint}</Muted> : null}
    </View>
  );
}

/** A setting that is on or off, with what it does under its name. */
export function SwitchRow({ title, hint, value, onChange }: { title: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={s.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{title}</Text>
        {hint ? <Muted>{hint}</Muted> : null}
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: colors.sign, false: colors.lineStrong }} thumbColor="#fff" />
    </View>
  );
}

export const kit = StyleSheet.create({
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], alignItems: 'center' },
});

const s = StyleSheet.create({
  header: { ...glass.header },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[3],
    minHeight: 56,
  },
  headerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 32, color: colors.onSign },
  headerMeta: { fontFamily: font.medium, fontSize: fontSize.sm, lineHeight: 18, color: colors.onSignMuted },
  headerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: 38,
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.signKeyline,
  },
  headerActionText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.onSign },

  page: { padding: space[4], gap: space[4], paddingBottom: space[10] },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.well,
    padding: space[8],
  },

  panel: {
    ...glass.card,
    overflow: 'hidden',
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    minHeight: 48,
    ...glass.band.info,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  panelTitle: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.heading, flexShrink: 1 },
  panelHint: {
    fontFamily: font.regular,
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.muted,
    paddingHorizontal: space[4],
    paddingTop: space[3],
  },
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: space[2],
    borderRadius: radius.sm,
    backgroundColor: colors.sign,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontFamily: font.heavy,
    fontSize: fontSize.md,
    color: colors.onSign,
    fontVariant: ['tabular-nums'],
  },

  row: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: space[3],
  },
  rowPress: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  kind: {
    fontFamily: font.semibold,
    fontSize: fontSize.xs,
    color: colors.muted,
    backgroundColor: colors.well,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  rowTitle: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink, flexShrink: 1 },
  rowBadge: { marginStart: 'auto' },
  rowSub: { fontSize: fontSize.sm, lineHeight: 19, color: colors.muted },
  rowLine: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 21, color: colors.inkSoft },
  rowMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[3], marginTop: 2 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  figures: { flexDirection: 'row', backgroundColor: colors.well, borderRadius: radius.md, paddingVertical: space[2], marginTop: space[1] },
  figure: { flex: 1, alignItems: 'center', paddingHorizontal: space[1] },
  figureLine: { borderStartWidth: 1, borderColor: colors.line },
  figureValue: { fontFamily: font.bold, fontSize: fontSize.md, lineHeight: 22, color: colors.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  figureLabel: { fontFamily: font.regular, fontSize: fontSize.xs, lineHeight: 18, color: colors.muted, textAlign: 'center' },

  empty: { alignItems: 'center', gap: space[2], padding: space[6] },
  emptyTitle: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink, textAlign: 'center' },
  emptyBody: {
    fontFamily: font.regular,
    fontSize: fontSize.md,
    lineHeight: 22,
    color: colors.muted,
    textAlign: 'center',
  },

  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
  },
  noteText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: fontSize.md,
    lineHeight: 21,
    paddingVertical: space[3],
  },

  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { fontFamily: font.semibold, fontSize: fontSize.xs, lineHeight: 18 },

  numPlate: {
    backgroundColor: colors.sign,
    borderRadius: radius.sm,
    paddingHorizontal: space[3],
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.signKeyline,
  },
  numPlateText: {
    fontFamily: font.heavy,
    fontSize: fontSize.xl,
    color: colors.onSign,
    fontVariant: ['tabular-nums'],
    lineHeight: 28,
  },

  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    ...glass.card,
    overflow: 'hidden',
  },
  stat: {
    width: '50%',
    padding: space[4],
    gap: space[2],
    borderColor: colors.line,
    borderBottomWidth: 1,
    borderEndWidth: 1,
  },
  statOpen: { position: 'absolute', top: space[3], end: space[3] },
  statCompact: { width: '33.333%', alignItems: 'center', gap: 0, paddingVertical: space[3], paddingHorizontal: space[1] },
  statOpenCompact: { position: 'absolute', top: space[2], end: space[2] },
  compactValue: { fontFamily: font.heavy, fontSize: fontSize.xl, lineHeight: 28, color: colors.accent, fontVariant: ['tabular-nums'] },
  compactLabel: { fontFamily: font.regular, fontSize: fontSize.xs, lineHeight: 18, color: colors.muted },

  heading: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.heading, marginBottom: -space[2] },
  fold: { borderBottomWidth: 1, borderColor: colors.line, marginBottom: -1 },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 54, paddingHorizontal: space[4] },
  foldTitle: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  foldHint: { paddingTop: 0, paddingBottom: space[3] },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 32 },
  // Clear of the arrow in the corner.
  statValueBesideOpen: { paddingEnd: space[4] },
  statText: { flexShrink: 1, fontFamily: font.heavy, fontSize: fontSize.lg, lineHeight: 24, color: colors.ink, fontVariant: ['tabular-nums'] },
  statOf: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.muted },
  statLabel: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.inkSoft },

  zone: {
    backgroundColor: colors.sign,
    borderRadius: radius.xs,
    paddingHorizontal: space[2],
    paddingVertical: 1,
  },
  zoneText: { fontFamily: font.semibold, fontSize: fontSize.xs, color: colors.onSign, lineHeight: 18 },

  phone: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  phoneText: {
    fontFamily: font.semibold,
    fontSize: fontSize.md,
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },

  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 3,
    gap: 3,
  },
  segItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[2],
  },
  segItemOn: { backgroundColor: colors.sign },
  segText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.inkSoft },

  chips: { gap: space[2], paddingVertical: 2 },
  chip: {
    minHeight: 36,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  chipText: {
    fontFamily: font.medium,
    fontSize: fontSize.md,
    color: colors.inkSoft,
    fontVariant: ['tabular-nums'],
  },

  btn: {
    flexDirection: 'row',
    gap: space[2],
    minHeight: touch,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    ...glass.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSmall: { minHeight: 38, paddingHorizontal: space[3] },
  btnQuiet: { backgroundColor: colors.surface, backgroundImage: 'none', borderWidth: 1, borderColor: colors.lineStrong, boxShadow: shadow.card },
  btnDanger: { backgroundColor: colors.surface, backgroundImage: 'none', borderWidth: 1, borderColor: colors.danger, boxShadow: shadow.card },
  btnText: { fontFamily: font.bold, fontSize: fontSize.lg },

  sheetRoot: { flex: 1 },
  scrim: { flex: 1, backgroundColor: 'rgba(16,35,43,0.45)' },
  sheet: {
    ...glass.sheet,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '88%',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  sheetTitle: { fontFamily: font.bold, fontSize: fontSize.xl, color: colors.ink, flex: 1 },
  sheetBody: { padding: space[4], gap: space[4], paddingBottom: space[6] },

  label: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  muted: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 21, color: colors.muted },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, paddingHorizontal: space[3], backgroundColor: colors.surface, color: colors.ink, fontFamily: font.regular, fontSize: fontSize.lg, textAlign: currentLang() === 'en' ? 'left' : 'right' },
  inputTall: { minHeight: 88, paddingVertical: space[2], textAlignVertical: 'top' },
  inputSecret: { paddingHorizontal: 48 },
  eye: { position: 'absolute', top: 0, bottom: 0, end: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
});
