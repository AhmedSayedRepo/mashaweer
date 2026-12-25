import { colors, formatDate } from '@mashaweer/mobile';
import { byDeadline, formatEgp, isStaleOrder, minutesAgoAr, ORDER_STATUS_AR, type OrderStatus, deliveryMinutes, durationAr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Network, Order } from '../lib/data';
import { courierName, formatTime, type Tone } from '../lib/format';
import { hasLostCourier, isOpen } from '../lib/today';
import { orderSla, SlaOrderRow, SlaSummary } from '../ui/sla';
import { AppHeader, Badge, Btn, Chips, Empty, Input, LoadError, Note, Page, Row, Section, Spinner } from '../ui/kit';

export const STATUS_TONE: Record<OrderStatus, Tone> = {
  requested: 'warn',
  accepted: 'ok',
  picked_up: 'ok',
  delivered: 'none',
  cancelled: 'bad',
};

export type Filter = 'open' | 'late' | 'requested' | 'stale' | 'moving' | 'lost' | 'delivered' | 'cancelled' | 'all';

/** The list a figure was counted from, when it is not the latest orders. */
export type Period = {
  title: string;
  /** Null while they load. */
  orders: Order[] | null;
  error?: boolean;
  /** More than the list holds. */
  cut?: boolean;
  onClear: () => void;
};

const MATCH: Record<Filter, (o: Order, now: number, slaStandard: number) => boolean> = {
  open: (o) => isOpen(o.status),
  // Past its shop's time, whatever step it is in.
  late: (o, now, slaStandard) => isOpen(o.status) && orderSla(o, slaStandard, now).state === 'late',
  requested: (o) => o.status === 'requested',
  // Nobody took it for too long, and the courier's phone went silent: the dashboard's two warnings.
  stale: (o, now) => isStaleOrder(o.status, o.requested_at, now),
  lost: (o, now) => hasLostCourier(o, now),
  moving: (o) => o.status === 'accepted' || o.status === 'picked_up',
  delivered: (o) => o.status === 'delivered',
  cancelled: (o) => o.status === 'cancelled',
  all: () => true,
};

export function OrderRow({ o, now, onPress }: { o: Order; now: number; onPress: () => void }) {
  const courier = o.couriers ? courierName(o.couriers) : null;
  const took = deliveryMinutes(o);
  return (
    <Row
      title={o.shops?.name ?? 'محل'}
      badge={o.unserved ? <Badge tone="bad">مفيش طيار متاح</Badge> : <Badge tone={STATUS_TONE[o.status]}>{ORDER_STATUS_AR[o.status]}</Badge>}
      lines={[o.dropoff_address, isOpen(o.status) ? `اتطلب ${minutesAgoAr(o.requested_at, now)}` : `اتطلب ${formatTime(o.requested_at)}`]}
      figures={[
        { label: 'الطيار', value: courier ?? 'لسه', wide: true },
        ...(o.delivery_fee_egp != null ? [{ label: 'التوصيل', value: formatEgp(o.delivery_fee_egp) }] : []),
        ...(took != null ? [{ label: 'خد وقت', value: durationAr(took), wide: true }] : []),
      ]}
      onPress={onPress}
    />
  );
}

export function OrdersScreen({
  net,
  now,
  error,
  refreshing,
  onRefresh,
  onOpen,
  initial = 'open',
  period,
}: {
  net: Network;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpen: (id: string) => void;
  initial?: Filter;
  period?: Period;
}) {
  const [filter, setFilter] = useState<Filter>(initial);
  const [search, setSearch] = useState('');
  const orders = period ? (period.orders ?? []) : net.orders;
  const count = (f: Filter) => orders.filter((o) => MATCH[f](o, now, net.slaStandard)).length;
  const needle = search.trim();
  const found = orders.filter(
    (o) => MATCH[filter](o, now, net.slaStandard) && (!needle || [o.shops?.name, o.dropoff_address, o.couriers?.profiles?.full_name].some((v) => v?.includes(needle))),
  );
  // The orders not delivered yet are shown against their shops' times, the most urgent first.
  const onTheWay = filter === 'open' || filter === 'late';
  const list = onTheWay ? byDeadline(found, (o) => orderSla(o, net.slaStandard, now)) : found;
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title="الأوردرات" meta={period ? 'من رقم دوست عليه' : 'آخر 200 أوردر، بتتحدّث لوحدها'} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error || !!period?.error} />
        {period ? (
          <>
            <Note tone="info">{`${period.title}${period.cut ? '، أحدث 1000 بس' : ''}`}</Note>
            <Btn variant="quiet" icon="close" title="اعرض آخر الأوردرات" onPress={period.onClear} />
          </>
        ) : null}
        <Input label="دوّر في الأوردرات" value={search} onChange={setSearch} placeholder="بالمحل أو العنوان أو الطيار" />
        <Chips
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: 'شغالة', count: count('open') },
            { value: 'late', label: 'متأخرة', count: count('late') },
            { value: 'requested', label: 'مستنية طيار', count: count('requested') },
            { value: 'stale', label: 'محدش قبلها', count: count('stale') },
            { value: 'moving', label: 'مع طيار', count: count('moving') },
            { value: 'lost', label: 'طيارها مختفي', count: count('lost') },
            { value: 'delivered', label: 'اتسلّمت', count: count('delivered') },
            { value: 'cancelled', label: 'اتلغت', count: count('cancelled') },
            { value: 'all', label: 'الكل', count: orders.length },
          ]}
        />
        {onTheWay && list.length > 0 ? (
          <>
            <SlaSummary views={list.map((o) => orderSla(o, net.slaStandard, now))} />
            {list.map((o) => (
              <SlaOrderRow key={o.id} o={o} sla={orderSla(o, net.slaStandard, now)} now={now} onPress={() => onOpen(o.id)} />
            ))}
          </>
        ) : (
          <Section title={filter === 'open' ? 'الأوردرات الشغالة' : 'الأوردرات'} count={list.length}>
            {period && !period.orders ? (
              period.error ? null : <Spinner />
            ) : list.length === 0 ? (
              <Empty icon="file-tray-outline" title="مفيش أوردرات هنا" />
            ) : (
              list.map((o) => <OrderRow key={o.id} o={o} now={now} onPress={() => onOpen(o.id)} />)
            )}
          </Section>
        )}
      </Page>
    </View>
  );
}

/** "يوم 24 ديسمبر" or "من … لحد …", for the line over a period's list. */
export function periodTitle(what: string, from: string, to: string) {
  return from === to ? `${what} ${formatDate(from)}` : `${what} من ${formatDate(from)} لحد ${formatDate(to)}`;
}
