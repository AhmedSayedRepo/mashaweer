import { colors, InfoRow } from '@mashaweer/mobile';
import {
  distanceMeters,
  formatDistanceAr,
  formatEgp,
  minutesAgoAr,
  ORDER_STATUS_AR,
} from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { cancelOrder, type MapData, type Network, type Order } from '../lib/data';
import { courierName, courierOptions, formatTime } from '../lib/format';
import { isOpen } from '../lib/today';
import { AssignSheet } from '../ui/forms';
import { AppHeader, Badge, Btn, Note, Page, PhoneLink, Section } from '../ui/kit';
import { STATUS_TONE } from './OrdersScreen';

/** One order: where it is in its trip, who has it, and the admin's two moves (assign, cancel). */
export function OrderDetailScreen({
  order,
  net,
  map,
  now,
  onBack,
  onChanged,
  onOpenShop,
  onOpenCourier,
}: {
  order: Order | null;
  net: Network;
  map: MapData | null;
  now: number;
  onBack: () => void;
  onChanged: () => void;
  onOpenShop: (id: string) => void;
  onOpenCourier: (id: string) => void;
}) {
  const [assigning, setAssigning] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!order) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <AppHeader title="أوردر" onBack={onBack} />
        <Page>
          <Note tone="warn">الأوردر ده مش في آخر 200 أوردر، أو اتمسح.</Note>
        </Page>
      </View>
    );
  }

  // Sort couriers by how far they are from the shop, when the map knows both.
  const mapOrder = map?.orders.find((m) => m.order_id === order.id);
  const where = new Map(
    (map?.couriers ?? [])
      .filter((c) => c.lat != null && c.lng != null)
      .map((c) => [c.courier_id, { lat: c.lat!, lng: c.lng! }]),
  );
  const options = courierOptions(net)
    .map((c) => {
      const p = where.get(c.id);
      const m = p && mapOrder ? distanceMeters(p, { lat: mapOrder.shop_lat, lng: mapOrder.shop_lng }) : null;
      return { ...c, meters: m, distance: m != null ? `${formatDistanceAr(m)} من المحل` : undefined };
    })
    .sort((a, b) =>
      a.available === b.available ? (a.meters ?? 1e9) - (b.meters ?? 1e9) : a.available ? -1 : 1,
    );

  async function cancel() {
    setBusy(true);
    setError('');
    const err = await cancelOrder(order!.id);
    setBusy(false);
    setConfirmCancel(false);
    if (err) setError(err);
    onChanged();
  }

  const steps: [string, string | null][] = [
    ['اتطلب', order.requested_at],
    ['طيار قبله', order.accepted_at],
    ['الطيار استلم', order.picked_up_at],
    ['اتسلّم للعميل', order.delivered_at],
  ];
  if (order.cancelled_at) steps.push(['اتلغى', order.cancelled_at]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title={order.shops?.name ?? 'أوردر'} meta={ORDER_STATUS_AR[order.status]} onBack={onBack} />
      <Page>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Badge tone={STATUS_TONE[order.status]}>{ORDER_STATUS_AR[order.status]}</Badge>
          {isOpen(order.status) ? (
            <Badge tone="none">{`اتطلب ${minutesAgoAr(order.requested_at, now)}`}</Badge>
          ) : null}
        </View>

        {error ? <Note tone="bad">{error}</Note> : null}

        {order.status === 'requested' ? (
          <View style={{ gap: 8 }}>
            <Btn icon="bicycle" title="اديه لطيار" onPress={() => setAssigning(true)} />
          </View>
        ) : null}

        <Section title="الأوردر">
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label="رايح لـ">{order.dropoff_address ?? '—'}</InfoRow>
            <InfoRow label="التوصيل">
              {order.delivery_fee_egp != null ? formatEgp(order.delivery_fee_egp) : '—'}
            </InfoRow>
            {order.order_value_egp != null ? (
              <InfoRow label="قيمة الطلب">{formatEgp(order.order_value_egp)}</InfoRow>
            ) : null}
          </View>
        </Section>

        <Section title="المحل">
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label="الاسم">{order.shops?.name ?? '—'}</InfoRow>
            <PhoneLink value={order.shops?.phone ?? order.shops?.profiles?.phone} />
            <Btn small variant="quiet" title="صفحة المحل" onPress={() => onOpenShop(order.shop_id)} />
          </View>
        </Section>

        <Section title="الطيار">
          <View style={{ padding: 16, gap: 10 }}>
            {order.couriers && order.courier_id ? (
              <>
                <InfoRow label="الاسم">{courierName(order.couriers)}</InfoRow>
                {order.couriers.plate_number ? (
                  <InfoRow label="اللوحة">{order.couriers.plate_number}</InfoRow>
                ) : null}
                <PhoneLink value={order.couriers.profiles?.phone} />
                <Btn
                  small
                  variant="quiet"
                  title="صفحة الطيار"
                  onPress={() => onOpenCourier(order.courier_id!)}
                />
              </>
            ) : (
              <InfoRow label="لسه">محدش قبله</InfoRow>
            )}
          </View>
        </Section>

        <Section title="المشوار">
          <View style={{ padding: 16, gap: 10 }}>
            {steps.map(([label, at]) => (
              <InfoRow key={label} label={label}>
                {at ? formatTime(at) : '—'}
              </InfoRow>
            ))}
          </View>
        </Section>

        {isOpen(order.status) ? (
          confirmCancel ? (
            <View style={{ gap: 8 }}>
              <Note tone="bad">متأكد إنك عايز تلغي الأوردر ده؟ المحل والطيار هيشوفوا إنه اتلغى.</Note>
              <Btn
                variant="danger"
                icon="close-circle-outline"
                title="أيوه، الغي الأوردر"
                busy={busy}
                onPress={cancel}
              />
              <Btn variant="quiet" title="لا، سيبه" onPress={() => setConfirmCancel(false)} />
            </View>
          ) : (
            <Btn
              variant="danger"
              icon="close-circle-outline"
              title="الغي الأوردر"
              onPress={() => setConfirmCancel(true)}
            />
          )
        ) : null}
      </Page>

      <AssignSheet
        order={{ id: order.id, title: order.shops?.name ?? '' }}
        options={options}
        open={assigning}
        onClose={() => setAssigning(false)}
        onDone={onChanged}
      />
    </View>
  );
}
