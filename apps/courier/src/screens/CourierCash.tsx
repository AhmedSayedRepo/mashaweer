import { Body, Button, ErrorText, Panel, colors, font, fontSize, space } from '@mashaweer/mobile';
import { formatEgp, groupCash, isTransfer, minutesAgoAr, ordersCountAr, transferStateAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CourierCashRow, CourierCutRow } from '../lib/cash';

type Props = {
  rows: CourierCashRow[];
  /** Deductions for late restaurant orders: added to what the courier hands that restaurant. */
  cuts: CourierCutRow[];
  busy: string | null;
  error: string;
  onTransfer: (orderId: string) => void;
  onCall: (phone: string) => void;
};

/** The shops' money that the courier holds, until each shop confirms that it has it. */
export function CourierCash({ rows, cuts, busy, error, onTransfer, onCall }: Props) {
  // The shop whose orders show, or every shop's after a press on the total.
  const [open, setOpen] = useState<string | null>(null);
  if (!rows.length && !cuts.length) return null;
  // What is handed to a shop: its orders' money, and on top the deductions for late ones.
  type Due = CourierCashRow | (CourierCutRow & { late: true });
  const cash = groupCash<Due>([...rows.filter((r) => !isTransfer(r.transfer_state)), ...cuts.map((c) => ({ ...c, late: true as const }))], (r) => r.shop_id);
  const transfers = rows.filter((r) => isTransfer(r.transfer_state));
  return (
    <Panel title={tr('فلوس المحلات')} tone="warning">
      {cash.length ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => setOpen(open === 'all' ? null : 'all')} style={styles.head}>
            <Text style={styles.name}>{tr('معاك دلوقتي')}</Text>
            <Text testID="cash-total" style={styles.total}>
              {formatEgp(cash.reduce((n, g) => n + g.total, 0))}
            </Text>
          </Pressable>
          <Body muted>{tr('سلّمها للمحل، وخليه يدوس «استلمت الفلوس» عشان تتشال من عليك.')}</Body>
        </>
      ) : null}
      {cash.map((g) => {
        const shop = g.rows[0]!;
        return (
          <View key={g.key} style={styles.shop} testID={`owed-${g.key}`}>
            {g.rows.some((r) => 'late' in r) ? (
              <Text testID={`late-cut-${g.key}`} style={styles.refused}>
                {tr('فيهم خصم تأخير {0}', formatEgp(g.rows.reduce((n, r) => n + ('late' in r ? Number(r.amount_egp) : 0), 0)))}
              </Text>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => setOpen(open === g.key ? null : g.key)} style={styles.head}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{shop.shop_name}</Text>
                <Text style={styles.meta}>
                  {ordersCountAr(new Set(g.rows.map((r) => r.order_id)).size)} · {minutesAgoAr(g.since)}
                </Text>
              </View>
              <Text style={styles.amount}>{formatEgp(g.total)}</Text>
            </Pressable>
            {open === g.key || open === 'all' ? (
              <>
                {g.rows.map((r) => ('late' in r ? (
                  <View key={`late-${r.order_id}`} style={[styles.order, styles.head]}>
                    <Text style={[styles.meta, { flex: 1 }]}>{tr('خصم تأخير (من دليفري الأوردر)')}</Text>
                    <Text style={styles.meta}>{formatEgp(r.amount_egp)}</Text>
                  </View>
                ) : (
                  <View key={r.order_id} style={styles.order}>
                    <View style={styles.head}>
                      <Text style={[styles.meta, { flex: 1 }]} numberOfLines={2}>
                        {r.dropoff_address}
                      </Text>
                      <Text style={styles.meta}>{formatEgp(r.amount_egp)}</Text>
                    </View>
                    {r.transfer_state === 'refused' ? <Text style={styles.refused}>{tr('المحل قال إن التحويل ما وصلش.')}</Text> : null}
                    {r.paid_by === 'cash' ? null : (
                      <Button testID={`late-transfer-${r.order_id}`} variant="secondary" icon="camera" title={r.paid_by ? tr('صوّر التحويل') : tr('العميل حوّلها؟ صوّر التحويل')} onPress={() => onTransfer(r.order_id)} loading={busy === r.order_id} />
                    )}
                  </View>
                )))}
                <Button variant="quiet" icon="phone-outline" title={tr('اتصل بالمحل')} onPress={() => onCall(shop.shop_phone)} />
              </>
            ) : (
              <Button testID={`owed-open-${g.key}`} variant="quiet" title={tr('التفاصيل')} onPress={() => setOpen(g.key)} />
            )}
          </View>
        );
      })}
      {transfers.map((r) => (
        <View key={r.order_id} style={styles.shop} testID={`sent-${r.order_id}`}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{tr('تحويل لـ {0}', r.shop_name)}</Text>
              <Text style={styles.meta}>{transferStateAr(r.transfer_state)}</Text>
            </View>
            <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
          </View>
          <Button variant="quiet" icon="camera" title={tr('صوّر التحويل تاني')} onPress={() => onTransfer(r.order_id)} loading={busy === r.order_id} />
        </View>
      ))}
      <ErrorText>{error}</ErrorText>
    </Panel>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space[3], justifyContent: 'space-between' },
  shop: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[3], gap: space[2] },
  order: { gap: space[2], backgroundColor: colors.well, borderRadius: 8, padding: space[3] },
  name: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  total: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.warning, fontVariant: ['tabular-nums'] },
  amount: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink, fontVariant: ['tabular-nums'] },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  refused: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.danger },
});
