import { colors, font, fontSize, InfoRow, Receipt, radius, space, glass } from '@mashaweer/mobile';
import {
  distanceMeters,
  formatDistanceAr,
  formatEgp,
  minutesAgoAr,
  ORDER_STATUS_AR,
  deliveryMinutes,
  durationAr,
  stepMinutes, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { cancelOrder, completeOrder, type MapData, type Network, type Order } from '../lib/data';
import { courierName, courierOptions, formatTime } from '../lib/format';
import { hasLostCourier, isOpen } from '../lib/today';
import { AssignSheet } from '../ui/forms';
import { AppHeader, Badge, Btn, Note, Page, PhoneLink, Section } from '../ui/kit';
import { STATUS_TONE } from './OrdersScreen';

/** One order: where it is in its trip, who has it, and the admin's moves (assign, move to another courier, close, cancel). */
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
  const [confirm, setConfirm] = useState<'cancel' | 'done' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!order) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('أوردر')} onBack={onBack} />
        <Page>
          <Note tone="warn">{tr('الأوردر ده اتمسح، أو مقدرناش نجيبه.')}</Note>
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
      return { ...c, meters: m, distance: m != null ? tr('{0} من المحل', formatDistanceAr(m)) : undefined };
    })
    .sort((a, b) =>
      a.available === b.available ? (a.meters ?? 1e9) - (b.meters ?? 1e9) : a.available ? -1 : 1,
    );

  const lost = hasLostCourier(order, now);
  const seen = order.couriers?.courier_locations?.updated_at;

  async function close(how: 'cancel' | 'done') {
    setBusy(true);
    setError('');
    const err = await (how === 'done' ? completeOrder : cancelOrder)(order!.id);
    setBusy(false);
    setConfirm(null);
    if (err) setError(err);
    onChanged();
  }

  const steps: [string, string | null][] = [
    [tr('اتطلب'), order.requested_at],
    [tr('طيار قبله'), order.accepted_at],
    [tr('الطيار استلم'), order.picked_up_at],
    [tr('اتسلّم للعميل'), order.delivered_at],
  ];
  if (order.cancelled_at) steps.push([tr('اتلغى'), order.cancelled_at]);
  const took = deliveryMinutes(order);
  // How long each step took is only said of a finished delivery.
  const gaps = took === null ? [] : stepMinutes(steps.map(([, at]) => at));

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={order.shops?.name ?? tr('أوردر')} meta={ORDER_STATUS_AR[order.status]} onBack={onBack} />
      <Page>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Badge tone={STATUS_TONE[order.status]}>{ORDER_STATUS_AR[order.status]}</Badge>
          {isOpen(order.status) ? (
            <Badge tone="none">{tr('اتطلب {0}', minutesAgoAr(order.requested_at, now))}</Badge>
          ) : null}
        </View>

        {error ? <Note tone="bad">{error}</Note> : null}

        {order.unserved ? (
          <Note tone="warn">{tr('مفيش طيار متاح قريب من المحل دلوقتي. الأوردر هيفضل ظاهر لأول طيار يقدر يستلم، وتقدر تديه لطيار بنفسك.')}</Note>
        ) : null}

        {lost ? (
          <Note tone="bad">
            {tr('الطيار مختفي: {0}. كلّمه الأول.', seen ? tr('آخر مكان وصل منه {0}', minutesAgoAr(seen, now)) : tr('مكانه ما وصلش خالص'))}
          </Note>
        ) : null}

        {order.status === 'accepted' || order.status === 'picked_up' ? (
          <View style={{ gap: 8 }}>
            <Btn
              icon="swap-horizontal"
              variant={lost ? 'primary' : 'quiet'}
              title={tr('حوّله لطيار تاني')}
              onPress={() => setAssigning(true)}
            />
            {order.status === 'picked_up' ? (
              confirm === 'done' ? (
                <>
                  <Note tone="warn">{tr('اتأكدت من العميل أو المحل إن الأوردر وصل؟')}</Note>
                  <Btn icon="checkmark" title={tr('أيوه، اتسلّم')} busy={busy} onPress={() => close('done')} />
                  <Btn variant="quiet" title={tr('لا، سيبه')} onPress={() => setConfirm(null)} />
                </>
              ) : (
                <Btn variant="quiet" icon="checkmark" title={tr('سجّل إنه اتسلّم')} onPress={() => setConfirm('done')} />
              )
            ) : null}
          </View>
        ) : null}

        {order.status === 'requested' ? (
          <View style={{ gap: 8 }}>
            <Btn icon="bicycle" title={tr('اديه لطيار')} onPress={() => setAssigning(true)} />
          </View>
        ) : null}

        <Section title={tr('الأوردر')}>
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label={tr('رايح لـ')}>{order.dropoff_address ?? '—'}</InfoRow>
            <InfoRow label={tr('التوصيل')}>
              {order.delivery_fee_egp != null ? formatEgp(order.delivery_fee_egp) : '—'}
            </InfoRow>
            {order.order_value_egp != null ? (
              <InfoRow label={tr('قيمة الطلب')}>{formatEgp(order.order_value_egp)}</InfoRow>
            ) : null}
            {order.receipt_at ? (
              <Receipt orderId={order.id}>
                {(open) => <Btn small variant="quiet" icon="receipt-outline" title={tr('صورة الريسيت')} testID="receipt" onPress={open} />}
              </Receipt>
            ) : order.picked_up_at ? (
              <InfoRow label={tr('الريسيت')}>{tr('ما اتصوّرش')}</InfoRow>
            ) : null}
          </View>
        </Section>

        <Section title={tr('المحل')}>
          <View style={{ padding: 16, gap: 10 }}>
            <InfoRow label={tr('الاسم')}>{order.shops?.name ?? '—'}</InfoRow>
            <PhoneLink value={order.shops?.phone ?? order.shops?.profiles?.phone} />
            <Btn small variant="quiet" title={tr('صفحة المحل')} onPress={() => onOpenShop(order.shop_id)} />
          </View>
        </Section>

        <Section title={tr('الطيار')}>
          <View style={{ padding: 16, gap: 10 }}>
            {order.couriers && order.courier_id ? (
              <>
                <InfoRow label={tr('الاسم')}>{courierName(order.couriers)}</InfoRow>
                {order.couriers.plate_number ? (
                  <InfoRow label={tr('اللوحة')}>{order.couriers.plate_number}</InfoRow>
                ) : null}
                <PhoneLink value={order.couriers.profiles?.phone} />
                <Btn
                  small
                  variant="quiet"
                  title={tr('صفحة الطيار')}
                  onPress={() => onOpenCourier(order.courier_id!)}
                />
              </>
            ) : (
              <InfoRow label={tr('لسه')}>{tr('محدش قبله')}</InfoRow>
            )}
          </View>
        </Section>

        <Section title={tr('المشوار')}>
          <View style={{ padding: 16, gap: 10 }}>
            {took !== null ? (
              <View style={{ alignItems: 'center', backgroundColor: colors.signTint, borderRadius: radius.md, paddingVertical: space[2] }}>
                <Text testID="took" style={{ fontFamily: font.bold, fontSize: fontSize['3xl'], color: colors.heading }}>
                  {durationAr(took)}
                </Text>
                <Text style={{ fontFamily: font.medium, fontSize: fontSize.xs, color: colors.inkSoft }}>{tr('من الطلب لحد ما العميل استلم')}</Text>
              </View>
            ) : null}
            {steps.map(([label, at], i) => {
              const gap = gaps[i];
              return (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2] }}>
                  <View style={{ flex: 1 }}>
                    <InfoRow label={label}>{at ? formatTime(at) : '—'}</InfoRow>
                  </View>
                  {gap != null ? (
                    <Text style={{ fontFamily: font.semibold, fontSize: fontSize.xs, color: colors.accent }}>
                      {gap > 0 ? tr('بعد {0}', durationAr(gap)) : tr('في أقل من دقيقة')}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Section>

        {isOpen(order.status) ? (
          confirm === 'cancel' ? (
            <View style={{ gap: 8 }}>
              <Note tone="bad">{tr('متأكد إنك عايز تلغي الأوردر ده؟ المحل والطيار هيشوفوا إنه اتلغى.')}</Note>
              <Btn
                variant="danger"
                icon="close-circle-outline"
                title={tr('أيوه، الغي الأوردر')}
                busy={busy}
                onPress={() => close('cancel')}
              />
              <Btn variant="quiet" title={tr('لا، سيبه')} onPress={() => setConfirm(null)} />
            </View>
          ) : (
            <Btn
              variant="danger"
              icon="close-circle-outline"
              title={tr('الغي الأوردر')}
              onPress={() => setConfirm('cancel')}
            />
          )
        ) : null}
      </Page>

      <AssignSheet
        order={{ id: order.id, title: order.shops?.name ?? '', from: order.courier_id }}
        options={options}
        open={assigning}
        onClose={() => setAssigning(false)}
        onDone={onChanged}
      />
    </View>
  );
}
