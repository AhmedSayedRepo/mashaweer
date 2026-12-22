import { router, useLocalSearchParams } from 'expo-router';
import { loadMap } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { OrderDetailScreen } from '../../screens/OrderDetailScreen';
import { Spinner } from '../../ui/kit';

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { net, reload } = useNetwork();
  // Positions, to sort couriers by distance from the shop when assigning.
  const { data: map } = useLive(loadMap, { tables: [], channel: 'admin-order-map', pollMs: 30000, key: id });
  const now = useNow();
  if (!net) return <Spinner />;
  return (
    <OrderDetailScreen
      order={net.orders.find((o) => o.id === id) ?? null}
      net={net}
      map={map}
      now={now}
      onBack={() => router.back()}
      onChanged={reload}
      onOpenShop={(sid) => router.push({ pathname: '/shop/[id]', params: { id: sid } })}
      onOpenCourier={(cid) => router.push({ pathname: '/courier/[id]', params: { id: cid } })}
    />
  );
}
