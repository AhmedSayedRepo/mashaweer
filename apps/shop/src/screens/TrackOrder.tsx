import { Action, Actions, Body, Columns, OrderSteps, Panel, Plate, Screen, StatusNote, Title, useWide, colors, font, fontSize, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, minutesAgoAr, tr } from '@mashaweer/shared';
import { StyleSheet, Text, View } from 'react-native';
import { etaLines } from '../lib/eta';
import type { TrackedOrder } from '../lib/track';
import { CourierStars } from './CourierStars';
import { TrackMap, useTrail } from './maps';

type Props = {
  order: TrackedOrder | null | undefined;
  failed: boolean;
  onBack: () => void;
  onCallCourier: () => void;
};

const LINE = {
  requested: tr('مستنيين طيار يقبل الأوردر.'),
  accepted: tr('الطيار رايح المحل يستلم الأوردر.'),
  picked_up: tr('الطيار استلم الأوردر وفي الطريق للعميل.'),
  delivered: tr('الأوردر اتسلّم.'),
  cancelled: tr('الأوردر اتلغى.'),
} as const;

export function TrackOrder({ order, failed, onBack, onCallCourier }: Props) {
  const live = order?.status === 'accepted' || order?.status === 'picked_up';
  const courier = order && order.courier_lat != null && order.courier_lng != null ? { lat: order.courier_lat, lng: order.courier_lng } : null;
  const trail = useTrail(live ? courier : null);
  const wide = useWide();
  const sign = { title: tr('متابعة الأوردر'), onBack };

  if (order === undefined) {
    return (
      <Screen sign={sign}>
        <Body muted>{failed ? tr('مش قادرين نوصل للسيرفر. اتأكد من النت.') : tr('بنحمّل الخريطة…')}</Body>
      </Screen>
    );
  }
  if (order === null || order.shop_lat == null || order.shop_lng == null) {
    return (
      <Screen sign={sign}>
        <StatusNote tone="danger" title={tr('الأوردر ده مش موجود')} />
      </Screen>
    );
  }
  const dropoff = order.dropoff_lat != null && order.dropoff_lng != null ? { lat: order.dropoff_lat, lng: order.dropoff_lng } : null;
  // Without a pin the order sits on the shop's own point: don't draw a customer pin on top of the shop.
  const samePlace = dropoff && Math.abs(dropoff.lat - order.shop_lat) < 1e-6 && Math.abs(dropoff.lng - order.shop_lng) < 1e-6;

  const step = order.status === 'accepted' ? 0 : order.status === 'picked_up' ? 1 : order.status === 'delivered' ? 2 : null;

  const status = (
    <>
      {step === null ? null : <OrderSteps step={step} />}
      <View style={{ gap: space[1] }}>
        <Title>{ORDER_STATUS_AR[order.status]}</Title>
        <Body muted>{LINE[order.status]}</Body>
        {etaLines(order).map((line) => (
          <Text key={line} style={styles.eta}>
            {line}
          </Text>
        ))}
        {order.eta ? <Text style={styles.meta}>{order.eta.traffic ? tr('وقت تقريبي حسب الطريق والزحمة.') : tr('وقت تقريبي، وبيتغيّر مع حركة الطيار.')}</Text> : null}
      </View>
    </>
  );
  const road = (
    <TrackMap
      shop={{ lat: order.shop_lat, lng: order.shop_lng }}
      dropoff={samePlace ? null : dropoff}
      courier={live ? courier : null}
      trail={trail}
    />
  );
  const details = (
    <>
      {live && !courier ? (
        <StatusNote tone="warning" title={tr('الطيار لسه مابعتش مكانه')}>{tr('أول ما التطبيق عنده يبعت المكان هيظهر هنا.')}</StatusNote>
      ) : null}
      {samePlace ? <Body muted>{tr('مفيش دبوس لمكان العميل، فالطيار ماشي بالعنوان.')}</Body> : null}

      {order.courier_name || order.courier_phone ? (
        <Panel title={order.courier_name || tr('الطيار')} aside={order.courier_plate ? <Plate value={order.courier_plate} /> : null}>
          {live && order.courier_seen_at ? <Text style={styles.meta}>{tr('آخر مكان {0}', minutesAgoAr(order.courier_seen_at))}</Text> : null}
          <CourierStars rating={order.courier_rating} />
          {live && order.courier_phone ? (
            <Actions>
              <Action icon="phone-outline" label={tr('اتصل بالطيار')} onPress={onCallCourier} />
            </Actions>
          ) : null}
        </Panel>
      ) : null}
      <Panel title={tr('التوصيل لـ')}>
        <Text style={styles.address}>{order.dropoff_address}</Text>
      </Panel>
    </>
  );
  return (
    <Screen width={1180} sign={sign}>
      {wide ? (
        <Columns firstWidth={380} first={<>{status}{details}</>} second={road} />
      ) : (
        <>
          {status}
          {road}
          {details}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  eta: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.accent },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  address: { fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 26, color: colors.ink },
});
