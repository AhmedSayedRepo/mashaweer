import { Body, Button, InfoRow, Panel, colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, formatEgp, minutesAgoAr, toLocalEgyptPhone } from '@mashaweer/shared';
import { StyleSheet, Text, View } from 'react-native';
import type { ShopOrder } from '../lib/orders';

const TONE = {
  requested: { fg: colors.warning, bg: colors.warningBg },
  accepted: { fg: colors.sign, bg: colors.signTint },
  picked_up: { fg: colors.sign, bg: colors.signTint },
  delivered: { fg: colors.success, bg: colors.successBg },
  cancelled: { fg: colors.muted, bg: colors.ground },
} as const;

type Props = {
  order: ShopOrder;
  busy: boolean;
  onCancel: () => void;
  onCallCourier: () => void;
  onTrack: () => void;
  onShare: () => void;
  sharing?: boolean;
};

export function ShopOrderCard({ order, busy, onCancel, onCallCourier, onTrack, onShare, sharing }: Props) {
  const tone = TONE[order.status];
  const live = order.status === 'accepted' || order.status === 'picked_up';
  return (
    <Panel>
      <View style={styles.top}>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <Text testID={`order-status-${order.id}`} style={[styles.badgeText, { color: tone.fg }]}>
            {ORDER_STATUS_AR[order.status]}
          </Text>
        </View>
        <Body muted>{minutesAgoAr(order.requested_at)}</Body>
      </View>
      <Text style={styles.address}>{order.dropoff_address}</Text>
      {order.customer_name || order.customer_phone ? (
        <InfoRow label="العميل">
          {[order.customer_name, order.customer_phone && toLocalEgyptPhone(order.customer_phone)].filter(Boolean).join(' · ')}
        </InfoRow>
      ) : null}
      <InfoRow label="التوصيل">{formatEgp(order.delivery_fee_egp)}</InfoRow>

      {order.courier_name || order.courier_phone ? (
        <InfoRow label="الطيار">
          {[order.courier_name || 'بدون اسم', order.courier_plate].filter(Boolean).join(' · ')}
        </InfoRow>
      ) : null}
      {live && order.courier_seen_at ? <Body muted>آخر مكان للطيار {minutesAgoAr(order.courier_seen_at)}</Body> : null}

      {live ? (
        <View style={styles.row}>
          {order.courier_phone ? (
            <View style={styles.flex}>
              <Button variant="secondary" title="اتصل بالطيار" onPress={onCallCourier} />
            </View>
          ) : null}
          <View style={styles.flex}>
            <Button testID={`track-${order.id}`} variant="secondary" title="الطيار فين؟" onPress={onTrack} />
          </View>
        </View>
      ) : null}
      {order.status === 'requested' ? <Button variant="secondary" title="شوف على الخريطة" onPress={onTrack} /> : null}
      {order.customer_phone ? (
        <Button testID={`share-${order.id}`} variant="secondary" title="ابعت لينك التتبع للعميل (واتساب)" onPress={onShare} loading={sharing} />
      ) : null}
      {order.status === 'requested' || order.status === 'accepted' ? (
        <Button variant="quiet" title="إلغاء الأوردر" onPress={onCancel} loading={busy} />
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  badge: { borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1] },
  badgeText: { fontFamily: font.semibold, fontSize: fontSize.sm },
  address: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
});
