import { Button, Body, Icon, Menu, MenuRow, SectionTitle, Screen, Stat, Stats, StatusNote, shadow, Title, ZoneSign, colors, daysAr, font, fontSize, radius, space, logged, type ScreenScroll, type IconName, glass, useShell } from '@mashaweer/mobile';
import { formatEgp, subscriptionState, tr } from '@mashaweer/shared';
import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyShop, MySubscription } from '../useMyShop';

const STATUS = {
  pending: {
    tone: 'warning',
    title: tr('مستنيين تفعيل المحل'),
    text: tr('طلبك وصل للإدارة. هنكلمك نتفق على الاشتراك ونفعّل الحساب.'),
  },
  active: { tone: 'success', title: tr('المحل مفعّل'), text: tr('تقدر تطلب طيار لأي أوردر.') },
  /** Active, but nothing is paid yet: the server refuses orders until the admin records a subscription. */
  unpaid: { tone: 'warning', title: tr('المحل اتفعّل، ناقص الاشتراك'), text: tr('أول ما الإدارة تسجّل اشتراكك، زرار «اطلب طيار» هيظهر هنا.') },
  suspended: { tone: 'danger', title: tr('حساب المحل موقوف'), text: tr('كلّم الإدارة عشان تعرف السبب وترجّع الحساب.') },
} as const;

export type TodayNumbers = { active: number; delivered: number; fees: number };

type Props = {
  shop: MyShop;
  subscription: MySubscription | null;
  today?: string;
  /** Numbers for today; left out while the orders load. */
  numbers?: TodayNumbers;
  /** The shop's money that did not reach it yet; left out while there is nothing to follow. */
  cash?: { withCouriers: number; transfers: number };
  onCash?: () => void;
  /** The month's amount, when the shop can pay it from the app. */
  renew?: { amount: number; checking: boolean };
  onRenew?: () => void;
  onRequest?: () => void;
  onSubscription?: () => void;
  onAllOrders?: () => void;
  /** The orders that finished today, behind today's delivered count and fees. */
  onToday?: () => void;
  /** The live order cards. */
  orders?: ReactNode;
  refreshing?: boolean;
  onRefresh: () => unknown;
};

/** The shop's dashboard: one big "request a courier", today's numbers, and the orders on the road. */
export function ShopHome({ shop, subscription, today, numbers, cash, onCash, renew, onRenew, onRequest, onSubscription, onAllOrders, onToday, orders, refreshing, onRefresh }: Props) {
  const scroll = useRef<ScreenScroll>(null);
  const shell = useShell();
  const listTop = useRef(0);
  const showList = () => scroll.current?.scrollTo({ y: listTop.current, animated: true });
  const sub = subscriptionState(subscription?.ends_on ?? null, today);
  const status = STATUS[shop.status === 'active' && sub.kind === 'none' ? 'unpaid' : shop.status];
  const canRequest = shop.status === 'active' && !!onRequest && sub.kind !== 'expired' && sub.kind !== 'none';
  const active = shop.status === 'active';
  const request = (
    <>
      {canRequest ? (
        <Pressable testID="request-courier" accessibilityRole="button" onPress={logged('اطلب طيار', onRequest)} style={({ pressed }) => [styles.cta, pressed && { backgroundColor: colors.signDeep, backgroundImage: 'none' }]}>
          <View style={styles.ctaIcon}>
            <Icon name="moped" color={colors.sign} size={30} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.ctaTitle}>{tr('اطلب طيار')}</Text>
            <Text style={styles.ctaSub}>{tr('أول طيار في الوردية يقبل ييجي يستلم')}</Text>
          </View>
          <Icon name="plus" color={colors.onSign} size={28} />
        </Pressable>
      ) : shop.status === 'active' && sub.kind === 'expired' ? null : (
        <StatusNote testID="shop-status" tone={status.tone} title={status.title}>
          {status.text}
        </StatusNote>
      )}
    </>
  );
  const notes = (
    <>
      {shell && !canRequest && !(active && sub.kind === 'expired') ? (
        <StatusNote testID="shop-status" tone={status.tone} title={status.title}>
          {status.text}
        </StatusNote>
      ) : null}
      {sub.kind === 'ending_soon' || sub.kind === 'expired' ? (
        <Pressable accessibilityRole="button" onPress={logged('الاشتراك', () => onSubscription?.())}>
          <StatusNote
            testID="subscription-status"
            tone={sub.kind === 'expired' ? 'danger' : 'warning'}
            title={sub.kind === 'expired' ? tr('الاشتراك خلص') : sub.daysLeft === 1 ? tr('الاشتراك آخر يوم النهارده') : tr('الاشتراك فاضل فيه {0}', daysAr(sub.daysLeft))}
          >
            {renew
              ? sub.kind === 'expired'
                ? tr('مش هتقدر تطلب طيار لحد ما تدفع.')
                : tr('ادفع قبل ما يخلص.')
              : tr('كلّم الإدارة عشان {0}', sub.kind === 'expired' ? tr('تجدّده وترجع تطلب طيارين.') : tr('تجدّد قبل ما يخلص.'))}
          </StatusNote>
        </Pressable>
      ) : null}
      {shop.status === 'active' && sub.kind !== 'active' && renew && onRenew ? (
        renew.checking ? (
          <Button testID="renew-checking" variant="secondary" icon="timer-sand" title={tr('بنتأكد من تحويلك')} onPress={onRenew} />
        ) : (
          <Button testID="renew" title={tr('ادفع {0} وجدّد', formatEgp(renew.amount))} onPress={onRenew} />
        )
      ) : null}
    </>
  );
  const figures = (
    <>
      {active ? (
        <>
          <SectionTitle>{tr('النهارده')}</SectionTitle>
          <Stats>
            <Stat rolls testID="stat-active" label={tr('شغالة')} value={numbers ? numbers.active : '–'} tone="sign" onPress={showList} />
            <Stat rolls testID="stat-delivered" label={tr('اتسلّموا')} value={numbers ? numbers.delivered : '–'} tone="success" onPress={onToday} />
            <Stat rolls testID="stat-fees" label={tr('جنيه رسوم')} value={numbers ? numbers.fees : '–'} onPress={onToday} />
          </Stats>
          {cash && onCash ? (
            <Menu>
              <MenuRow
                testID="open-cash"
                icon="cash-clock"
                title={cash.withCouriers + cash.transfers > 0 ? tr('فلوسك لسه برا: {0}', formatEgp(cash.withCouriers + cash.transfers)) : tr('تحصيل الفلوس')}
                detail={
                  [cash.withCouriers > 0 ? tr('مع الطيارين {0}', formatEgp(cash.withCouriers)) : null, cash.transfers > 0 ? tr('تحويلات مستنية تأكيد {0}', formatEgp(cash.transfers)) : null]
                    .filter(Boolean)
                    .join(' · ') || tr('كله وصلك')
                }
                onPress={onCash}
              />
            </Menu>
          ) : null}
        </>
      ) : null}
    </>
  );
  const road = active ? (
    <>
      <View onLayout={(e) => (listTop.current = e.nativeEvent.layout.y)}>
        <SectionTitle action={onAllOrders ? { label: tr('كل الأوردرات'), onPress: onAllOrders } : undefined}>{tr('الأوردرات الشغالة')}</SectionTitle>
      </View>
      {orders}
    </>
  ) : (
    <Body muted>{tr('أول ما المحل يتفعّل هتقدر تطلب طيار من هنا.')}</Body>
  );

  if (shell) {
    const out = cash ? cash.withCouriers + cash.transfers : 0;
    return (
      <Screen tabbed scrollRef={scroll} sign={{ title: shop.name, sub: shop.zone?.name }} refreshing={refreshing} onRefresh={onRefresh}>
        {notes}
        {active ? (
          <View style={styles.tiles}>
            <Tile testID="stat-active" icon="moped" label={tr('أوردرات شغالة')} value={numbers ? String(numbers.active) : '–'} onPress={showList} />
            <Tile testID="stat-delivered" icon="check-circle-outline" label={tr('اتسلّموا النهارده')} value={numbers ? String(numbers.delivered) : '–'} onPress={onToday} />
            <Tile testID="stat-fees" icon="cash" label={tr('رسوم توصيل النهارده')} value={numbers ? formatEgp(numbers.fees) : '–'} onPress={onToday} />
            {onCash ? <Tile testID="open-cash" icon="cash-clock" label={out > 0 ? tr('فلوسك لسه برا') : tr('تحصيل الفلوس')} value={out > 0 ? formatEgp(out) : tr('كله وصلك')} onPress={onCash} /> : null}
          </View>
        ) : null}
        {road}
      </Screen>
    );
  }

  return (
    <Screen tabbed scrollRef={scroll} sign={{ title: tr('مشاوير'), sub: tr('للمحلات') }} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.hello}>
        <Title>{shop.name}</Title>
        {shop.zone ? <ZoneSign name={shop.zone.name} /> : null}
      </View>
      {request}
      {notes}
      {figures}
      {road}
    </Screen>
  );
}

/** One of today's figures, on a computer: what it is, the number, and a way to what it counts. */
function Tile({ testID, icon, label, value, onPress }: { testID: string; icon: IconName; label: string; value: string; onPress?: () => void }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" disabled={!onPress} onPress={onPress ? logged(label, onPress) : undefined} style={(state) => [styles.tile, (state as { hovered?: boolean }).hovered && styles.tileHover]}>
      <View style={styles.tileIcon}>
        <Icon name={icon} color={colors.onSign} size={24} />
      </View>
      {/* Held at the reading side: digits alone would drift to the left. */}
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Text style={styles.tileValue} numberOfLines={1}>
          {value}
        </Text>
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hello: { gap: space[2] },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  tile: { flexGrow: 1, flexBasis: 220, flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], ...glass.card, borderRadius: 18 },
  tileHover: { borderColor: colors.accent },
  tileIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...glass.button },
  tileValue: { fontFamily: font.heavy, fontSize: fontSize.xl + 2, lineHeight: 34, color: colors.ink, fontVariant: ['tabular-nums'] },
  tileLabel: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    ...glass.button,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[4],
  },
  ctaIcon: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontFamily: font.heavy, fontSize: fontSize.xl + 1, color: colors.onSign },
  ctaSub: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.onSignMuted },
});
