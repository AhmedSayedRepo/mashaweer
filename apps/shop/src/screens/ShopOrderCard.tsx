import { Action, Actions, Icon, Label, Money, SlaBar, slaTint, colors, font, fontSize, radius, space, shadow } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, SLA_COLORS, formatEgp, minutesAgoAr, toLocalEgyptPhone, type Sla } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { etaLines } from '../lib/eta';
import type { ShopOrder } from '../lib/orders';
import { CourierStars } from './CourierStars';
import { ReceiptLink } from './ReceiptLink';

/** The status lettering, by state. The card itself is coloured by the time left. */
const BAND = {
  requested: colors.warning,
  accepted: colors.signDeep,
  picked_up: colors.signDeep,
  delivered: colors.success,
  cancelled: colors.muted,
} as const;

type Props = {
  order: ShopOrder;
  busy: boolean;
  onCancel: () => void;
  onCallCourier: () => void;
  onTrack: () => void;
  onShare: () => void;
  sharing?: boolean;
  /** Where the order stands against the shop's delivery time. */
  sla: Sla;
};

/** One live order: where it goes, who carries it, and the few things the shop can do about it. */
export function ShopOrderCard({ order, busy, onCancel, onCallCourier, onTrack, onShare, sharing, sla }: Props) {
  const live = order.status === 'accepted' || order.status === 'picked_up';
  const customer = [order.customer_name, order.customer_phone && toLocalEgyptPhone(order.customer_phone)].filter(Boolean).join(' · ');
  const unserved = order.status === 'requested' && !!order.unserved;
  const cancellable = order.status === 'requested' || order.status === 'accepted';
  const fg = BAND[order.status];
  return (
    <View style={[styles.card, slaTint(sla)]}>
      <Pressable onPress={onTrack} style={styles.head}>
        <View style={{ flex: 1 }}>
          <Label testID={`order-status-${order.id}`} style={[styles.status, { color: fg }]}>
            {unserved ? 'مفيش طيار متاح دلوقتي' : ORDER_STATUS_AR[order.status]}
          </Label>
          <Text style={styles.meta}>اتطلب {minutesAgoAr(order.requested_at)}</Text>
        </View>
        <Money>{formatEgp(order.delivery_fee_egp)}</Money>
      </Pressable>
      <View testID={`sla-${order.id}`} style={styles.sla}>
        <SlaBar sla={sla} />
        <View style={styles.slaLine}>
          <Text style={[styles.slaTime, { color: SLA_COLORS[sla.state].ink }]}>{sla.text}</Text>
          <Text style={styles.meta}>{sla.of}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="افتح الخريطة" onPress={onTrack} style={({ pressed }) => [styles.body, pressed && { backgroundColor: 'rgba(16, 35, 43, 0.05)' }]}>
        <Text style={styles.address} numberOfLines={2}>
          {order.dropoff_address}
        </Text>
        {customer ? <Text style={styles.meta}>{customer}</Text> : null}
        {order.courier_name || order.courier_phone ? (
          <View style={styles.courier}>
            <Icon name="moped" size={18} color={colors.sign} />
            <View style={{ flex: 1 }}>
              <Text style={styles.courierText} numberOfLines={1}>
                {[order.courier_name || 'الطيار', order.courier_plate].filter(Boolean).join(' · ')}
                {live && order.courier_seen_at ? <Text style={styles.meta}> · آخر مكان {minutesAgoAr(order.courier_seen_at)}</Text> : null}
              </Text>
              <CourierStars rating={order.courier_rating} />
            </View>
          </View>
        ) : unserved ? (
          <Text testID={`unserved-${order.id}`} style={styles.meta}>
            أول طيار متاح هيشوفه. مستعجل؟ كلّم الإدارة.
          </Text>
        ) : order.status === 'requested' ? (
          <Text style={styles.meta}>مستنيين طيار يقبل…</Text>
        ) : null}
        {etaLines(order).map((line) => (
          <View key={line} style={styles.eta}>
            <Icon name="clock-outline" size={18} color={colors.sign} />
            <Text testID={`eta-${order.id}`} style={styles.etaText}>
              {line}
            </Text>
          </View>
        ))}
        {order.delivery_code ? (
          <View style={styles.codeRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.codeLabel}>كود التسليم</Text>
              <Text style={styles.meta}>بيوصل للعميل مع اللينك</Text>
            </View>
            <Text testID={`code-${order.id}`} style={styles.code}>
              {order.delivery_code}
            </Text>
          </View>
        ) : null}
      </Pressable>

      {order.has_receipt ? (
        <View style={styles.receipt}>
          <ReceiptLink orderId={order.id} />
        </View>
      ) : null}
      <View style={styles.actions}>
        <Actions>
          <Action testID={`track-${order.id}`} icon="map-marker-radius-outline" label={live ? 'الطيار فين؟' : 'الخريطة'} onPress={onTrack} />
          {live && order.courier_phone ? <Action icon="phone-outline" label="اتصل بالطيار" onPress={onCallCourier} /> : null}
          {order.customer_phone ? (
            <Action testID={`share-${order.id}`} icon="whatsapp" label="لينك للعميل" tone="success" onPress={onShare} loading={sharing} />
          ) : null}
          {cancellable ? <Action icon="close" label="إلغاء" tone="danger" onPress={onCancel} loading={busy} /> : null}
        </Actions>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', boxShadow: shadow.card },
  body: { padding: space[4], gap: space[2] },
  sla: { paddingHorizontal: space[4], gap: space[1] },
  slaLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  slaTime: { fontFamily: font.bold, fontSize: fontSize.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  status: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 26 },
  address: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink, lineHeight: 26 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: colors.ground, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  codeLabel: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  code: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.ink, letterSpacing: 3, fontVariant: ['tabular-nums'] },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  courier: { flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.signTint, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  eta: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3] },
  etaText: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, color: colors.sign },
  courierText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  receipt: { paddingHorizontal: space[4], paddingBottom: space[2] },
  actions: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space[3], paddingHorizontal: space[2] },
});
