import { colors } from '@mashaweer/mobile';
import { formatEgp, minutesAgoAr, ORDER_STATUS_AR, type OrderStatus } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Network, Order } from '../lib/data';
import { courierName, formatTime, type Tone } from '../lib/format';
import { isOpen } from '../lib/today';
import { AppHeader, Badge, Chips, Empty, LoadError, Page, Row, Section } from '../ui/kit';

export const STATUS_TONE: Record<OrderStatus, Tone> = {
  requested: 'warn',
  accepted: 'ok',
  picked_up: 'ok',
  delivered: 'none',
  cancelled: 'bad',
};

type Filter = 'open' | 'requested' | 'moving' | 'delivered' | 'cancelled' | 'all';

const MATCH: Record<Filter, (o: Order) => boolean> = {
  open: (o) => isOpen(o.status),
  requested: (o) => o.status === 'requested',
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
      badge={<Badge tone={STATUS_TONE[o.status]}>{ORDER_STATUS_AR[o.status]}</Badge>}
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
  const count = (f: Filter) => net.orders.filter(MATCH[f]).length;
  const list = net.orders.filter(MATCH[filter]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title="الأوردرات" meta="آخر 200 أوردر، بتتحدّث لوحدها" />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        <Chips
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: 'شغالة', count: count('open') },
            { value: 'requested', label: 'مستنية طيار', count: count('requested') },
            { value: 'moving', label: 'مع طيار', count: count('moving') },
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
