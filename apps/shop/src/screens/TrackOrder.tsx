import { Action, Actions, Body, Icon, Screen, StatusNote, Title, colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, minutesAgoAr } from '@mashaweer/shared';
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
  requested: 'مستنيين طيار يقبل الأوردر.',
  accepted: 'الطيار رايح المحل يستلم الأوردر.',
  picked_up: 'الطيار استلم الأوردر وفي الطريق للعميل.',
  delivered: 'الأوردر اتسلّم.',
  cancelled: 'الأوردر اتلغى.',
} as const;

export function TrackOrder({ order, failed, onBack, onCallCourier }: Props) {
  const live = order?.status === 'accepted' || order?.status === 'picked_up';
  const courier = order && order.courier_lat != null && order.courier_lng != null ? { lat: order.courier_lat, lng: order.courier_lng } : null;
  const trail = useTrail(live ? courier : null);
  const sign = { title: 'متابعة الأوردر', onBack };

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
  const dropoff = order.dropoff_lat != null && order.dropoff_lng != null ? { lat: order.dropoff_lat, lng: order.dropoff_lng } : null;
  // Without a pin the order sits on the shop's own point: don't draw a customer pin on top of the shop.
  const samePlace = dropoff && Math.abs(dropoff.lat - order.shop_lat) < 1e-6 && Math.abs(dropoff.lng - order.shop_lng) < 1e-6;

  return (
    <Screen sign={sign}>
      <View style={{ gap: space[1] }}>
        <Title>{ORDER_STATUS_AR[order.status]}</Title>
        <Body muted>{LINE[order.status]}</Body>
        {etaLines(order).map((line) => (
          <Text key={line} style={styles.eta}>
            {line}
          </Text>
        ))}
        {order.eta ? <Text style={styles.meta}>{order.eta.traffic ? 'وقت تقريبي حسب الطريق والزحمة.' : 'وقت تقريبي، وبيتغيّر مع حركة الطيار.'}</Text> : null}
      </View>

      <TrackMap
        shop={{ lat: order.shop_lat, lng: order.shop_lng }}
        dropoff={samePlace ? null : dropoff}
        courier={live ? courier : null}
        trail={trail}
      />

      {live && !courier ? (
        <StatusNote tone="warning" title="الطيار لسه مابعتش مكانه">
          أول ما التطبيق عنده يبعت المكان هيظهر هنا.
        </StatusNote>
      ) : null}
      {samePlace ? <Body muted>مفيش دبوس لمكان العميل، فالطيار ماشي بالعنوان.</Body> : null}

      {order.courier_name || order.courier_phone ? (
        <View style={styles.courier}>
          <View style={styles.courierHead}>
            <View style={styles.avatar}>
              <Icon name="moped" color={colors.onSign} size={24} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name}>{order.courier_name || 'الطيار'}</Text>
              <Text style={styles.meta}>
                {[order.courier_plate, live && order.courier_seen_at ? `آخر مكان ${minutesAgoAr(order.courier_seen_at)}` : null].filter(Boolean).join(' · ')}
              </Text>
              <CourierStars rating={order.courier_rating} />
            </View>
          </View>
          {live && order.courier_phone ? (
            <Actions>
              <Action icon="phone-outline" label="اتصل بالطيار" onPress={onCallCourier} />
            </Actions>
          ) : null}
        </View>
      ) : null}
      <Text style={styles.address}>
        <Text style={styles.meta}>التوصيل لـ </Text>
        {order.dropoff_address}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  eta: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.sign },
  courier: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space[4], gap: space[3] },
  courierHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.sign, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  address: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
});
