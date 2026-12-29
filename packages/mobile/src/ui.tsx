import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Children, createContext, useContext, useEffect, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderSwitches } from './HeaderSwitches';
import { logEvent, logged } from './log';
import { Rolling } from './Rolling';
import { colors, font, fontSize, glass, radius, space, touch, shadow } from './theme';
import { useHoldUpdate } from './updates';
import { tr } from '@mashaweer/shared';

/**
 * A word or two in a box of their own size: a button, a pill, a sign. Some Android phones draw text
 * a little wider than they measured it; the last letters then fall to a second line that nobody
 * sees ("تمام" became "تما"). The space at the end leaves them room.
 */
export function Label({ children, ...props }: Omit<TextProps, 'children'> & { children: string }) {
  return (
    <Text textBreakStrategy="simple" {...props}>
      {`${children} `}
    </Text>
  );
}

/* ---------- Icons ---------- */

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color = colors.accent }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

/** Arrow that points "back" in the reading direction. */
// A browser leaves I18nManager as it is: there the page says which way it reads.
const RTL = Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL;
const BACK_ICON: IconName = RTL ? 'arrow-right' : 'arrow-left';
/** Chevron that points "forward" (into a row) in the reading direction. */
const FORWARD_ICON: IconName = RTL ? 'chevron-left' : 'chevron-right';

/* ---------- On a computer ---------- */

/** The browser on a computer's screen: room for a side bar and two columns. Phones keep one column. */
export function useWide() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 900;
}

/** How wide a screen's content grows on a computer, unless the screen says otherwise. */
const READING = 680;

/** Keeps a row in the middle of a wide window. */
const middle = (maxWidth: number): ViewStyle => ({ width: '100%', maxWidth, alignSelf: 'center' });

/**
 * Set under a computer's side menu: there the screens hang from a plain page title, and fill the width.
 * `menuPage`: the menu leads to this page, so it needs no back arrow.
 */
export const ShellContext = createContext<{ menuPage: boolean } | null>(null);
export const useShell = () => !!useContext(ShellContext);

const InGrid = createContext(false);
/** For a card of its own: in a row of the grid it is as tall as the tallest. */
export const useCardGrow = () => (useContext(InGrid) ? styles.grow : null);

/** On a computer, cards side by side in as many equal columns as fit, each at least `min` wide. Phones get them as they are. */
export function Grid({ children, min = 340, fill }: { children: ReactNode; min?: number; /** Few cards share the whole row. */ fill?: boolean }) {
  const wide = useWide();
  const [width, setWidth] = useState(0);
  if (!wide) return <>{children}</>;
  const gap = space[4];
  const items = Children.toArray(children);
  const fit = Math.max(1, Math.floor((width + gap) / (min + gap)));
  const columns = fill ? Math.max(1, Math.min(fit, items.length)) : fit;
  const each = width ? (width - gap * (columns - 1)) / columns : '100%';
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      <InGrid.Provider value>
        {items.map((child, i) => (
          <View key={(child as { key?: string }).key ?? i} style={{ width: each }}>
            {child}
          </View>
        ))}
      </InGrid.Provider>
    </View>
  );
}

/** Two columns side by side on a computer. */
export function Columns({ first, second, firstWidth }: { first: ReactNode; second: ReactNode; firstWidth?: number }) {
  return (
    <View style={styles.columns}>
      <View style={[styles.column, firstWidth ? { width: firstWidth } : { flex: 1 }]}>{first}</View>
      <View style={[styles.column, { flex: 1 }]}>{second}</View>
    </View>
  );
}

/* ---------- Sign bar: the petrol strip every screen hangs from ---------- */

export type SignProps = {
  title: string;
  sub?: string;
  /** A line under the title; turns the bar into the taller welcome version used on sign-in. */
  tagline?: string;
  /** Shows a back arrow at the start of the bar. */
  onBack?: () => void;
  action?: { label: string; icon?: IconName; onPress: () => void };
};

export function SignHeader({ title, sub, tagline, onBack, action, width = READING }: SignProps & { width?: number }) {
  const wide = useWide();
  return (
    <SafeAreaView edges={['top']} style={styles.signBar}>
      <View style={[styles.signRow, tagline && styles.signRowTall, wide && middle(width)]}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('رجوع')}
            onPress={logged('رجوع', onBack)}
            hitSlop={8}
            style={({ pressed }) => [styles.signIconBtn, pressed && styles.signPressed]}
          >
            <Icon name={BACK_ICON} color={colors.onSign} size={24} />
          </Pressable>
        ) : null}
        {/* Beside the switches the line under the title goes under it, so both keep their room. */}
        <View style={[styles.signTitleBox, !onBack && styles.signTitleStack]} accessibilityRole="header">
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} textBreakStrategy="simple" style={[styles.signTitle, tagline && styles.signTitleXl]}>
            {title}
          </Text>
          {sub ? (
            <Text numberOfLines={1} style={styles.signSub}>
              {sub}
            </Text>
          ) : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={logged(action.label, action.onPress)}
            hitSlop={8}
            style={({ pressed }) => [styles.signAction, pressed && styles.signPressed]}
          >
            {action.icon ? <Icon name={action.icon} color={colors.onSign} size={20} /> : null}
            <Label style={styles.signActionText}>{action.label}</Label>
          </Pressable>
        ) : null}
        {onBack ? null : <HeaderSwitches />}
      </View>
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </SafeAreaView>
  );
}

/** What `scrollRef` hands back: the screen's scroll view. */
export type ScreenScroll = ComponentRef<typeof ScrollView>;

export function Screen({
  children,
  sign,
  header,
  tabbed,
  refreshing,
  onRefresh,
  scrollRef,
  width = READING,
}: {
  /** The widest its content grows on a computer. */
  width?: number;
  /** For a figure that brings its list into view. */
  scrollRef?: Ref<ScreenScroll>;
  children: ReactNode;
  sign?: SignProps;
  /** Something of the screen's own in place of the sign bar, such as the big sign on the way in. */
  header?: ReactNode;
  /** Inside the bottom tab bar, which already keeps clear of the home indicator. */
  tabbed?: boolean;
  /** Pull down to reload. */
  refreshing?: boolean;
  onRefresh?: () => unknown;
}) {
  const [pulled, setPulled] = useState(false);
  const wide = useWide();
  const shell = useShell();
  async function pull() {
    setPulled(true);
    // Long enough to see that the pull did something.
    await Promise.all([onRefresh?.(), new Promise((r) => setTimeout(r, 700))]);
    setPulled(false);
  }
  const edges: ('top' | 'bottom' | 'left' | 'right')[] = sign || header ? (tabbed ? ['left', 'right'] : ['bottom', 'left', 'right']) : tabbed ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right'];
  return (
    <View style={styles.page}>
      {header ?? (sign && !shell ? <SignHeader {...sign} width={width} /> : null)}
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[styles.content, wide && !shell && middle(width), shell && styles.contentShell]}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? <RefreshControl refreshing={refreshing || pulled} onRefresh={pull} tintColor={colors.accent} colors={[colors.accent]} /> : undefined
            }
          >
            {shell && sign ? <PageHead {...sign} /> : null}
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** A page's title under the side menu, in place of the phone's petrol bar. */
function PageHead({ title, sub, onBack, action }: SignProps) {
  const menuPage = !!useContext(ShellContext)?.menuPage;
  return (
    <View style={styles.pageHead}>
      {onBack && !menuPage ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr('رجوع')} onPress={logged('رجوع', onBack)} style={({ pressed }) => [styles.pageBack, pressed && { backgroundColor: colors.signTint }]}>
          <Icon name={BACK_ICON} color={colors.heading} size={22} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }} accessibilityRole="header">
        <Text style={styles.pageTitle}>{title}</Text>
        {sub ? <Text style={styles.pageSub}>{sub}</Text> : null}
      </View>
      {action ? <Button variant="secondary" icon={action.icon} title={action.label} onPress={action.onPress} /> : null}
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

/** Records the error messages people actually see. */
function useShownError(text: ReactNode) {
  const shown = typeof text === 'string' ? text : '';
  useEffect(() => {
    if (shown) logEvent('info', 'shown_error', shown);
  }, [shown]);
}

export function ErrorText({ children }: { children: ReactNode }) {
  useShownError(children);
  if (!children) return null;
  return (
    <View style={[styles.note, { backgroundColor: colors.dangerBg }, glass.band.danger]}>
      <Icon name="alert-circle" color={colors.danger} size={20} />
      <Text accessibilityRole="alert" style={[styles.noteText, styles.errorText]} testID="error-text">
        {children}
      </Text>
    </View>
  );
}

/* ---------- Containers ---------- */

type Tone = 'info' | 'success' | 'warning' | 'danger';
const TONE: Record<Tone, { fg: string; bg: string }> = {
  info: { fg: colors.accent, bg: colors.signTint },
  success: { fg: colors.success, bg: colors.successBg },
  warning: { fg: colors.warning, bg: colors.warningBg },
  danger: { fg: colors.danger, bg: colors.dangerBg },
};
const NOTE_ICON: Record<Tone, IconName> = { info: 'information', success: 'check-circle', warning: 'alert', danger: 'alert-circle' };

/**
 * The one card of the apps: a tinted heading band (what the card is about, and at its far end the one
 * figure or state that matters), then the facts, then the action.
 */
export function Panel({
  title,
  aside,
  tone = 'info',
  children,
  style,
}: {
  title?: string;
  aside?: ReactNode;
  /** Colours the band when the card itself is a state, e.g. money still out. */
  tone?: Tone;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const grow = useCardGrow();
  return (
    <View style={[styles.panel, grow, style]}>
      {title ? (
        <View style={[styles.panelHead, glass.band[tone]]}>
          <Text accessibilityRole="header" style={[styles.panelTitle, tone !== 'info' && { color: TONE[tone].fg }]}>
            {title}
          </Text>
          {aside}
        </View>
      ) : null}
      <View style={styles.panelBody}>{children}</View>
    </View>
  );
}

/** A state block: its icon, a short headline and one or two lines of what to do. */
export function StatusNote({ tone, title, children, testID }: { tone: Tone; title: string; children?: ReactNode; testID?: string }) {
  const t = TONE[tone];
  useShownError(tone === 'danger' ? title : null);
  return (
    <View testID={testID} style={[styles.note, { backgroundColor: t.bg }, glass.band[tone]]}>
      <Icon name={NOTE_ICON[tone]} color={t.fg} size={22} />
      <View style={[styles.noteText, { gap: space[1] }]}>
        <Text style={[styles.noteTitle, { color: t.fg }]}>{title}</Text>
        {children ? <Text style={styles.noteBody}>{children}</Text> : null}
      </View>
    </View>
  );
}

/** A labelled value: the labels keep one column, so long addresses wrap under each other. */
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

/** An amount set like a house-number plate. */
export function Money({ children, testID }: { children: string; testID?: string }) {
  return (
    <View style={styles.money}>
      <Label testID={testID} style={styles.moneyText}>
        {children}
      </Label>
    </View>
  );
}

/** A few numbers side by side, each with its name under it. */
export function Figures({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={styles.figures}>
      {items.map((it, i) => (
        <View key={it.label} style={[styles.figure, i > 0 && styles.figureLine]}>
          <Text style={styles.figureValue}>{it.value}</Text>
          <Text style={styles.figureLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export type Stop = { label: string; place: string; detail?: string | null };

/** The trip on the card: where the order is picked up, then where it goes. */
export function Route({ from, to }: { from: Stop; to: Stop }) {
  return (
    <View>
      {[from, to].map((stop, i) => (
        <View key={i} style={styles.stop}>
          <View style={styles.rail}>
            <View style={i === 0 ? styles.stopFrom : styles.stopTo} />
            {i === 0 ? <View style={styles.stopLine} /> : null}
          </View>
          <View style={[styles.stopText, i === 0 && { paddingBottom: space[3] }]}>
            <Text style={styles.stopLabel}>{stop.label}</Text>
            <Text style={styles.stopPlace}>{stop.place}</Text>
            {stop.detail ? <Text style={styles.stopLabel}>{stop.detail}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/* ---------- Sign pieces ---------- */

/** A zone name as a small white street plaque with a petrol frame. */
export function ZoneSign({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <View style={[styles.zoneSign, size === 'lg' && styles.zoneSignLg]}>
      <Label style={[styles.zoneSignText, size === 'lg' && { fontSize: fontSize.xl }]}>{name}</Label>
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
  const [shown, setShown] = useState(false);
  const secret = !!props.secureTextEntry;
  const input = (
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
        secureTextEntry={secret && !shown}
        // Shown as plain text, a password must still not be corrected or learnt by the keyboard.
        {...(secret ? { autoCapitalize: 'none' as const, autoCorrect: false, spellCheck: false } : null)}
        style={[styles.input, ltr && styles.inputLtr, focused && styles.inputFocused, secret && styles.inputSecret, style]}
      />
  );
  return (
    <View style={{ gap: space[2] }}>
      <Text style={styles.label}>{label}</Text>
      {secret ? (
        <View>
          {input}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? tr('اخفي المكتوب') : tr('اظهر المكتوب')}
            onPress={() => setShown(!shown)}
            style={styles.eye}
          >
            <Icon name={shown ? 'eye-off-outline' : 'eye-outline'} color={colors.muted} />
          </Pressable>
        </View>
      ) : (
        input
      )}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'waiting';

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** primary: the one main action on a screen. secondary: soft petrol tint. quiet: text only. danger: quiet red text. waiting: not yet pressable, its title says what is missing. */
  variant?: ButtonVariant;
  icon?: IconName;
  testID?: string;
}) {
  const inactive = disabled || loading;
  const primary = variant === 'primary';
  const fg = primary ? colors.onSign : variant === 'danger' ? colors.danger : variant === 'waiting' ? colors.inkSoft : colors.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={logged(title, onPress)}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        (variant === 'quiet' || variant === 'danger') && styles.buttonQuiet,
        pressed && (primary ? { backgroundColor: colors.signDeep, backgroundImage: 'none' } : { backgroundColor: variant === 'danger' ? colors.dangerBg : colors.signTint }),
        inactive && { opacity: 0.55 },
        // Its words are the instruction, so they are not faded.
        variant === 'waiting' && styles.buttonWaiting,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        // A phone's text needs the whole width or it gets cut; a browser centres it better without.
        <View style={[styles.buttonInner, !icon && Platform.OS !== 'web' && styles.buttonInnerWide]}>
          {icon ? <Icon name={icon} color={fg} size={20} /> : null}
          <Label numberOfLines={1} style={[styles.buttonText, !icon && (Platform.OS === 'web' ? styles.buttonTextPage : styles.buttonTextWide), { color: fg }]}>
            {title}
          </Label>
        </View>
      )}
    </Pressable>
  );
}

/* ---------- Actions, menus, numbers ---------- */

/** A row of compact actions (icon over a short label), e.g. call / track / share on an order. */
export function Actions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

export function Action({
  icon,
  label,
  onPress,
  tone = 'sign',
  loading,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'sign' | 'success' | 'danger';
  loading?: boolean;
  testID?: string;
}) {
  const fg = tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.accent;
  const bg = tone === 'success' ? colors.successBg : tone === 'danger' ? colors.dangerBg : colors.signTint;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading }}
      disabled={loading}
      onPress={logged(label, onPress)}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: bg }]}>
        {loading ? <ActivityIndicator color={fg} /> : <Icon name={icon} color={fg} size={22} />}
      </View>
      <Label numberOfLines={1} style={[styles.actionLabel, tone === 'danger' && { color: colors.danger }]}>
        {label}
      </Label>
    </Pressable>
  );
}

/** A tappable row in a menu or list: icon, title, optional detail, and a chevron. */
export function MenuRow({
  icon,
  title,
  detail,
  onPress,
  tone = 'sign',
  testID,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress: () => void;
  tone?: 'sign' | 'danger';
  testID?: string;
}) {
  const fg = tone === 'danger' ? colors.danger : colors.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={logged(title, onPress)}
      style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.well }]}
    >
      <View style={[styles.menuIcon, { backgroundColor: tone === 'danger' ? colors.dangerBg : colors.signTint }]}>
        <Icon name={icon} color={fg} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.menuTitle, tone === 'danger' && { color: colors.danger }]}>{title}</Text>
        {detail ? <Text style={styles.menuDetail}>{detail}</Text> : null}
      </View>
      {tone === 'danger' ? null : <Icon name={FORWARD_ICON} color={colors.lineStrong} size={22} />}
    </Pressable>
  );
}

/** A white card holding MenuRows with hairlines between them. */
export function Menu({ children }: { children: ReactNode }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={styles.menu}>
      {items.map((child, i) => (
        <View key={i} style={i > 0 && styles.menuDivider}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A small heading above a group of cards. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {children}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={logged(action.label, action.onPress)} hitSlop={8}>
          <Label style={styles.sectionAction}>{action.label}</Label>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One number on the dashboard. With `onPress` it opens what the number counts, and shows a chevron. */
export function Stat({ label, value, tone = 'ink', onPress, testID, rolls }: { label: string; value: string | number; tone?: 'ink' | 'sign' | 'success' | 'warning'; onPress?: () => void; testID?: string; rolls?: boolean }) {
  const fg = tone === 'sign' ? colors.accent : tone === 'success' ? colors.success : tone === 'warning' ? colors.warning : colors.ink;
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress ? logged(label, onPress) : undefined}
      style={({ pressed }) => [styles.stat, pressed && { backgroundColor: colors.signTint }]}
    >
      {onPress ? (
        <View style={styles.statOpen}>
          <Icon name={FORWARD_ICON} color={colors.lineStrong} size={18} />
        </View>
      ) : null}
      {/* With `rolls`, a number that changes while it is watched rolls into place. */}
      <Rolling value={rolls ? value : ''}>
        <Text style={[styles.statValue, { color: fg }]}>{value}</Text>
      </Rolling>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <View style={styles.stats}>{children}</View>;
}

/** A small rounded status label. */
export function Pill({ label, tone = 'info', testID }: { label: string; tone?: Tone | 'neutral'; testID?: string }) {
  const t = tone === 'neutral' ? { fg: colors.muted, bg: colors.well } : TONE[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      <Label testID={testID} style={[styles.pillText, { color: t.fg }]}>
        {label}
      </Label>
    </View>
  );
}

export function Loading() {
  // Not known yet what is behind it: perhaps a delivery.
  useHoldUpdate();
  return (
    <View style={styles.loading}>
      {/* Shown before Readex Pro has loaded, so it uses the system font: measuring the word with
          one font and drawing it with another cut it to "مشا" on Android. */}
      <Text style={styles.loadingTitle} textBreakStrategy="simple" numberOfLines={1}>{tr('مشاوير')}</Text>
      <ActivityIndicator size="large" color={colors.onSign} accessibilityLabel={tr('بنحمّل')} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, ...glass.page },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },
  contentShell: { width: '100%', maxWidth: 1600, alignSelf: 'center', paddingHorizontal: space[8], paddingVertical: space[6] },
  pageHead: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56 },
  pageBack: { width: 44, height: 44, ...glass.card, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { fontFamily: font.heavy, fontSize: fontSize['2xl'] + 4, lineHeight: 40, color: colors.ink },
  pageSub: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: space[4] },
  grow: { flexGrow: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[5] },
  column: { gap: space[4] },

  signBar: { ...glass.header },
  signRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    gap: space[2],
  },
  signRowTall: { paddingTop: space[6], paddingHorizontal: space[5] },
  signTitleBox: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: space[2], paddingHorizontal: space[1] },
  signTitleStack: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
  signTitle: { fontFamily: font.heavy, fontSize: fontSize.xl + 1, color: colors.onSign, lineHeight: 30 },
  signTitleXl: { fontSize: 32, lineHeight: 44 },
  loadingTitle: { fontSize: 34, lineHeight: 48, fontWeight: '800', color: colors.onSign, paddingHorizontal: space[4], textAlign: 'center' },
  signSub: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.onSignMuted, flexShrink: 1 },
  signIconBtn: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  signPressed: { backgroundColor: colors.signDeep },
  tagline: {
    fontFamily: font.regular,
    fontSize: fontSize.lg,
    lineHeight: 26,
    color: colors.onSign,
    paddingHorizontal: space[6],
    paddingBottom: space[6],
  },
  signAction: {
    minHeight: 40,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  signActionText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.onSign },

  title: { fontFamily: font.heavy, fontSize: fontSize['3xl'] - 2, lineHeight: 38, color: colors.ink },
  body: { fontFamily: font.regular, fontSize: fontSize.lg, color: colors.inkSoft, lineHeight: 26 },

  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], borderRadius: radius.lg, padding: space[4] },
  noteText: { flex: 1 },
  errorText: { fontFamily: font.medium, color: colors.danger, fontSize: fontSize.md, lineHeight: 22 },

  panel: { ...glass.card, overflow: 'hidden' },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    minHeight: 48,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  panelTitle: { flex: 1, fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 26, color: colors.heading },
  panelBody: { padding: space[4], gap: space[4] },

  noteTitle: { fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 24 },
  noteBody: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 22, color: colors.inkSoft },

  infoRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[3] },
  infoLabel: { width: 104, fontFamily: font.regular, fontSize: fontSize.md, color: colors.muted },
  infoValue: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 25, color: colors.ink, fontVariant: ['tabular-nums'] },

  money: {
    alignSelf: 'center',
    backgroundColor: colors.sign,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.signKeyline,
    paddingHorizontal: space[3],
    paddingVertical: 2,
  },
  moneyText: { fontFamily: font.heavy, fontSize: fontSize.lg, lineHeight: 26, color: colors.onSign, fontVariant: ['tabular-nums'] },

  figures: { flexDirection: 'row', backgroundColor: colors.well, borderRadius: radius.md, paddingVertical: space[2] },
  figure: { flex: 1, alignItems: 'center', paddingHorizontal: space[1] },
  figureLine: { borderStartWidth: 1, borderColor: colors.line },
  figureValue: { fontFamily: font.heavy, fontSize: fontSize.lg, lineHeight: 26, color: colors.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  figureLabel: { fontFamily: font.regular, fontSize: fontSize.xs, lineHeight: 18, color: colors.muted, textAlign: 'center' },

  stop: { flexDirection: 'row', gap: space[3] },
  rail: { width: 14, alignItems: 'center', paddingTop: 4 },
  stopFrom: { width: 12, height: 12, borderRadius: 3, backgroundColor: colors.accent },
  stopTo: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: colors.accent },
  stopLine: { width: 2, flex: 1, marginTop: 4, backgroundColor: colors.lineStrong },
  stopText: { flex: 1 },
  stopLabel: { fontFamily: font.regular, fontSize: fontSize.sm, lineHeight: 19, color: colors.muted },
  stopPlace: { fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 25, color: colors.ink },

  zoneSign: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radius.xs,
    paddingHorizontal: space[3],
    paddingVertical: 2,
  },
  zoneSignLg: { paddingHorizontal: space[4], paddingVertical: space[1] },
  zoneSignText: { fontFamily: font.heavy, fontSize: fontSize.md, color: colors.accent, lineHeight: 24 },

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
  inputFocused: { borderColor: colors.accent, borderWidth: 2 },
  // Room on both sides, so the text never runs under the eye however the phone lays it out.
  inputSecret: { paddingHorizontal: 48 },
  eye: { position: 'absolute', top: 0, bottom: 0, end: 0, width: 48, alignItems: 'center', justifyContent: 'center' },

  button: {
    minHeight: touch + 2,
    ...glass.button,
    borderRadius: radius.md,
    paddingHorizontal: space[5],
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  buttonInnerWide: { alignSelf: 'stretch' },
  buttonSecondary: { backgroundColor: colors.signTint, backgroundImage: 'none', borderWidth: 1, borderColor: glass.rim, boxShadow: shadow.card },
  buttonQuiet: { backgroundColor: 'transparent', backgroundImage: 'none', minHeight: touch, boxShadow: 'none' },
  buttonWaiting: { backgroundColor: colors.well, backgroundImage: 'none', borderWidth: 1, borderColor: colors.lineStrong, boxShadow: 'none', opacity: 1 },
  buttonText: { fontFamily: font.bold, fontSize: fontSize.lg, flexShrink: 1 },
  buttonTextWide: { flex: 1, textAlign: 'center' },
  buttonTextPage: { paddingHorizontal: space[1] },

  actions: { flexDirection: 'row', gap: space[2] },
  action: { flex: 1, alignItems: 'center', gap: space[1], paddingVertical: space[1] },
  actionIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', boxShadow: shadow.card },
  actionLabel: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.inkSoft },

  menu: { ...glass.card, overflow: 'hidden' },
  menuDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 60, paddingHorizontal: space[4], paddingVertical: space[2] },
  menuIcon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  menuDetail: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[2] },
  sectionTitle: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  sectionAction: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },

  stats: { flexDirection: 'row', gap: space[2] },
  stat: {
    flex: 1,
    ...glass.card,
    paddingVertical: space[3],
    paddingHorizontal: space[3],
    gap: 2,
  },
  statOpen: { position: 'absolute', top: space[2], end: space[1] },
  statValue: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 32, fontVariant: ['tabular-nums'] },
  statLabel: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },

  pill: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: 3 },
  pillText: { fontFamily: font.semibold, fontSize: fontSize.sm },

  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[6], ...glass.header },
});
