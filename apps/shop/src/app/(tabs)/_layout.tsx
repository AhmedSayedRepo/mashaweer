import { Button, Loading, Screen, StatusNote, signOut, TabIcon, useNotificationTap, usePush, useShell, useTabScreenOptions } from '@mashaweer/mobile';
import { Redirect, Tabs } from 'expo-router';
import { PUSH_WHY } from '../../lib/push';
import { shareFromNotification } from '../../lib/share';
import { ShopProvider, useShop } from '../../lib/shop';
import { tr } from '@mashaweer/shared';

function ShopTabs() {
  const { shop, loading, profile } = useShop();
  const active = shop?.status === 'active';
  const tabOptions = useTabScreenOptions();
  // On a computer the side menu does the tabs' work.
  const shell = useShell();

  // Courier accepted / picked up / delivered alerts. Works in the APK, not in Expo Go.
  usePush(active, PUSH_WHY);
  useNotificationTap(shareFromNotification);

  if (profile.loading || loading) return <Loading />;

  if (profile.profile && profile.profile.role !== 'shop') {
    return (
      <Screen sign={{ title: tr('مشاوير'), sub: tr('للمحلات') }}>
        <StatusNote tone="danger" title={tr('انت مش متسجل بالرقم ده على تطبيق المحل')}>{tr('ادخل برقم تاني، أو كلّم إدارة مشاوير.')}</StatusNote>
        <Button title={tr('خروج')} onPress={signOut} />
      </Screen>
    );
  }
  if (!shop) return <Redirect href="/register" />;

  return (
    <Tabs screenOptions={tabOptions} tabBar={shell ? () => null : undefined}>
      <Tabs.Screen name="index" options={{ title: tr('الرئيسية'), tabBarIcon: TabIcon('home-variant-outline', 'home-variant') }} />
      <Tabs.Screen name="orders" options={{ title: tr('الأوردرات'), tabBarIcon: TabIcon('receipt-text-outline', 'receipt-text') }} />
      <Tabs.Screen name="customers" options={{ title: tr('العملاء'), tabBarIcon: TabIcon('account-group-outline', 'account-group') }} />
      <Tabs.Screen name="account" options={{ title: tr('حسابي'), tabBarIcon: TabIcon('storefront-outline', 'storefront') }} />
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
