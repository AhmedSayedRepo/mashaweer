import { router } from 'expo-router';
import { loadMap } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNow } from '../../lib/useNow';
import { MapScreen } from '../../screens/MapScreen';

export default function Map() {
  // Realtime on the locations table keeps the map moving; couriers send their place every 15 seconds.
  const { data, error, refresh, refreshing } = useLive(loadMap, {
    tables: ['courier_locations', 'orders'],
    channel: 'admin-map',
    pollMs: 30000,
    gapMs: 10000,
  });
  const now = useNow(15000);
  return (
    <MapScreen
      data={data}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpenCourier={(id) => router.push({ pathname: '/courier/[id]', params: { id } })}
      onOpenOrder={(id) => router.push({ pathname: '/order/[id]', params: { id } })}
    />
  );
}
