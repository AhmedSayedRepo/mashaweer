import { router, useLocalSearchParams } from 'expo-router';
import { loadMap, loadOrder } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNetwork } from '../../lib/network';
import { useNow } from '../../lib/useNow';
import { OrderDetailScreen } from '../../screens/OrderDetailScreen';
import { Spinner } from '../../ui/kit';

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { net, reload } = useNetwork();
  // Positions, to sort couriers by distance from the shop when assigning.
  const { data: map } = useLive(loadMap, { tables: [], channel: 'admin-order-map', pollMs: 10000, key: id });
  const now = useNow();
  const known = net?.orders.find((o) => o.id === id);
  // Opened from a period's list, it can be older than the orders the network holds.
  const older = !!net && !known;
  const { data: fetched, error, reload: reloadOne } = useLive(async () => ({ id, older, order: older ? await loadOrder(id) : null }), {
    tables: older ? ['orders'] : [],
    channel: 'admin-order-one',
    key: `${id}:${older}`,
  });
  if (!net) return <Spinner />;
  const answered = fetched?.id === id && fetched.older;
  if (older && !answered && !error) return <Spinner />;
  const ready = answered ? fetched.order : null;
  return (
    <OrderDetailScreen
      order={known ?? ready}
      net={net}
      map={map}
      now={now}
      onBack={() => router.back()}
      onChanged={() => {
        reload();
        reloadOne();
      }}
      onOpenShop={(sid) => router.push({ pathname: '/shop/[id]', params: { id: sid } })}
      onOpenCourier={(cid) => router.push({ pathname: '/courier/[id]', params: { id: cid } })}
    />
  );
}
