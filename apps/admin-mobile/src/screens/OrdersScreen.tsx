import { colors } from '@mashaweer/mobile';
import { formatEgp, isStaleOrder, minutesAgoAr, ORDER_STATUS_AR, type OrderStatus } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Network, Order } from '../lib/data';
import { courierName, formatTime, type Tone } from '../lib/format';
import { hasLostCourier, isOpen } from '../lib/today';
import { AppHeader, Badge, Chips, Empty, Input, LoadError, Page, Row, Section } from '../ui/kit';

export const STATUS_TONE: Record<OrderStatus, Tone> = {
  requested: 'warn',
  accepted: 'ok',
  picked_up: 'ok',
  delivered: 'none',
  cancelled: 'bad',
};

type Filter = 'open' | 'requested' | 'stale' | 'moving' | 'lost' | 'delivered' | 'cancelled' | 'all';

const MATCH: Record<Filter, (o: Order, now: number) => boolean> = {
  open: (o) => isOpen(o.status),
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
  return (
    <Row
      title={o.shops?.name ?? 'محل'}
      badge={o.unserved ? <Badge tone="bad">مفيش طيار متاح</Badge> : <Badge tone={STATUS_TONE[o.status]}>{ORDER_STATUS_AR[o.status]}</Badge>}
      lines={[
        o.dropoff_address,
        [
          courier ? `الطيار: ${courier}` : null,
          o.delivery_fee_egp != null ? `التوصيل ${formatEgp(o.delivery_fee_egp)}` : null,
        ]
          .filter(Boolean)
          .join('  ·  '),
        isOpen(o.status)
          ? `اتطلب ${minutesAgoAr(o.requested_at, now)}`
          : `اتطلب ${formatTime(o.requested_at)}`,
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
}: {
  net: Network;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpen: (id: string) => void;
  initial?: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initial);
  const [search, setSearch] = useState('');
  const count = (f: Filter) => net.orders.filter((o) => MATCH[f](o, now)).length;
  const needle = search.trim();
  const list = net.orders.filter(
    (o) => MATCH[filter](o, now) && (!needle || [o.shops?.name, o.dropoff_address, o.couriers?.profiles?.full_name].some((v) => v?.includes(needle))),
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title="الأوردرات" meta="آخر 200 أوردر، بتتحدّث لوحدها" />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        <Input label="دوّر في الأوردرات" value={search} onChange={setSearch} placeholder="بالمحل أو العنوان أو الطيار" />
        <Chips
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: 'شغالة', count: count('open') },
            { value: 'requested', label: 'مستنية طيار', count: count('requested') },
            { value: 'stale', label: 'محدش قبلها', count: count('stale') },
            { value: 'moving', label: 'مع طيار', count: count('moving') },
            { value: 'lost', label: 'طيارها مختفي', count: count('lost') },
            { value: 'delivered', label: 'اتسلّمت', count: count('delivered') },
            { value: 'cancelled', label: 'اتلغت', count: count('cancelled') },
            { value: 'all', label: 'الكل', count: net.orders.length },
          ]}
        />
        <Section title={filter === 'open' ? 'الأوردرات الشغالة' : 'الأوردرات'} count={list.length}>
          {list.length === 0 ? (
            <Empty icon="file-tray-outline" title="مفيش أوردرات هنا" />
          ) : (
            list.map((o) => <OrderRow key={o.id} o={o} now={now} onPress={() => onOpen(o.id)} />)
          )}
        </Section>
      </Page>
    </View>
  );
}
