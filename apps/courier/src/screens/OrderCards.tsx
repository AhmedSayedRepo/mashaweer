import { Action, Actions, Body, Button, InfoRow, Panel, StatusNote, colors, font, fontSize, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, formatDistanceAr, formatEgp, minutesAgoAr, toLocalEgyptPhone } from '@mashaweer/shared';
import { StyleSheet, Text, View } from 'react-native';
import type { BoardOrder } from '../lib/board';

/** One open order in the zone: where to pick up, how far, what it pays. */
export function OpenOrderCard({ order, onAccept, busy }: { order: BoardOrder; onAccept: () => void; busy: boolean }) {
  const distance = formatDistanceAr(order.distance_m);
  return (
    <Panel>
      <View style={styles.top}>
        <Text style={styles.shop}>{order.shop_name}</Text>
        <Text style={styles.fee}>{formatEgp(order.delivery_fee_egp)}</Text>
      </View>
      <Body muted>
        {distance ? `على بعد ${distance} · ` : ''}
        {minutesAgoAr(order.requested_at)}
      </Body>
      <InfoRow label="التوصيل لـ">{order.dropoff_address}</InfoRow>
      {Number(order.order_value_egp) > 0 ? <InfoRow label="تحصّل من العميل">{formatEgp(order.order_value_egp)}</InfoRow> : null}
      {order.note ? <InfoRow label="ملاحظة">{order.note}</InfoRow> : null}
      <Button testID={`accept-${order.id}`} icon="check" title="اقبل الأوردر" onPress={onAccept} loading={busy} />
    </Panel>
  );
}

type ActiveProps = {
  order: BoardOrder;
  busy: boolean;
  onAdvance: () => void;
  onCallShop: () => void;
  onCallCustomer: () => void;
  onDirectionsShop: () => void;
  onDirectionsCustomer: () => void;
};

/** The order the courier is carrying, with the one next step as the main button. */
export function ActiveOrderCard({ order, busy, onAdvance, onCallShop, onCallCustomer, onDirectionsShop, onDirectionsCustomer }: ActiveProps) {
  const pickingUp = order.status === 'accepted';
  return (
    <View style={{ gap: space[3] }}>
      <StatusNote tone="info" title={ORDER_STATUS_AR[order.status]}>
        {pickingUp ? `روح ${order.shop_name} واستلم الأوردر.` : 'وصّل الأوردر للعميل.'}
      </StatusNote>

      <Panel title={pickingUp ? '1. الاستلام من المحل' : 'المحل'}>
        <Text style={styles.shop}>{order.shop_name}</Text>
        {order.shop_address ? <Body muted>{order.shop_address}</Body> : null}
        <Actions>
          {order.shop_phone ? <Action icon="phone-outline" label="اتصل بالمحل" onPress={onCallShop} /> : null}
          {pickingUp ? <Action icon="directions" label="الطريق للمحل" onPress={onDirectionsShop} /> : null}
        </Actions>
      </Panel>

      <Panel title={pickingUp ? '2. التسليم للعميل' : 'التسليم للعميل'}>
        <InfoRow label="العنوان">{order.dropoff_address}</InfoRow>
        {order.customer_name ? <InfoRow label="العميل">{order.customer_name}</InfoRow> : null}
        {order.customer_phone ? <InfoRow label="الموبايل">{toLocalEgyptPhone(order.customer_phone)}</InfoRow> : null}
        {order.note ? <InfoRow label="ملاحظة">{order.note}</InfoRow> : null}
        <InfoRow label="رسوم التوصيل">{formatEgp(order.delivery_fee_egp)}</InfoRow>
        {Number(order.order_value_egp) > 0 ? <InfoRow label="تحصّل من العميل">{formatEgp(order.order_value_egp)}</InfoRow> : null}
        <Actions>
          {order.customer_phone ? <Action icon="phone-outline" label="اتصل بالعميل" onPress={onCallCustomer} /> : null}
          {!pickingUp ? <Action icon="directions" label="الطريق للعميل" onPress={onDirectionsCustomer} /> : null}
        </Actions>
      </Panel>

      <Button
        testID="advance-order"
        title={pickingUp ? 'استلمت الأوردر من المحل' : 'سلّمت الأوردر للعميل'}
        onPress={onAdvance}
        loading={busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] },
  shop: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  fee: { fontFamily: font.heavy, fontSize: fontSize.lg, color: colors.sign },
});
