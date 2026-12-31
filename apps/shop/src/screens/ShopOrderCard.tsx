import { Action, Actions, Icon, Label, Money, OrderSteps, Seal, SlaBar, slaInk, slaTint, colors, font, fontSize, radius, space, shadow, glass, useCardGrow, useWide } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, formatEgp, minutesAgoAr, toLocalEgyptPhone, type Sla, tr } from '@mashaweer/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { etaLines } from '../lib/eta';
import type { ShopOrder } from '../lib/orders';
import { CourierStars } from './CourierStars';
import { ReceiptLink } from './ReceiptLink';

/** The status lettering, by state. The card itself is coloured by the time left. */
const BAND = {
  requested: colors.warning,
  accepted: colors.heading,
  picked_up: colors.heading,
  delivered: colors.success,
  cancelled: colors.muted,
} as const;

type Props = {
  order: ShopOrder;
  busy: boolean;
  onCancel: () => void;
  onCallCourier: () => void;
  onTrack: () => void;
  /** Left out while nothing goes to customers. */
  onShare?: () => void;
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
  const wide = useWide();
  const grow = useCardGrow();
  // Taken by a courier while the shop was watching: a tick for a moment.
  const [was, setWas] = useState(order.status);
  const [justTaken, setJustTaken] = useState(false);
  if (was !== order.status) {
    setWas(order.status);
    setJustTaken(was === 'requested' && order.status === 'accepted');
  }
  useEffect(() => {
    if (!justTaken) return;
    const timer = setTimeout(() => setJustTaken(false), 2000);
    return () => clearTimeout(timer);
  }, [justTaken]);
  return (
    <View style={[styles.card, grow, slaTint(sla)]}>
      <Pressable onPress={onTrack} style={styles.head}>
        <View style={{ flex: 1 }}>
          <Label testID={`order-status-${order.id}`} style={[styles.status, { color: fg }]}>
            {unserved ? tr('مفيش طيار متاح دلوقتي') : ORDER_STATUS_AR[order.status]}
          </Label>
          <Text style={styles.meta}>{tr('اتطلب {0}', minutesAgoAr(order.requested_at))}</Text>
        </View>
        <Money>{formatEgp(order.delivery_fee_egp)}</Money>
      </Pressable>
      <View testID={`sla-${order.id}`} style={styles.sla}>
        <SlaBar sla={sla} />
        <View style={styles.slaLine}>
          <Text style={[styles.slaTime, { color: slaInk(sla) }]}>{sla.text}</Text>
          <Text style={styles.meta}>{sla.of}</Text>
        </View>
      </View>
      {live ? (
        <View style={styles.steps}>
          <OrderSteps step={order.status === 'picked_up' ? 1 : 0} />
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={tr('افتح الخريطة')} onPress={onTrack} style={({ pressed }) => [styles.body, pressed && { backgroundColor: colors.well }]}>
        <Text style={styles.address} numberOfLines={2}>
          {order.dropoff_address}
        </Text>
        {customer ? <Text style={styles.meta}>{customer}</Text> : null}
        {order.courier_name || order.courier_phone ? (
          <View style={styles.courier}>
            {justTaken ? <Seal icon="moped" tick /> : <Icon name="moped" size={18} color={colors.accent} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.courierText} numberOfLines={1}>
                {[order.courier_name || tr('الطيار'), order.courier_plate].filter(Boolean).join(' · ')}
                {live && order.courier_seen_at ? <Text style={styles.meta}>{' ' + tr('· آخر مكان {0}', minutesAgoAr(order.courier_seen_at))}</Text> : null}
              </Text>
              {/* A computer may not dial: the number is there to read. */}
              {wide && live && order.courier_phone ? <Text style={styles.meta}>{toLocalEgyptPhone(order.courier_phone)}</Text> : null}
              <CourierStars rating={order.courier_rating} />
            </View>
          </View>
        ) : unserved ? (
          <Text testID={`unserved-${order.id}`} style={styles.meta}>{tr('أول طيار متاح هيشوفه. مستعجل؟ كلّم الإدارة.')}</Text>
        ) : order.status === 'requested' ? (
          <View style={styles.waiting}>
            <Seal icon="moped" waiting />
            <Text style={styles.courierText}>{tr('مستنيين طيار يقبل…')}</Text>
          </View>
        ) : null}
        {etaLines(order).map((line) => (
          <View key={line} style={styles.eta}>
            <Icon name="clock-outline" size={18} color={colors.accent} />
            <Text testID={`eta-${order.id}`} style={styles.etaText}>
              {line}
            </Text>
          </View>
        ))}
        {order.delivery_code ? (
          <View style={styles.codeRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.codeLabel}>{tr('كود التسليم')}</Text>
              <Text style={styles.meta}>{tr('بيوصل للعميل مع اللينك')}</Text>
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
      <View style={[styles.actions, grow ? styles.actionsLow : null]}>
        <Actions>
          <Action testID={`track-${order.id}`} icon="map-marker-radius-outline" label={live ? tr('الطيار فين؟') : tr('الخريطة')} onPress={onTrack} />
          {live && order.courier_phone ? <Action icon="phone-outline" label={tr('اتصل بالطيار')} onPress={onCallCourier} /> : null}
          {onShare && order.customer_phone ? (
            <Action testID={`share-${order.id}`} icon="whatsapp" label={tr('لينك للعميل')} tone="success" onPress={onShare} loading={sharing} />
          ) : null}
          {cancellable ? <Action icon="close" label={tr('إلغاء')} tone="danger" onPress={onCancel} loading={busy} /> : null}
        </Actions>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...glass.card, overflow: 'hidden' },
  body: { padding: space[4], gap: space[2] },
  sla: { paddingHorizontal: space[4], gap: space[1] },
  steps: { paddingHorizontal: space[4], paddingTop: space[2] },
  // Room for the rings, which spread to twice the seal.
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space[5], backgroundColor: colors.signTint, borderRadius: radius.md, paddingHorizontal: space[5], paddingVertical: space[4] },
  slaLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  slaTime: { fontFamily: font.bold, fontSize: fontSize.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  status: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: fontSize.lg, lineHeight: 26 },
  address: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink, lineHeight: 26 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: colors.well, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  codeLabel: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  code: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.ink, letterSpacing: 3, fontVariant: ['tabular-nums'] },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  courier: { flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.signTint, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  eta: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3] },
  etaText: { flex: 1, fontFamily: font.semibold, fontSize: fontSize.md, color: colors.accent },
  courierText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  receipt: { paddingHorizontal: space[4], paddingBottom: space[2] },
  // In a row of cards the buttons line up at the bottom.
  actionsLow: { marginTop: 'auto' },
  actions: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space[3], paddingHorizontal: space[2] },
});
