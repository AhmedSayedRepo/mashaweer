import { Tabs } from 'expo-router/tabs';
import { TabBar } from '../../ui/TabBar';

export default function TabsLayout() {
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
