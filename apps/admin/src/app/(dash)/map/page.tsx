import { AutoRefresh } from '@/components/auto-refresh';
import { LiveMap } from '@/components/live-map';
import { LoadError, PageHeader } from '@/components/ui';
import { loadMap } from '@/lib/data';

export default async function MapPage() {
  const { couriers, orders, error } = await loadMap();
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const onMap = couriers.filter((c) => c.lat != null).length;
  return (
    <>
      <AutoRefresh seconds={10} />
      <PageHeader title="الخريطة" meta={`${onMap} طيار على الخريطة · ${orders.length} أوردر شغال · بتتحدّث كل 10 ثواني`} />
      <LoadError show={!!error} />
      <LiveMap couriers={couriers} orders={orders} now={now} />
    </>
  );
}
