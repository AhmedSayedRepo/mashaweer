import { router, useLocalSearchParams } from 'expo-router';
import { loadShop } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { ShopDetailScreen } from '../../screens/ShopDetailScreen';
import { cairoToday } from '@mashaweer/shared';

export default function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reload: reloadNetwork } = useNetwork();
  const { data, error, reload } = useLive(() => loadShop(id), {
    tables: ['shops', 'subscriptions', 'shop_staff'],
    channel: 'admin-shop',
    key: id,
  });
  const now = useNow();
  return (
    <ShopDetailScreen
      data={data}
      today={cairoToday()}
      now={now}
      error={error}
      onBack={() => router.back()}
      onChanged={() => {
        reload();
        reloadNetwork();
      }}
      onOpenOrder={(oid) => router.push({ pathname: '/order/[id]', params: { id: oid } })}
    />
  );
}
