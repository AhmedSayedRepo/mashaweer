import { usePush } from '@mashaweer/mobile';
import { Tabs } from 'expo-router/tabs';
import { useOpenOrderFromPush } from '../../lib/push';
import { TabBar } from '../../ui/TabBar';

const PUSH_WHY = 'هيوصلك إشعار لما أوردر يتأخر: محدش قبله، أو الطيار ما استلمش، أو ما وصلش.';

export default function TabsLayout() {
  usePush(true, PUSH_WHY);
  useOpenOrderFromPush();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'النهارده' }} />
      <Tabs.Screen name="orders" options={{ title: 'الأوردرات' }} />
      <Tabs.Screen name="map" options={{ title: 'الخريطة' }} />
      <Tabs.Screen name="accounts" options={{ title: 'الحسابات' }} />
      <Tabs.Screen name="reports" options={{ title: 'التقارير' }} />
    </Tabs>
  );
}
