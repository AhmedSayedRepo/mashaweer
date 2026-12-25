import Link from 'next/link';
import { getNetwork, loadOrdersBetween, PERIOD_ORDERS } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { courierOptions } from '@/lib/couriers';
import { LoadError, PageHeader } from '@/components/ui';
import { ListFilters } from '@/components/filters';
import { hasLostCourier, OrderItem } from '@/components/orders';
import { orderSla, SlaSummary } from '@/components/sla';
import { byDeadline, isDay, isStaleOrder } from '@mashaweer/shared';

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
  const sla = (o: (typeof all)[number]) => orderSla(o, net.slaStandard, now);
  const open = all.filter((o) => OPEN.has(o.status));
  // Past its shop's time, whatever step it is in.
  const late = open.filter((o) => sla(o).state === 'late');
  const pick = (s: string) =>
    s === 'open' ? open : s === 'late' ? late : s === 'stale' ? stale : s === 'lost' ? lost : s === 'everything' ? all : all.filter((o) => o.status === s);
  const needle = q.trim();
  const found = pick(status).filter(
    (o) => !needle || [o.shops?.name, o.dropoff_address, o.couriers?.profiles?.full_name].some((v) => v?.includes(needle)),
  );
  // The orders not delivered yet are shown against their shops' times, the most urgent first.
  const onTheWay = status === 'open' || status === 'late';
  const rows = onTheWay ? byDeadline(found, sla) : found;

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
          { value: 'open', label: 'شغالة', count: open.length },
          { value: 'late', label: 'متأخرة', count: late.length },
          { value: 'stale', label: 'محدش قبلها', count: stale.length },
          { value: 'lost', label: 'طيارها مختفي', count: lost.length },
          { value: 'delivered', label: 'اتسلّمت', count: pick('delivered').length },
          { value: 'cancelled', label: 'اتلغت', count: pick('cancelled').length },
          { value: 'everything', label: 'الكل', count: all.length },
        ]}
      />
      {onTheWay && rows.length > 0 && <SlaSummary views={rows.map(sla)} />}
      <section className="panel">
        {rows.length ? (
          <ul className="items">
            {rows.map((o) => (
              <OrderItem key={o.id} order={o} now={now} assign={assign} sla={onTheWay ? sla(o) : undefined} />
            ))}
          </ul>
        ) : (
          <p className="table-empty">{all.length ? 'مفيش أوردرات بالفلتر ده.' : 'لسه مفيش أوردرات. أول ما محل يطلب طيار هيظهر هنا.'}</p>
        )}
      </section>
    </>
  );
}
