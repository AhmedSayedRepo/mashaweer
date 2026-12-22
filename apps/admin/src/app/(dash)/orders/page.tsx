import { getNetwork } from '@/lib/data';
import { courierOptions } from '@/lib/couriers';
import { LoadError, PageHeader } from '@/components/ui';
import { ListFilters } from '@/components/filters';
import { AutoRefresh } from '@/components/auto-refresh';
import { hasLostCourier, OrderItem } from '@/components/orders';
import { isStaleOrder } from '@mashaweer/shared';

type Params = Promise<{ status?: string; q?: string }>;
const OPEN = new Set(['requested', 'accepted', 'picked_up']);

export default async function OrdersPage({ searchParams }: { searchParams: Params }) {
  const { status = 'open', q = '' } = await searchParams;
  const net = await getNetwork();
  const assign = courierOptions(net);
  // A server component renders once per request, so reading the clock here is fine.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const all = net.orders;
  const stale = all.filter((o) => isStaleOrder(o.status, o.requested_at, now));
  const lost = all.filter((o) => hasLostCourier(o, now));
  const pick = (s: string) =>
    s === 'open' ? all.filter((o) => OPEN.has(o.status)) : s === 'stale' ? stale : s === 'lost' ? lost : s === 'everything' ? all : all.filter((o) => o.status === s);
  const needle = q.trim();
  const rows = pick(status).filter(
    (o) => !needle || [o.shops?.name, o.dropoff_address, o.couriers?.profiles?.full_name].some((v) => v?.includes(needle)),
  );

  return (
    <>
      <AutoRefresh seconds={20} />
      <PageHeader title="الأوردرات" meta="بتتحدّث لوحدها كل 20 ثانية" />
      <LoadError show={!!net.error} />
      <ListFilters
        base="/orders"
        status={status}
        q={q}
        searchLabel="دوّر بالمحل أو العنوان أو الطيار"
        tabs={[
          { value: 'open', label: 'شغالة', count: pick('open').length },
          { value: 'stale', label: 'محدش قبلها', count: stale.length },
          { value: 'lost', label: 'طيارها مختفي', count: lost.length },
          { value: 'delivered', label: 'اتسلّمت', count: pick('delivered').length },
          { value: 'cancelled', label: 'اتلغت', count: pick('cancelled').length },
          { value: 'everything', label: 'الكل', count: all.length },
        ]}
      />
      <section className="panel">
        {rows.length ? (
          <ul className="items">
            {rows.map((o) => (
              <OrderItem key={o.id} order={o} now={now} assign={assign} />
            ))}
          </ul>
        ) : (
          <p className="table-empty">{all.length ? 'مفيش أوردرات بالفلتر ده.' : 'لسه مفيش أوردرات. أول ما محل يطلب طيار هيظهر هنا.'}</p>
        )}
      </section>
    </>
  );
}
