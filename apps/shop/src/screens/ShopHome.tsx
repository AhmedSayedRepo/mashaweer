import { Body, Button, InfoRow, Panel, Screen, StatusNote, Title, ZoneSign, daysAr, formatDate, space } from '@mashaweer/mobile';
import { subscriptionState } from '@mashaweer/shared';
import { View } from 'react-native';
import type { MyShop, MySubscription } from '../useMyShop';

const STATUS = {
  pending: {
    tone: 'warning',
    title: 'مستنيين تفعيل المحل',
    text: 'طلبك وصل للإدارة. هنكلمك نتفق على الاشتراك ونفعّل الحساب.',
  },
  active: { tone: 'success', title: 'المحل مفعّل', text: 'طلب الطيار جاي في التحديث الجاي.' },
  suspended: { tone: 'danger', title: 'حساب المحل موقوف', text: 'كلّم الإدارة عشان تعرف السبب وترجّع الحساب.' },
} as const;

type Props = {
  shop: MyShop;
  subscription: MySubscription | null;
  onRefresh: () => void;
  onSignOut: () => void;
  today?: string;
};

export function ShopHome({ shop, subscription, onRefresh, onSignOut, today }: Props) {
  const status = STATUS[shop.status];
  const sub = subscriptionState(subscription?.ends_on ?? null, today);
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'للمحلات', action: { label: 'خروج', onPress: onSignOut } }}>
      <View style={{ gap: space[2] }}>
        <Title>{shop.name}</Title>
        {shop.zone ? <ZoneSign name={shop.zone.name} /> : null}
      </View>

      <StatusNote testID="shop-status" tone={status.tone} title={status.title}>
        {status.text}
      </StatusNote>

      <Panel title="الاشتراك">
        {sub.kind === 'none' ? (
          <Body testID="subscription-status" muted>
            مفيش اشتراك لسه. الإدارة هتسجّله أول ما تتفقوا.
          </Body>
        ) : (
          <>
            <InfoRow label="ساري لحد" testID="subscription-status">
              {formatDate(subscription!.ends_on)}
            </InfoRow>
            {sub.kind === 'ending_soon' ? (
              <StatusNote tone="warning" title={sub.daysLeft === 1 ? 'آخر يوم النهارده' : `فاضل ${daysAr(sub.daysLeft)}`}>
                كلّم الإدارة عشان تجدّد قبل ما يخلص.
              </StatusNote>
            ) : null}
            {sub.kind === 'expired' ? (
              <StatusNote tone="danger" title="الاشتراك خلص">
                كلّم الإدارة عشان تجدّده.
              </StatusNote>
            ) : null}
          </>
        )}
      </Panel>

      <Panel title="بيانات المحل">
        <InfoRow label="النشاط">{shop.category === 'other' ? 'غير محدد' : shop.category}</InfoRow>
        <InfoRow label="العنوان">{shop.address_text}</InfoRow>
      </Panel>

      <Button variant="secondary" title="تحديث" onPress={onRefresh} />
    </Screen>
  );
}
