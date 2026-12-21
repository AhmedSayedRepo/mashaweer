import { Body, Button, InfoRow, Panel, Screen, StatusNote, Title, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, minutesAgoAr } from '@mashaweer/shared';
import { View } from 'react-native';
import type { TrackedOrder } from '../lib/track';
import { MapKey, TrackMap } from './maps';

type Props = {
  order: TrackedOrder | null | undefined;
  failed: boolean;
  onBack: () => void;
  onCallCourier: () => void;
};

export function TrackOrder({ order, failed, onBack, onCallCourier }: Props) {
  const sign = { title: 'مشاوير', sub: 'متابعة الأوردر', action: { label: 'رجوع', onPress: onBack } };
  if (order === undefined) {
    return (
      <Screen sign={sign}>
        <Body muted>{failed ? 'مش قادرين نوصل للسيرفر. اتأكد من النت.' : 'بنحمّل الخريطة…'}</Body>
      </Screen>
    );
  }
  if (order === null || order.shop_lat == null || order.shop_lng == null) {
    return (
      <Screen sign={sign}>
        <StatusNote tone="danger" title="الأوردر ده مش موجود" />
      </Screen>
    );
  }
  const live = order.status === 'accepted' || order.status === 'picked_up';
  const courier = order.courier_lat != null && order.courier_lng != null ? { lat: order.courier_lat, lng: order.courier_lng } : null;
  const dropoff = order.dropoff_lat != null && order.dropoff_lng != null ? { lat: order.dropoff_lat, lng: order.dropoff_lng } : null;
  // Without a pin the order sits on the shop's own point: don't draw a customer pin on top of the shop.
  const samePlace = dropoff && Math.abs(dropoff.lat - order.shop_lat) < 1e-6 && Math.abs(dropoff.lng - order.shop_lng) < 1e-6;

  return (
    <Screen sign={sign}>
      <View style={{ gap: space[1] }}>
        <Title>{ORDER_STATUS_AR[order.status]}</Title>
        <Body muted>{order.dropoff_address}</Body>
      </View>

      <TrackMap shop={{ lat: order.shop_lat, lng: order.shop_lng }} dropoff={samePlace ? null : dropoff} courier={live ? courier : null} />
      <MapKey
        items={[
          ['shop', 'المحل'],
          ...(samePlace ? [] : ([['customer', 'العميل']] as const)),
          ...(live && courier ? ([['courier', 'الطيار']] as const) : []),
        ]}
      />

      {live && !courier ? (
        <StatusNote tone="warning" title="الطيار لسه مابعتش مكانه">
          أول ما التطبيق عنده يبعت المكان هيظهر هنا.
        </StatusNote>
      ) : null}
      {live && order.courier_seen_at ? <Body muted>آخر مكان للطيار {minutesAgoAr(order.courier_seen_at)}</Body> : null}
      {order.status === 'requested' ? <Body muted>مستنيين طيار يقبل الأوردر.</Body> : null}
      {samePlace ? <Body muted>مفيش دبوس لمكان العميل، فالطيار ماشي بالعنوان.</Body> : null}

      {order.courier_name || order.courier_phone ? (
        <Panel title="الطيار">
          <InfoRow label="الاسم">{order.courier_name || 'بدون اسم'}</InfoRow>
          {order.courier_plate ? <InfoRow label="اللوحة">{order.courier_plate}</InfoRow> : null}
          {live && order.courier_phone ? <Button variant="secondary" title="اتصل بالطيار" onPress={onCallCourier} /> : null}
        </Panel>
      ) : null}
    </Screen>
  );
}
