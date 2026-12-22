import { Body, ErrorText, Icon, Panel, Receipt, Screen, colors, font, fontSize, formatDate, logged, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, cairoTimeAr, formatEgp, groupOrdersByDay, monthAr, relativeDayAr } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ShopMonth } from '../lib/history';
import type { ShopOrder } from '../lib/orders';

type Props = {
  orders: ShopOrder[] | null;
  months: ShopMonth[];
  failed: boolean;
  error: string;
  onRate: (id: string, stars: number) => void;
  onComplain: (o: ShopOrder) => void;
  onRefresh?: () => unknown;
  today?: string;
};

export function OrderHistory({ orders, months, failed, error, onRate, onComplain, onRefresh, today }: Props) {
  const days = orders ? groupOrdersByDay(orders) : [];
  return (
    <Screen tabbed sign={{ title: 'الأوردرات' }} onRefresh={onRefresh}>
      <Body muted>الأوردرات اللي اتسلّمت أو اتلغت، يوم بيوم. الشغالة دلوقتي في الرئيسية.</Body>
      <ErrorText>{error}</ErrorText>
      {months.length ? (
        <Panel title="إجمالي كل شهر">
          {months.map((m, i) => (
            <View key={m.month} testID={`month-${m.month}`} style={i > 0 && styles.row}>
              <Text style={styles.address}>{monthAr(m.month)}</Text>
              <View style={styles.totals}>
                <Total label="اتسلّم" value={String(m.delivered)} />
                <Total label="اتلغى" value={String(m.cancelled)} />
                <Total label="رسوم التوصيل" value={formatEgp(m.fees_egp)} />
                {Number(m.collected_egp) > 0 ? <Total label="الطيارين حصّلوا" value={formatEgp(m.collected_egp)} /> : null}
              </View>
            </View>
          ))}
        </Panel>
      ) : null}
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
              {o.has_receipt ? (
                <Receipt orderId={o.id}>
                  {(open) => (
                    <Pressable testID={`receipt-${o.id}`} accessibilityRole="button" onPress={logged('صورة الريسيت', open)} hitSlop={8} style={styles.receipt}>
                      <Icon name="receipt" size={18} />
                      <Text style={styles.complainText}>صورة الريسيت</Text>
                    </Pressable>
                  )}
                </Receipt>
              ) : null}
              {o.courier_name || o.my_rating ? (
                <View style={styles.after}>
                  {o.status === 'delivered' ? <Stars id={o.id} value={o.my_rating ?? 0} onRate={(n) => onRate(o.id, n)} /> : <View />}
                  <Pressable testID={`complain-${o.id}`} accessibilityRole="button" onPress={logged('شكوى', () => onComplain(o))} hitSlop={8} style={styles.complain}>
                    <Text style={styles.complainText}>عندك شكوى؟</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}
        </Panel>
      ))}
      {orders && orders.length >= 200 ? <Body muted>ده آخر 200 أوردر بس.</Body> : null}
    </Screen>
  );
}

/** Rates the courier who delivered the order: one tap, and another tap changes it. */
function Stars({ id, value, onRate }: { id: string; value: number; onRate: (stars: number) => void }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          testID={`star-${n}-${id}`}
          accessibilityRole="button"
          accessibilityLabel={`قيّم الطيار ${n} من 5`}
          aria-selected={n <= value}
          onPress={logged(`تقييم ${n}`, () => onRate(n))}
          style={styles.star}
        >
          <Icon name={n <= value ? 'star' : 'star-outline'} size={24} color={n <= value ? colors.warning : colors.lineStrong} />
        </Pressable>
      ))}
    </View>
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
  after: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stars: { flexDirection: 'row' },
  star: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 44, alignSelf: 'flex-start' },
  complain: { minHeight: 44, justifyContent: 'center' },
  complainText: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.sign },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
