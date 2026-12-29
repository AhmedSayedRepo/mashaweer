// The shop app on a computer: a side menu, like the sign over the shop, that stays on every page and
// folds into a narrow strip with a thin header over the page. Phones, and the installed apps, get their screens as they are.
import { HeaderSwitches, Icon, ShellContext, colors, font, fontSize, glass, logged, radius, shadow, signOut, space, useAuth, useWide, formatDate, type IconName } from '@mashaweer/mobile';
import { subscriptionState, tr, currentLang } from '@mashaweer/shared';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTransfersOn } from '../lib/transfers';
import { useMyShop } from '../useMyShop';
import './phone.css';
import './rail.css';

/** The pages that live in the app's tabs; the others open over them. */
const TABS = ['/', '/orders', '/customers', '/account'];
/** What the menu leads to. */
const MENU = [...TABS, '/cash', '/transfers', '/subscription', '/team', '/payments', '/relay', '/support'];

const KEY = 'mashaweer-rail';
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = () => (globalThis as { localStorage?: Store }).localStorage;

function saved(): boolean | null {
  try {
    const v = store()?.getItem(KEY);
    return v === 'closed' ? true : v === 'open' ? false : null;
  } catch {
    return null;
  }
}

function keep(closed: boolean) {
  try {
    store()?.setItem(KEY, closed ? 'closed' : 'open');
  } catch {
    // Not kept: the menu opens as usual next time.
  }
}

export const WebShell = Platform.OS === 'web' ? Shell : ({ children }: { children: ReactNode }) => <>{children}</>;

function Shell({ children }: { children: ReactNode }) {
  const wide = useWide();
  const { session } = useAuth();
  const { shop, subscription, owner, refresh } = useMyShop();
  const path = usePathname();
  // A shop that has just registered gets its menu with the first page it moves to.
  useEffect(() => {
    refresh();
  }, [path, refresh]);
  const shown = wide && !!session && !!shop;
  const menuPage = MENU.includes(path);
  const shell = useMemo(() => (shown ? { menuPage } : null), [shown, menuPage]);
  const { width } = useWindowDimensions();
  const [picked, setPicked] = useState(saved);
  // Until the shop says otherwise, a small screen starts with the strip.
  const closed = picked ?? width < 1100;
  function fold() {
    keep(!closed);
    setPicked(!closed);
  }
  return (
    <ShellContext.Provider value={shell}>
      <View style={styles.page}>
        {shown ? <Rail shop={shop} subscription={subscription} owner={owner} closed={closed} onFold={fold} /> : null}
        <View style={styles.main}>
          {shown && closed ? <TopBar /> : null}
          <View style={styles.content}>{children}</View>
        </View>
      </View>
    </ShellContext.Provider>
  );
}

/** With the menu folded, the name stays on top of the page, with the look and language switches. */
function TopBar() {
  return (
    <View testID="top-bar" style={[styles.top, currentLang() === 'ar' ? { marginLeft: space[3] } : { marginRight: space[3] }]}>
      <Text style={styles.topWord}>{tr('مشاوير')}</Text>
      <Text style={styles.topSub}>{tr('للمحلات')}</Text>
      <View style={{ flex: 1 }} />
      <HeaderSwitches />
    </View>
  );
}

type Item = { path: string; label: string; icon: IconName };
type RailProps = Pick<ReturnType<typeof useMyShop>, 'subscription' | 'owner'> & { shop: NonNullable<ReturnType<typeof useMyShop>['shop']>; closed: boolean; onFold: () => void };

function Rail({ shop, subscription, owner, closed, onFold }: RailProps) {
  const router = useRouter();
  const path = usePathname();
  const transfers = useTransfersOn();
  const sub = subscriptionState(subscription?.ends_on ?? null);
  const canRequest = shop.status === 'active' && sub.kind !== 'expired' && sub.kind !== 'none';

  function go(to: string) {
    if (to === path) return;
    const toTab = TABS.includes(to);
    const href = to as Href;
    if (TABS.includes(path)) {
      if (toTab) router.navigate(href);
      else router.push(href);
    } else if (toTab) router.dismissTo(href);
    else router.replace(href);
  }

  const groups: { title: string; items: Item[] }[] = [
    {
      title: tr('الشغل'),
      items: [
        { path: '/', label: tr('الرئيسية'), icon: 'home-variant-outline' },
        { path: '/orders', label: tr('الأوردرات'), icon: 'receipt-text-outline' },
        { path: '/customers', label: tr('العملاء'), icon: 'account-group-outline' },
      ],
    },
    {
      title: tr('الفلوس'),
      items: [
        { path: '/cash', label: tr('تحصيل الفلوس'), icon: 'cash-clock' },
        ...(transfers ? [{ path: '/transfers', label: tr('التحويلات'), icon: 'bank-transfer' as const }] : []),
        ...(owner ? [{ path: '/subscription', label: tr('الاشتراك'), icon: 'card-account-details-outline' as const }] : []),
      ],
    },
    {
      title: tr('المحل'),
      items: [
        ...(owner
          ? [
              { path: '/team', label: tr('الموظفين'), icon: 'account-multiple-plus-outline' as const },
              { path: '/payments', label: tr('طرق الدفع'), icon: 'cash-multiple' as const },
              { path: '/relay', label: tr('ربط Relay'), icon: 'link-variant' as const },
            ]
          : []),
        { path: '/support', label: tr('المساعدة'), icon: 'lifebuoy' },
        { path: '/account', label: tr('حسابي'), icon: 'storefront-outline' },
      ],
    },
  ];
  const on = (to: string) => (to === '/' ? path === '/' || path.startsWith('/track') : path === to || (to === '/subscription' && path === '/renew'));
  // The arrow points to the side the menu folds to.
  const rtl = currentLang() === 'ar';
  const foldIcon: IconName = closed === rtl ? 'chevron-double-left' : 'chevron-double-right';

  return (
    <View testID="rail" style={[styles.rail, closed && styles.railClosed]}>
      <View style={[styles.brand, closed && styles.brandClosed]}>
        <View style={styles.mark}>
          <Icon name="storefront" color={colors.sign} size={26} />
        </View>
        {closed ? null : (
          <View style={{ flex: 1 }}>
            <Text style={styles.word}>{tr('مشاوير')}</Text>
            <Text style={styles.wordSub}>{tr('للمحلات')}</Text>
          </View>
        )}
        <Pressable testID="rail-fold" accessibilityRole="button" accessibilityLabel={closed ? tr('افتح القايمة') : tr('اقفل القايمة')} onPress={logged('القايمة', onFold)} style={({ pressed }) => [styles.fold, pressed && styles.pressed]}>
          <Icon name={foldIcon} color={colors.onSign} size={20} />
        </Pressable>
      </View>

      {canRequest ? (
        <Pressable testID="rail-request" accessibilityRole="button" accessibilityLabel={tr('اطلب طيار')} onPress={logged('اطلب طيار', () => go('/request'))} style={({ pressed }) => [styles.request, closed && styles.requestClosed, pressed && { opacity: 0.85 }]}>
          <Icon name="moped" color="#073F58" size={24} />
          {closed ? null : <Text style={styles.requestText}>{tr('اطلب طيار')}</Text>}
        </Pressable>
      ) : null}

      <ScrollView testID="rail-menu" style={styles.scroll} contentContainerStyle={styles.nav}>
        {groups.map((g) => (
          <View key={g.title} style={styles.group}>
            {closed ? <View style={styles.rule} /> : <Text style={styles.groupTitle}>{g.title}</Text>}
            {g.items.map((item) => {
              const active = on(item.path);
              return (
                <Pressable
                  key={item.path}
                  testID={`rail${item.path === '/' ? '-home' : item.path.replace('/', '-')}`}
                  accessibilityRole="link"
                  accessibilityLabel={item.label}
                  aria-current={active ? 'page' : undefined}
                  onPress={logged(item.label, () => go(item.path))}
                  style={(state) => [styles.item, closed && styles.itemClosed, (state as { hovered?: boolean }).hovered && styles.hovered, active && styles.itemOn]}
                >
                  <Icon name={item.icon} color={active ? '#073F58' : colors.onSign} size={22} />
                  {closed ? null : <Text style={[styles.itemText, active && styles.itemTextOn]}>{item.label}</Text>}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <View style={styles.foot}>
        {closed ? null : (
          <View style={styles.shop}>
            <Text style={styles.shopName} numberOfLines={1}>
              {shop.name}
            </Text>
            <Text style={styles.shopLine} numberOfLines={1}>
              {shop.zone?.name ?? ''}
            </Text>
            {sub.kind === 'none' ? null : (
              <Text style={styles.shopLine} numberOfLines={1}>
                {sub.kind === 'expired' ? tr('الاشتراك خلص') : tr('ساري لحد {0}', formatDate(subscription!.ends_on))}
              </Text>
            )}
          </View>
        )}
        {closed ? null : <HeaderSwitches />}
        <Pressable testID="rail-signout" accessibilityRole="button" accessibilityLabel={tr('خروج')} onPress={logged('خروج', signOut)} style={({ pressed }) => [styles.out, closed && styles.itemClosed, pressed && styles.pressed]}>
          <Icon name="logout" color={colors.onSign} size={20} />
          {closed ? null : <Text style={styles.outText}>{tr('خروج')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const white = (a: number) => `rgba(255, 255, 255, ${a})`;

const styles = StyleSheet.create({
  // The row starts on the reading side, so the menu stands on the right in Arabic.
  page: { flex: 1, flexDirection: 'row', ...glass.page },
  main: { flex: 1, minWidth: 0 },
  content: { flex: 1, minHeight: 0 },
  // The same enamel as the menu, level with its top.
  top: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 56, marginTop: space[3], paddingHorizontal: space[4], borderRadius: 18, borderWidth: 1.5, borderColor: white(0.4), ...glass.header, boxShadow: '0px 10px 24px rgba(7, 63, 88, 0.3), inset 0px 1px 0px rgba(255, 255, 255, 0.25)' },
  topWord: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.onSign },
  topSub: { fontFamily: font.medium, fontSize: fontSize.sm, color: colors.onSignMuted },
  // The enamel sign: petrol, a white keyline, lifted off the page.
  rail: { width: 252, margin: space[3], borderRadius: 22, borderWidth: 1.5, borderColor: white(0.4), padding: space[3], gap: space[3], ...glass.header, boxShadow: '0px 14px 34px rgba(7, 63, 88, 0.35), inset 0px 1px 0px rgba(255, 255, 255, 0.25)' },
  railClosed: { width: 80, alignItems: 'center', paddingHorizontal: space[2] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  brandClosed: { flexDirection: 'column', gap: space[2] },
  mark: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: shadow.card },
  word: { fontFamily: font.heavy, fontSize: fontSize['2xl'], lineHeight: 32, color: colors.onSign },
  wordSub: { fontFamily: font.medium, fontSize: fontSize.sm, lineHeight: 18, color: colors.onSignMuted },
  fold: { width: 34, height: 34, borderRadius: radius.pill, backgroundColor: white(0.12), alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: white(0.22) },
  request: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], minHeight: 52, borderRadius: 16, backgroundColor: '#FFFFFF', boxShadow: '0px 8px 18px rgba(0, 20, 30, 0.3)' },
  requestClosed: { width: 52 },
  requestText: { fontFamily: font.heavy, fontSize: fontSize.lg + 1, color: '#073F58' },
  scroll: { flex: 1, alignSelf: 'stretch' },
  nav: { gap: space[2] },
  group: { gap: 2 },
  groupTitle: { fontFamily: font.medium, fontSize: fontSize.xs, color: colors.onSignMuted, paddingHorizontal: space[3], paddingBottom: 2 },
  rule: { height: 1, backgroundColor: white(0.18), marginHorizontal: space[2], marginVertical: space[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 40, borderRadius: 12, paddingHorizontal: space[3] },
  itemClosed: { justifyContent: 'center', width: 48, alignSelf: 'center', paddingHorizontal: 0 },
  hovered: { backgroundColor: white(0.1) },
  itemOn: { backgroundColor: '#FFFFFF', boxShadow: '0px 6px 14px rgba(0, 20, 30, 0.25)' },
  itemText: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.onSign },
  itemTextOn: { fontFamily: font.heavy, color: '#073F58' },
  foot: { gap: space[2], alignSelf: 'stretch' },
  shop: { borderRadius: 14, backgroundColor: white(0.1), borderWidth: 1, borderColor: white(0.18), paddingHorizontal: space[3], paddingVertical: space[2] },
  shopName: { fontFamily: font.heavy, fontSize: fontSize.md, color: colors.onSign },
  shopLine: { fontFamily: font.regular, fontSize: fontSize.xs, lineHeight: 18, color: colors.onSignMuted },
  out: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: white(0.3) },
  outText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.onSign },
});
