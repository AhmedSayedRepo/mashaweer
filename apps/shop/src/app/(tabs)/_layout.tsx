import { Button, Loading, Screen, StatusNote, signOut, TabIcon, useNotificationTap, usePush, useTabScreenOptions } from '@mashaweer/mobile';
import { Redirect, Tabs } from 'expo-router';
import { PUSH_WHY } from '../../lib/push';
import { shareFromNotification } from '../../lib/share';
import { ShopProvider, useShop } from '../../lib/shop';

function ShopTabs() {
  const { shop, loading, profile } = useShop();
  const active = shop?.status === 'active';
  const tabOptions = useTabScreenOptions();

  // Courier accepted / picked up / delivered alerts. Works in the APK, not in Expo Go.
  usePush(active, PUSH_WHY);
  useNotificationTap(shareFromNotification);

  if (profile.loading || loading) return <Loading />;

  if (profile.profile && profile.profile.role !== 'shop') {
    return (
      <Screen sign={{ title: 'مشاوير', sub: 'للمحلات' }}>
        <StatusNote tone="danger" title="الرقم ده مسجّل كطيار">
          استخدم تطبيق مشاوير للطيارين، أو ادخل برقم تاني.
        </StatusNote>
        <Button title="خروج" onPress={signOut} />
      </Screen>
    );
  }
  if (!shop) return <Redirect href="/register" />;

  return (
    <Tabs screenOptions={tabOptions}>
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarIcon: TabIcon('home-variant-outline', 'home-variant') }} />
      <Tabs.Screen name="orders" options={{ title: 'الأوردرات', tabBarIcon: TabIcon('receipt-text-outline', 'receipt-text') }} />
      <Tabs.Screen name="customers" options={{ title: 'العملاء', tabBarIcon: TabIcon('account-group-outline', 'account-group') }} />
      <Tabs.Screen name="account" options={{ title: 'حسابي', tabBarIcon: TabIcon('storefront-outline', 'storefront') }} />
    </Tabs>
  );
}

export default function TabsLayout() {
  return (
    <ShopProvider>
      <ShopTabs />
    </ShopProvider>
  );
}
