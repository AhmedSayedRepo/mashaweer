import { Button, Body, Icon, Menu, MenuRow, SectionTitle, Screen, Stat, Stats, StatusNote, shadow, Title, ZoneSign, colors, daysAr, font, fontSize, radius, space, logged, type ScreenScroll } from '@mashaweer/mobile';
import { formatEgp, subscriptionState } from '@mashaweer/shared';
import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyShop, MySubscription } from '../useMyShop';

const STATUS = {
  pending: {
    tone: 'warning',
    title: 'مستنيين تفعيل المحل',
    text: 'طلبك وصل للإدارة. هنكلمك نتفق على الاشتراك ونفعّل الحساب.',
  },
  active: { tone: 'success', title: 'المحل مفعّل', text: 'تقدر تطلب طيار لأي أوردر.' },
  /** Active, but nothing is paid yet: the server refuses orders until the admin records a subscription. */
  unpaid: { tone: 'warning', title: 'المحل اتفعّل، ناقص الاشتراك', text: 'أول ما الإدارة تسجّل اشتراكك، زرار «اطلب طيار» هيظهر هنا.' },
  suspended: { tone: 'danger', title: 'حساب المحل موقوف', text: 'كلّم الإدارة عشان تعرف السبب وترجّع الحساب.' },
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
  const listTop = useRef(0);
  const showList = () => scroll.current?.scrollTo({ y: listTop.current, animated: true });
  const sub = subscriptionState(subscription?.ends_on ?? null, today);
  const status = STATUS[shop.status === 'active' && sub.kind === 'none' ? 'unpaid' : shop.status];
  const canRequest = shop.status === 'active' && !!onRequest && sub.kind !== 'expired' && sub.kind !== 'none';
  return (
    <Screen tabbed scrollRef={scroll} sign={{ title: 'مشاوير', sub: 'للمحلات' }} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.hello}>
        <Title>{shop.name}</Title>
        {shop.zone ? <ZoneSign name={shop.zone.name} /> : null}
      </View>

      {canRequest ? (
        <Pressable testID="request-courier" accessibilityRole="button" onPress={logged('اطلب طيار', onRequest)} style={({ pressed }) => [styles.cta, pressed && { backgroundColor: colors.signDeep }]}>
          <View style={styles.ctaIcon}>
            <Icon name="moped" color={colors.sign} size={30} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.ctaTitle}>اطلب طيار</Text>
            <Text style={styles.ctaSub}>أول طيار في الوردية يقبل ييجي يستلم</Text>
          </View>
          <Icon name="plus" color={colors.onSign} size={28} />
        </Pressable>
      ) : shop.status === 'active' && sub.kind === 'expired' ? null : (
        <StatusNote testID="shop-status" tone={status.tone} title={status.title}>
          {status.text}
        </StatusNote>
      )}

      {sub.kind === 'ending_soon' || sub.kind === 'expired' ? (
        <Pressable accessibilityRole="button" onPress={logged('الاشتراك', () => onSubscription?.())}>
          <StatusNote
            testID="subscription-status"
            tone={sub.kind === 'expired' ? 'danger' : 'warning'}
            title={sub.kind === 'expired' ? 'الاشتراك خلص' : sub.daysLeft === 1 ? 'الاشتراك آخر يوم النهارده' : `الاشتراك فاضل فيه ${daysAr(sub.daysLeft)}`}
          >
            {renew
              ? sub.kind === 'expired'
                ? 'مش هتقدر تطلب طيار لحد ما تدفع.'
                : 'ادفع قبل ما يخلص.'
              : `كلّم الإدارة عشان ${sub.kind === 'expired' ? 'تجدّده وترجع تطلب طيارين.' : 'تجدّد قبل ما يخلص.'}`}
          </StatusNote>
        </Pressable>
      ) : null}
      {shop.status === 'active' && sub.kind !== 'active' && renew && onRenew ? (
        renew.checking ? (
          <Button testID="renew-checking" variant="secondary" icon="timer-sand" title="بنتأكد من تحويلك" onPress={onRenew} />
        ) : (
          <Button testID="renew" title={`ادفع ${formatEgp(renew.amount)} وجدّد`} onPress={onRenew} />
        )
      ) : null}

      {shop.status === 'active' ? (
        <>
          <SectionTitle>النهارده</SectionTitle>
          <Stats>
            <Stat testID="stat-active" label="شغالة" value={numbers ? numbers.active : '–'} tone="sign" onPress={showList} />
            <Stat testID="stat-delivered" label="اتسلّموا" value={numbers ? numbers.delivered : '–'} tone="success" onPress={onToday} />
            <Stat testID="stat-fees" label="جنيه رسوم" value={numbers ? numbers.fees : '–'} onPress={onToday} />
          </Stats>
          {cash && onCash ? (
            <Menu>
              <MenuRow
                testID="open-cash"
                icon="cash-clock"
                title={cash.withCouriers + cash.transfers > 0 ? `فلوسك لسه برا: ${formatEgp(cash.withCouriers + cash.transfers)}` : 'تحصيل الفلوس'}
                detail={
                  [cash.withCouriers > 0 ? `مع الطيارين ${formatEgp(cash.withCouriers)}` : null, cash.transfers > 0 ? `تحويلات مستنية تأكيد ${formatEgp(cash.transfers)}` : null]
                    .filter(Boolean)
                    .join(' · ') || 'كله وصلك'
                }
                onPress={onCash}
              />
            </Menu>
          ) : null}

          <View onLayout={(e) => (listTop.current = e.nativeEvent.layout.y)}>
            <SectionTitle action={onAllOrders ? { label: 'كل الأوردرات', onPress: onAllOrders } : undefined}>الأوردرات الشغالة</SectionTitle>
          </View>
          {orders}
        </>
      ) : (
        <Body muted>أول ما المحل يتفعّل هتقدر تطلب طيار من هنا.</Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hello: { gap: space[2] },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    backgroundColor: colors.sign,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[4],
    boxShadow: shadow.button,
  },
  ctaIcon: { width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.onSign, alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontFamily: font.heavy, fontSize: fontSize.xl + 1, color: colors.onSign },
  ctaSub: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.onSignMuted },
});
