import { router } from 'expo-router';
import { loadShopFees } from '../lib/fees';
import { useLive } from '../lib/live';
import { ShopFeesScreen } from '../screens/ShopFeesScreen';

export default function ShopFees() {
  const { data, error, reload, refresh, refreshing } = useLive(loadShopFees, { tables: [], channel: 'admin-shop-fees', pollMs: 60000 });
  return <ShopFeesScreen data={data} error={error} refreshing={refreshing} onRefresh={refresh} onChanged={reload} onBack={() => router.back()} />;
}
