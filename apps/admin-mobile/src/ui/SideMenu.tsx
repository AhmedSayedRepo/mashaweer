import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, fontSize, getSupabase, gradient, logged, radius, scheme, shadow, signOut, signOutKeeping, space, useAuth, useLoad, glass } from '@mashaweer/mobile';
import { ADMIN_WEB_URL, SITE_URL, tr } from '@mashaweer/shared';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, I18nManager, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { biometricOn, canStayAfterLogout, keepSession } from '../lib/biometric';
import { useNetwork } from '../lib/network';
import { todayView } from '../lib/today';
import { useNow } from '../lib/useNow';
import { MenuRider } from './MenuRider';

type Item = {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  /** A screen of the app, or nothing for a web page. */
  path?: string;
  /** A web page, which opens in the browser. */
  url?: string;
  /** Which list the accounts screen opens on. */
  kind?: 'shops' | 'couriers';
  count?: 'home' | 'support' | 'orders' | 'shops' | 'couriers' | 'payments' | 'transfers';
  /** Shown to the super admin only; the database refuses everyone else anyway. */
  superOnly?: boolean;
};

/** The dashboard's sections, in its order and groups (apps/admin/src/app/(dash)/nav.tsx). */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: tr('التشغيل'),
    items: [
      { label: tr('النهارده'), icon: 'today-outline', path: '/', count: 'home' },
      { label: tr('الخريطة'), icon: 'map-outline', path: '/map' },
      { label: tr('الأوردرات'), icon: 'receipt-outline', path: '/orders', count: 'orders' },
      { label: tr('الشكاوى والدعم'), icon: 'help-buoy-outline', path: '/support', count: 'support' },
      { label: tr('السجل'), icon: 'list-outline', path: '/logs' },
      { label: tr('الأمان'), icon: 'shield-checkmark-outline', path: '/security' },
      { label: tr('الأدمنز'), icon: 'people-outline', path: '/admins', superOnly: true },
      { label: tr('الإعدادات'), icon: 'settings-outline', path: '/settings' },
    ],
  },
  {
    title: tr('الشبكة'),
    items: [
      { label: tr('المحلات'), icon: 'storefront-outline', path: '/accounts', kind: 'shops', count: 'shops' },
      { label: tr('الطيارين'), icon: 'bicycle-outline', path: '/accounts', kind: 'couriers', count: 'couriers' },
      { label: tr('صفحة الموقع'), icon: 'globe-outline', url: SITE_URL },
      { label: tr('لوحة الويب'), icon: 'desktop-outline', url: ADMIN_WEB_URL },
    ],
  },
  {
    title: tr('الفلوس'),
    items: [
      { label: tr('المدفوعات'), icon: 'wallet-outline', path: '/payments', count: 'payments' },
      { label: tr('التحويلات'), icon: 'swap-horizontal-outline', path: '/transfers', count: 'transfers' },
      { label: tr('اشتراكات المحلات'), icon: 'pricetag-outline', path: '/shop-fees' },
      { label: tr('التقارير'), icon: 'bar-chart-outline', path: '/reports' },
    ],
  },
];

const stamp = () => String(Date.now());

/** The screens that live in the bottom bar. */
const TABS = ['/', '/orders', '/map', '/accounts', '/reports'];

const isRtl = () => (Platform.OS === 'web' ? globalThis.document?.documentElement.dir === 'rtl' : I18nManager.isRTL);

/** What waits in each section, counted as the dashboard counts it. */
function useCounts(): Partial<Record<NonNullable<Item['count']>, number>> {
  const { net } = useNetwork();
  const now = useNow();
  if (!net) return {};
  const v = todayView(net, now);
  const late = v.stale.length + v.lost.length;
  return {
    home: v.attention,
    support: net.openTickets,
    orders: late,
    shops: v.pendingShops.length + v.subsDue.length,
    couriers: v.pendingCouriers.length,
    payments: v.unpaid.length,
    transfers: net.feeTransfers,
  };
}

/** A database without the function yet answers with an error, which reads as no. */
async function loadIsSuper() {
  const { data } = await getSupabase().rpc('is_super_admin');
  return data === true;
}

/** The three lines on a section's header, and the side menu they open. */
export function MenuButton() {
  const [open, setOpen] = useState(false);
  const counts = useCounts();
  const { data: isSuper } = useLoad(loadIsSuper);
  // Messages have no tab of their own, so the button says when one waits.
  const dot = !!counts.support;
  return (
    <>
      <Pressable
        testID="open-menu"
        accessibilityRole="button"
        accessibilityLabel={tr('القايمة')}
        onPress={logged('القايمة', () => setOpen(true))}
        hitSlop={10}
        style={s.button}
      >
        <Ionicons name="menu" size={26} color={colors.onSign} />
        {dot ? <View style={s.dot} /> : null}
      </Pressable>
      {open ? <SideMenu counts={counts} isSuper={!!isSuper} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SideMenu({ counts, isSuper, onClose }: { counts: ReturnType<typeof useCounts>; isSuper: boolean; onClose: () => void }) {
  const router = useRouter();
  const current = usePathname();
  const { session } = useAuth();
  const window = useWindowDimensions();
  // Wide enough for four squares in a row, with a strip of the screen left to close it by.
  const width = Math.min(340, Math.round(window.width * 0.88));
  const [slide] = useState(() => new Animated.Value(0));
  const [error, setError] = useState('');

  useEffect(() => {
    // Quick: a slower panel reads as the app still loading.
    Animated.timing(slide, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [slide]);

  /** With the fingerprint switched on, the session is kept behind it; without the finger it is an ordinary sign-out. */
  async function leave() {
    const userId = session?.user.id;
    if (!userId || !canStayAfterLogout() || !(await biometricOn(userId))) return signOut();
    onClose();
    await signOutKeeping(keepSession);
  }

  function go(item: Item) {
    if (!item.path) {
      if (item.url) Linking.openURL(item.url).then(onClose, () => setError(tr('مقدرناش نفتح الصفحة.')));
      return;
    }
    onClose();
    if (item.path === current && !item.kind) return;
    // `at` is new on every press, so the accounts screen opens on what was pressed.
    const href = (item.kind ? { pathname: item.path, params: { kind: item.kind, at: stamp() } } : item.path) as Href;
    const toTab = TABS.includes(item.path);
    if (TABS.includes(current)) {
      if (toTab) router.navigate(href);
      else router.push(href);
    } else if (toTab) router.dismissTo(href);
    else router.replace(href);
  }

  const off = isRtl() ? width : -width;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <SafeAreaProvider>
        <View style={s.fill}>
          <Animated.View testID="side-menu" style={[s.panel, { width, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [off, 0] }) }] }]}>
            <SafeAreaView edges={['top']} style={s.brand}>
              <View style={s.brandRow}>
                <Text accessibilityRole="header" style={s.word}>{tr('مشاوير')}</Text>
                <Text style={s.sub}>{tr('لوحة الإدارة')}</Text>
              </View>
            </SafeAreaView>
            {/* The menu is a window of its own, so a swipe here never reaches the screen behind it or pulls it to refresh. */}
            <ScrollView testID="side-menu-list" style={s.scroll} contentContainerStyle={s.list} bounces={false} overScrollMode="never">
              {GROUPS.map((g) => (
                <View key={g.title} style={s.section}>
                  <Text style={s.group}>{g.title}</Text>
                  <View style={s.card}>
                    {g.items.filter((item) => isSuper || !item.superOnly).map((item) => {
                      const on = !item.kind && item.path === current;
                      const n = item.count ? (counts[item.count] ?? 0) : 0;
                      return (
                        <Pressable
                          key={item.label}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={item.label}
                          onPress={logged(item.label, () => go(item))}
                          style={({ pressed }) => [s.tile, pressed && s.pressed]}
                        >
                          <View style={[s.chip, on && s.chipOn]}>
                            <Ionicons name={item.icon} size={23} color={on ? colors.onSign : colors.accent} />
                            {n > 0 ? (
                              <View style={s.badge}>
                                <Text style={s.badgeText} maxFontSizeMultiplier={1.2}>{n > 99 ? '99+' : n}</Text>
                              </View>
                            ) : null}
                            {!item.path ? <Ionicons name="open-outline" size={11} color={colors.muted} style={s.out} /> : null}
                          </View>
                          <Text style={[s.label, on && s.labelOn]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2}>
                            {item.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
              {error ? <Text style={s.error}>{error}</Text> : null}
            </ScrollView>
            <SafeAreaView edges={['bottom']} style={s.foot}>
              <MenuRider track={width} rtl={isRtl()} />
              <Text style={s.email} numberOfLines={1}>
                {`\u2066${session?.user.email ?? ''}\u2069`}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('خروج')} onPress={logged('خروج', leave)} style={({ pressed }) => [s.leave, pressed && s.pressed]}>
                <Ionicons name="log-out-outline" size={21} color={colors.ink} />
                <Text style={s.leaveText}>{tr('خروج')}</Text>
              </Pressable>
            </SafeAreaView>
          </Animated.View>
          <Animated.View style={[s.scrim, { opacity: slide }]}>
            <Pressable testID="close-menu" style={{ flex: 1 }} onPress={onClose} accessibilityLabel={tr('اقفل القايمة')} />
          </Animated.View>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

const night = scheme === 'dark';
const lift = night ? '0px 4px 10px rgba(0, 10, 16, 0.35)' : '0px 4px 10px rgba(11, 42, 58, 0.16)';

const s = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 4, end: 3, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.dangerFill, borderWidth: 1.5, borderColor: colors.sign },
  // The row starts on the reading side, so the panel comes from the right in Arabic.
  fill: { flex: 1, flexDirection: 'row' },
  panel: { zIndex: 1, ...glass.page, overflow: 'hidden', borderTopEndRadius: 28, borderBottomEndRadius: 28, boxShadow: '0px 0px 28px rgba(0, 8, 14, 0.35)' },
  scrim: { flex: 1, backgroundColor: 'rgba(16,35,43,0.45)' },
  // It reaches the top edge, so the phone's white clock and battery stay readable on it.
  brand: { ...glass.header, borderBottomStartRadius: 22, borderBottomEndRadius: 22, boxShadow: shadow.button },
  brandRow: { paddingHorizontal: space[5], paddingVertical: space[3] },
  word: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 32, color: colors.onSign },
  sub: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.onSignMuted },
  // A list that runs past the screen must not pass the rest of the swipe on.
  scroll: { flex: 1, overscrollBehavior: 'contain' } as ViewStyle,
  list: { paddingHorizontal: space[2], paddingTop: space[2], paddingBottom: space[3], gap: space[2] },
  section: { gap: space[1] },
  group: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.muted, paddingHorizontal: space[3] },
  card: { ...glass.card, borderRadius: 22, flexDirection: 'row', flexWrap: 'wrap', padding: space[1] },
  tile: { width: '25%', minHeight: 84, alignItems: 'center', paddingTop: space[2], paddingBottom: space[1], gap: 5, borderRadius: radius.md },
  pressed: { backgroundColor: colors.signTint },
  chip: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: night ? 'rgba(255, 255, 255, 0.22)' : '#FFFFFF',
    boxShadow: lift,
    ...gradient(
      night
        ? 'linear-gradient(to bottom, rgba(255, 255, 255, 0.19) 0%, rgba(255, 255, 255, 0.07) 100%)'
        : 'linear-gradient(to bottom, rgba(255, 255, 255, 0.95) 0%, rgba(217, 236, 243, 0.9) 100%)',
    ),
  },
  // The screen that is open now.
  chipOn: { ...glass.button, borderColor: 'rgba(255, 255, 255, 0.35)' },
  label: { fontFamily: font.medium, fontSize: fontSize.xs, lineHeight: 16, textAlign: 'center', color: colors.ink },
  labelOn: { fontFamily: font.bold, color: colors.heading },
  badge: {
    position: 'absolute',
    top: -7,
    end: -8,
    minWidth: 21,
    height: 21,
    paddingHorizontal: 4,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: night ? colors.ground : '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: lift,
    ...gradient(night ? 'linear-gradient(to bottom, #C4EDF8 0%, #7FCBE0 100%)' : 'linear-gradient(to bottom, #3AA6C4 0%, #0D6183 100%)'),
    backgroundColor: night ? '#7FCBE0' : '#0D6183',
  },
  badgeText: { fontFamily: font.heavy, fontSize: 11, lineHeight: 14, color: night ? '#06222E' : '#FFFFFF' },
  // A web page opens in the browser, outside the app.
  out: { position: 'absolute', top: -5, end: -12 },
  error: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.danger, paddingHorizontal: space[3] },
  foot: { paddingHorizontal: space[2], paddingBottom: space[2], gap: space[2] },
  email: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, textAlign: 'center', paddingHorizontal: space[3] },
  leave: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: glass.rim,
    backgroundColor: colors.surface,
    boxShadow: shadow.card,
  },
  leaveText: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
});
