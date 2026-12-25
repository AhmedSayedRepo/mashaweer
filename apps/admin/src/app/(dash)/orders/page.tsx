import Link from 'next/link';
import { getNetwork, loadOrdersBetween, PERIOD_ORDERS } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { courierOptions } from '@/lib/couriers';
import { LoadError, PageHeader } from '@/components/ui';
import { ListFilters } from '@/components/filters';
import { hasLostCourier, OrderItem } from '@/components/orders';
import { isDay, isStaleOrder } from '@mashaweer/shared';

type Params = Promise<{ status?: string; q?: string; from?: string; to?: string }>;
const OPEN = new Set(['requested', 'accepted', 'picked_up']);

export default async function OrdersPage({ searchParams }: { searchParams: Params }) {
  const { status = 'open', q = '', from, to } = await searchParams;
  // Opened from a figure of the reports: only the orders requested in those days.
  const days = isDay(from) && isDay(to) && from <= to ? { from, to } : null;
  const [net, period] = await Promise.all([getNetwork(), days ? loadOrdersBetween(days.from, days.to) : null]);
  const assign = courierOptions(net);
  // A server component renders once per request, so reading the clock here is fine.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const all = period ? period.rows : net.orders;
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
      <PageHeader title="الأوردرات" meta="بتتحدّث لوحدها كل 10 ثواني" />
      <LoadError show={!!net.error || !!period?.error} />
      {days && (
        <p className="period-note">
          <span>
            الأوردرات اللي اتطلبت {days.from === days.to ? formatDate(days.from) : `من ${formatDate(days.from)} لحد ${formatDate(days.to)}`}
            {period?.cut ? `، أحدث ${PERIOD_ORDERS} بس` : ''}
          </span>
          <Link href="/orders">اعرض آخر الأوردرات</Link>
        </p>
      )}
      <ListFilters
        base="/orders"
        status={status}
        q={q}
        searchLabel="دوّر بالمحل أو العنوان أو الطيار"
        keep={days ?? undefined}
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
