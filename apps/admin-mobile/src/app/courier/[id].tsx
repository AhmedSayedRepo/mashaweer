import { cairoToday } from '@mashaweer/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { loadCourier } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { CourierDetailScreen } from '../../screens/CourierDetailScreen';

export default function CourierPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reload: reloadNetwork } = useNetwork();
  const { data, error, reload } = useLive(() => loadCourier(id), {
    tables: ['couriers', 'courier_day_passes'],
    channel: 'admin-courier',
    key: id,
    pollMs: 15000, // the courier's place on the map
  });
  const now = useNow();
  return (
    <CourierDetailScreen
      data={data}
      today={cairoToday()}
      now={now}
      error={error}
      onBack={() => router.back()}
      onChanged={() => {
        reload();
        reloadNetwork();
      }}
      onOpenShop={(sid) => router.push({ pathname: '/shop/[id]', params: { id: sid } })}
      onOpenOrder={(oid) => router.push({ pathname: '/order/[id]', params: { id: oid } })}
    />
  );
}
