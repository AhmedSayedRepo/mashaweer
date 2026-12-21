import { Body, Panel, Screen, Title, colors, font, fontSize, formatDate, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, cairoTimeAr, formatEgp, groupOrdersByDay, relativeDayAr } from '@mashaweer/shared';
import { StyleSheet, Text, View } from 'react-native';
import type { ShopOrder } from '../lib/orders';

type Props = { orders: ShopOrder[] | null; failed: boolean; onBack: () => void; today?: string };

export function OrderHistory({ orders, failed, onBack, today }: Props) {
  const days = orders ? groupOrdersByDay(orders) : [];
  return (
    <Screen sign={{ title: 'مشاوير', sub: 'سجل الأوردرات', action: { label: 'رجوع', onPress: onBack } }}>
      <View style={{ gap: space[1] }}>
        <Title>سجل الأوردرات</Title>
        <Body muted>الأوردرات اللي اتسلّمت أو اتلغت، يوم بيوم.</Body>
      </View>
      {orders === null ? <Body muted>{failed ? 'مش قادرين نوصل للسيرفر. اتأكد من النت.' : 'بنحمّل…'}</Body> : null}
      {orders && days.length === 0 ? <Body muted>لسه مفيش أوردرات خلصت.</Body> : null}
      {days.map((d) => (
        <Panel key={d.day} title={relativeDayAr(d.day, today) ?? formatDate(d.day)}>
          <View style={styles.totals}>
            <Total label="اتسلّم" value={String(d.delivered)} />
            <Total label="اتلغى" value={String(d.cancelled)} />
            <Total label="رسوم التوصيل" value={formatEgp(d.fees)} />
            {d.collected > 0 ? <Total label="الطيارين حصّلوا" value={formatEgp(d.collected)} /> : null}
          </View>
          {d.orders.map((o) => (
            <View key={o.id} style={styles.row} testID={`history-${o.id}`}>
              <View style={styles.rowHead}>
                <Text style={[styles.status, o.status === 'cancelled' && { color: colors.muted }]}>{ORDER_STATUS_AR[o.status]}</Text>
                <Text style={styles.meta}>{cairoTimeAr((o.status === 'delivered' ? o.delivered_at : o.cancelled_at) ?? o.requested_at)}</Text>
              </View>
              <Text style={styles.address} numberOfLines={2}>
                {o.dropoff_address}
              </Text>
              <Text style={styles.meta}>
                {[o.courier_name, o.status === 'delivered' ? formatEgp(o.delivery_fee_egp) : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ))}
        </Panel>
      ))}
      {orders && orders.length >= 200 ? <Body muted>ده آخر 200 أوردر بس.</Body> : null}
    </Screen>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.total}>
      <Text style={styles.totalValue}>{value}</Text>
      <Text style={styles.meta}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  total: { gap: 2 },
  totalValue: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  row: { gap: 2, paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.line },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between' },
  status: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.success },
  address: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
