import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, fontSize, getSupabase, logged, radius, signOut, signOutKeeping, space, useAuth, useLoad, glass } from '@mashaweer/mobile';
import { SITE_URL, tr } from '@mashaweer/shared';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, I18nManager, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { biometricOn, canStayAfterLogout, keepSession } from '../lib/biometric';
import { useNetwork } from '../lib/network';
import { todayView } from '../lib/today';
import { useNow } from '../lib/useNow';

type Item = {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  /** A screen of the app, or nothing for the public website, which opens in the browser. */
  path?: string;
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
      { label: tr('صفحة الموقع'), icon: 'globe-outline' },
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
  const width = Math.min(320, Math.round(window.width * 0.84));
  const [slide] = useState(() => new Animated.Value(0));
  const [error, setError] = useState('');

  useEffect(() => {
    Animated.timing(slide, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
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
      Linking.openURL(SITE_URL).then(onClose, () => setError(tr('مقدرناش نفتح الصفحة.')));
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
                <View key={g.title}>
                  <Text style={s.group}>{g.title}</Text>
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
                        style={({ pressed }) => [s.item, (on || pressed) && { backgroundColor: colors.signTint }]}
                      >
                        <Ionicons name={item.icon} size={22} color={on ? colors.accent : colors.muted} />
                        <Text style={[s.label, on && { color: colors.heading, fontFamily: font.bold }]}>{item.label}</Text>
                        {n > 0 ? (
                          <View style={s.badge}>
                            <Text style={s.badgeText}>{n > 99 ? '99+' : n}</Text>
                          </View>
                        ) : null}
                        {!item.path ? <Ionicons name="open-outline" size={16} color={colors.muted} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
              {error ? <Text style={s.error}>{error}</Text> : null}
            </ScrollView>
            <SafeAreaView edges={['bottom']} style={s.foot}>
              <Text style={s.email} numberOfLines={1}>
                {`\u2066${session?.user.email ?? ''}\u2069`}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('خروج')} onPress={logged('خروج', leave)} style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.dangerBg }]}>
                <Ionicons name="log-out-outline" size={22} color={colors.danger} />
                <Text style={[s.label, { color: colors.danger }]}>{tr('خروج')}</Text>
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

const s = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 4, end: 3, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.dangerFill, borderWidth: 1.5, borderColor: colors.sign },
  // The row starts on the reading side, so the panel comes from the right in Arabic.
  fill: { flex: 1, flexDirection: 'row' },
  panel: { zIndex: 1, ...glass.sheet },
  scrim: { flex: 1, backgroundColor: 'rgba(16,35,43,0.45)' },
  brand: { ...glass.header },
  brandRow: { paddingHorizontal: space[4], paddingVertical: space[3] },
  word: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 32, color: colors.onSign },
  sub: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.onSignMuted },
  // A list that runs past the screen must not pass the rest of the swipe on.
  scroll: { flex: 1, overscrollBehavior: 'contain' } as ViewStyle,
  list: { padding: space[2], gap: space[2] },
  group: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.muted, paddingHorizontal: space[3], paddingVertical: space[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48, paddingHorizontal: space[3], borderRadius: radius.md },
  label: { flex: 1, fontFamily: font.medium, fontSize: fontSize.lg, color: colors.ink },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.dangerFill, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: font.heavy, fontSize: fontSize.xs, color: '#fff' },
  error: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.danger, paddingHorizontal: space[3] },
  foot: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: space[2], paddingTop: space[2] },
  email: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, paddingHorizontal: space[3] },
});
