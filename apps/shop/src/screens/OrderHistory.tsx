import { Body, Button, ErrorText, Figures, Grid, Icon, Panel, Pill, Screen, SectionTitle, colors, glass, useShell, font, fontSize, formatDate, logged, radius, space } from '@mashaweer/mobile';
import { ORDER_STATUS_AR, cairoTimeAr, deliveryMinutes, durationAr, formatEgp, groupOrdersByDay, monthAr, isTransfer, relativeDayAr, toLocalEgyptPhone, tr, currentLang } from '@mashaweer/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ShopCashRow } from '../lib/cash';
import type { ShopMonth } from '../lib/history';
import type { ShopOrder } from '../lib/orders';
import { CourierStars } from './CourierStars';
import { ReceiptLink } from './ReceiptLink';

/** The part of the history that a tapped figure counted. */
export type Only = { day: string } | { month: string } | { phone: string };

type Props = {
  /** Null or left out: the whole history. */
  only?: Only | null;
  onOnly?: (only: Only | null) => void;
  orders: ShopOrder[] | null;
  months: ShopMonth[];
  failed: boolean;
  error: string;
  /** The money of each order, by order; an order from before this was followed has none. */
  cash: Record<string, ShopCashRow>;
  onCash: () => void;
  onRate: (id: string, stars: number) => void;
  onComplain: (o: ShopOrder) => void;
  onRefresh?: () => unknown;
  today?: string;
};

export function OrderHistory({ orders, months, failed, error, cash, onCash, onRate, onComplain, onRefresh, today, only, onOnly }: Props) {
  const mine = only && 'phone' in only ? orders?.filter((o) => o.customer_phone && toLocalEgyptPhone(o.customer_phone) === toLocalEgyptPhone(only.phone)) : orders;
  const all = mine ? groupOrdersByDay(mine) : [];
  const days = !only || 'phone' in only ? all : all.filter((d) => ('day' in only ? d.day === only.day : d.day.slice(0, 7) === only.month.slice(0, 7)));
  const title = !only
    ? ''
    : 'day' in only
      ? tr('أوردرات {0}', relativeDayAr(only.day, today) ?? formatDate(only.day))
      : 'month' in only
        ? tr('أوردرات {0}', monthAr(only.month))
        : tr('أوردرات {0}', toLocalEgyptPhone(only.phone));
  // On a computer each month and each order stands in its own card, side by side.
  const shell = useShell();
  const order = (o: ShopOrder) => (
    <View key={o.id} style={[styles.order, shell ? styles.box : styles.row]} testID={`history-${o.id}`}>
      <View style={styles.rowHead}>
        <Pill label={ORDER_STATUS_AR[o.status]} tone={o.status === 'cancelled' ? 'neutral' : 'success'} />
        <Text style={[styles.meta, { flex: 1 }]}>{cairoTimeAr((o.status === 'delivered' ? o.delivered_at : o.cancelled_at) ?? o.requested_at)}</Text>
        {o.status === 'delivered' ? <Text style={styles.fee}>{tr('توصيل {0}', formatEgp(o.delivery_fee_egp))}</Text> : null}
      </View>
      <Text style={styles.address} numberOfLines={2}>
        {o.dropoff_address}
      </Text>
      {o.courier_name ? (
        <View style={styles.courier}>
          <Icon name="moped" size={18} />
          <Text style={styles.courierName}>{o.courier_name}</Text>
        </View>
      ) : null}
      <Took order={o} />
      <CourierStars rating={o.courier_rating} />
      {cash[o.id] ? <CashLine row={cash[o.id]!} onPress={onCash} /> : null}
      {o.has_receipt ? <ReceiptLink orderId={o.id} /> : null}
      {o.courier_name || o.my_rating ? (
        <View style={styles.after}>
          {o.status === 'delivered' ? <Stars id={o.id} value={o.my_rating ?? 0} onRate={(n) => onRate(o.id, n)} /> : <View />}
          <Pressable testID={`complain-${o.id}`} accessibilityRole="button" onPress={logged('شكوى', () => onComplain(o))} hitSlop={8} style={styles.complain}>
            <Text style={styles.complainText}>{tr('عندك شكوى؟')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
  const month = (m: ShopMonth, i: number) => (
    <Pressable
      key={m.month}
      testID={`month-${m.month}`}
      accessibilityRole="button"
      onPress={logged('أوردرات الشهر', () => onOnly?.({ month: m.month }))}
      style={({ pressed }) => [styles.month, i > 0 && styles.row, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.monthHead}>
        <Text style={[styles.address, { flex: 1 }]}>{monthAr(m.month)}</Text>
        <Icon name={currentLang() === 'en' ? 'chevron-right' : 'chevron-left'} size={22} color={colors.lineStrong} />
      </View>
      <Totals delivered={m.delivered} cancelled={m.cancelled} fees={m.fees_egp} collected={Number(m.collected_egp)} />
    </Pressable>
  );
  return (
    <Screen tabbed sign={{ title: tr('الأوردرات') }} onRefresh={onRefresh}>
      <Body muted>{tr('الأوردرات اللي اتسلّمت أو اتلغت، يوم بيوم. الشغالة دلوقتي في الرئيسية.')}</Body>
      <ErrorText>{error}</ErrorText>
      {only ? (
        <Panel title={title}>
          {orders && days.length === 0 ? <Body muted>{tr('مفيش أوردرات خلصت هنا.')}</Body> : null}
          {orders && orders.length >= 200 ? <Body muted>{tr('من آخر 200 أوردر بس.')}</Body> : null}
          <Button testID="history-all" variant="secondary" title={tr('اعرض كل الأوردرات')} onPress={() => onOnly?.(null)} />
        </Panel>
      ) : null}
      {!only && months.length ? (
        shell ? (
          <>
            <SectionTitle>{tr('إجمالي كل شهر')}</SectionTitle>
            <Grid min={320} fill>
              {months.map((m) => (
                <Panel key={m.month}>{month(m, 0)}</Panel>
              ))}
            </Grid>
          </>
        ) : (
          <Panel title={tr('إجمالي كل شهر')}>{months.map(month)}</Panel>
        )
      ) : null}
      {orders === null ? <Body muted>{failed ? tr('مش قادرين نوصل للسيرفر. اتأكد من النت.') : tr('بنحمّل…')}</Body> : null}
      {!only && orders && days.length === 0 ? <Body muted>{tr('لسه مفيش أوردرات خلصت.')}</Body> : null}
      {days.map((d) =>
        shell ? (
          <View key={d.day} style={{ gap: space[3] }}>
            <SectionTitle>{relativeDayAr(d.day, today) ?? formatDate(d.day)}</SectionTitle>
            <Totals delivered={d.delivered} cancelled={d.cancelled} fees={d.fees} collected={d.collected} />
            <Grid min={340}>{d.orders.map(order)}</Grid>
          </View>
        ) : (
          <Panel key={d.day} title={relativeDayAr(d.day, today) ?? formatDate(d.day)}>
            <Totals delivered={d.delivered} cancelled={d.cancelled} fees={d.fees} collected={d.collected} />
            {d.orders.map(order)}
          </Panel>
        ),
      )}
      {!only && orders && orders.length >= 200 ? <Body muted>{tr('ده آخر 200 أوردر بس.')}</Body> : null}
    </Screen>
  );
}

/** How long a delivered order took. */
function Took({ order }: { order: ShopOrder }) {
  const minutes = deliveryMinutes(order);
  if (minutes === null) return null;
  return (
    <View style={styles.took}>
      <Icon name="clock-outline" size={20} color={colors.heading} />
      <Text testID={`took-${order.id}`} style={styles.tookText}>{tr('التوصيل خد {0}', durationAr(minutes))}</Text>
    </View>
  );
}

/** Where the money of a delivered order is; what is still out opens the screen that confirms it. */
function CashLine({ row, onPress }: { row: ShopCashRow; onPress: () => void }) {
  if (row.received_at)
    return (
      <View style={[styles.cash, styles.cashIn]}>
        <Icon name="check-circle" size={18} color={colors.success} />
        <Text testID={`cash-line-${row.order_id}`} style={[styles.cashText, { color: colors.success }]}>{tr('استلمت الفلوس: {0}', formatEgp(row.amount_egp))}</Text>
      </View>
    );
  return (
    <Pressable testID={`cash-line-${row.order_id}`} accessibilityRole="button" onPress={logged('الفلوس مع الطيار', onPress)} hitSlop={8} style={[styles.cash, styles.cashOut]}>
      <Icon name="cash-clock" size={20} color={colors.warning} />
      <Text style={styles.cashText}>
        {isTransfer(row.transfer_state) ? tr('تحويل مستني تأكيد') : tr('الفلوس مع الطيار')}: {formatEgp(row.amount_egp)}
      </Text>
    </Pressable>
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
          accessibilityLabel={tr('قيّم الطيار {0} من 5', n)}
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

/** A day's or a month's numbers, side by side. */
function Totals({ delivered, cancelled, fees, collected }: { delivered: number; cancelled: number; fees: number; collected: number }) {
  return (
    <Figures
      items={[
        { label: tr('اتسلّم'), value: String(delivered) },
        { label: tr('اتلغى'), value: String(cancelled) },
        { label: tr('رسوم التوصيل'), value: formatEgp(fees) },
        ...(collected > 0 ? [{ label: tr('اتحصّل'), value: formatEgp(collected) }] : []),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  month: { gap: space[2] },
  monthHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  box: { ...glass.card, padding: space[4], flexGrow: 1 },
  row: { paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.line },
  order: { gap: space[2] },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  fee: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.ink, fontVariant: ['tabular-nums'] },
  address: { fontFamily: font.semibold, fontSize: fontSize.lg, lineHeight: 25, color: colors.ink },
  courier: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  courierName: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.inkSoft },
  took: { flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2], backgroundColor: colors.signTint },
  tookText: { flexShrink: 1, fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.heading },
  after: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stars: { flexDirection: 'row' },
  star: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  complain: { minHeight: 44, justifyContent: 'center' },
  complainText: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.accent },
  cash: { flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[1] },
  cashOut: { minHeight: 44, backgroundColor: colors.warningBg },
  cashIn: { backgroundColor: colors.successBg },
  cashText: { flexShrink: 1, fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.warning },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
});
