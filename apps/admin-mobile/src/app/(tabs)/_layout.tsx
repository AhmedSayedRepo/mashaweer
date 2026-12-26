import { usePush } from '@mashaweer/mobile';
import { Tabs } from 'expo-router/tabs';
import { useOpenOrderFromPush } from '../../lib/push';
import { TabBar } from '../../ui/TabBar';
import { tr } from '@mashaweer/shared';

const PUSH_WHY = tr('هيوصلك إشعار لما أوردر يتأخر: محدش قبله، أو الطيار ما استلمش، أو ما وصلش.');

export default function TabsLayout() {
  usePush(true, PUSH_WHY);
  useOpenOrderFromPush();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: tr('النهارده') }} />
      <Tabs.Screen name="orders" options={{ title: tr('الأوردرات') }} />
      <Tabs.Screen name="map" options={{ title: tr('الخريطة') }} />
      <Tabs.Screen name="accounts" options={{ title: tr('الحسابات') }} />
      <Tabs.Screen name="reports" options={{ title: tr('التقارير') }} />
    </Tabs>
  );
}
