import { InfoRow, Menu, MenuRow, Panel, Screen, Title, VersionLine, ZoneSign, formatDate, space } from '@mashaweer/mobile';
import { subscriptionState } from '@mashaweer/shared';
import { View } from 'react-native';
import type { MyShop, MySubscription } from '../useMyShop';

type Props = {
  shop: MyShop;
  subscription: MySubscription | null;
  onSubscription: () => void;
  onSupport: () => void;
  onSignOut: () => void;
  today?: string;
};

export function ShopAccount({ shop, subscription, onSubscription, onSupport, onSignOut, today }: Props) {
  const sub = subscriptionState(subscription?.ends_on ?? null, today);
  const subDetail =
    sub.kind === 'none' ? 'مفيش اشتراك لسه' : sub.kind === 'expired' ? 'خلص' : `ساري لحد ${formatDate(subscription!.ends_on)}`;
  return (
    <Screen tabbed sign={{ title: 'حسابي' }}>
      <View style={{ gap: space[2] }}>
        <Title>{shop.name}</Title>
        {shop.zone ? <ZoneSign name={shop.zone.name} /> : null}
      </View>

      <Menu>
        <MenuRow testID="open-subscription" icon="card-account-details-outline" title="الاشتراك والدفعات" detail={subDetail} onPress={onSubscription} />
        <MenuRow testID="open-support" icon="lifebuoy" title="المساعدة والشكاوى" detail="اكتب للإدارة وشوف الرد" onPress={onSupport} />
      </Menu>

      <Panel title="بيانات المحل">
        <InfoRow label="النشاط">{shop.category === 'other' ? 'غير محدد' : shop.category}</InfoRow>
        <InfoRow label="العنوان">{shop.address_text}</InfoRow>
      </Panel>

      <Menu>
        <MenuRow icon="logout" title="خروج" tone="danger" onPress={onSignOut} />
      </Menu>
      <VersionLine />
    </Screen>
  );
}
