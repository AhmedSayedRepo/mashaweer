import { Action, Actions, Body, Button, ErrorText, Icon, Label, Panel, Pill, Receipt, Screen, SectionTitle, StatusNote, colors, font, fontSize, logged, space, transferFile } from '@mashaweer/mobile';
import { PAID_BY_AR, type PayMethod, formatEgp, groupCash, minutesAgoAr, ordersCountAr, paidByTransfer, transferStateAr } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type ShopCashRow, splitCash } from '../lib/cash';

type Props = {
  rows: ShopCashRow[] | null;
  failed: boolean;
  error: string;
  /** The courier or the order being confirmed. */
  busy: string | null;
  /** False when the shop changed its mind or it failed. */
  onReceive: (key: string, rows: ShopCashRow[]) => Promise<boolean>;
  onRefuse: (row: ShopCashRow) => void;
  onCall: (phone: string) => void;
  onBack: () => void;
  onRefresh: () => unknown;
};

/** Empty when the courier's app was too old to ask. */
const paidByAr = (r: ShopCashRow) => (r.paid_by ? PAID_BY_AR[r.paid_by as PayMethod] : '');

const sum = (rows: ShopCashRow[]) => rows.reduce((n, r) => n + (Number(r.amount_egp) || 0), 0);

/** The shop's money that couriers collected: who has it, since when, and the button that says it arrived. */
export function ShopCash({ rows, failed, error, busy, onReceive, onRefuse, onCall, onBack, onRefresh }: Props) {
  // Orders the shop took out of the count, when the courier brought only part of the money.
  const [left, setLeft] = useState<string[]>([]);
  const { withCouriers, transfers, received } = splitCash(rows ?? []);
  const couriers = groupCash(withCouriers, (r) => r.courier_id);
  const toggle = (id: string) => setLeft((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  return (
    <Screen sign={{ title: 'تحصيل الفلوس', onBack }} onRefresh={onRefresh}>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <Body muted>{failed ? 'مش قادرين نوصل للسيرفر. اتأكد من النت.' : 'بنحمّل…'}</Body> : null}
      {rows && !withCouriers.length && !transfers.length ? (
        <StatusNote testID="cash-clear" tone="success" title="مفيش فلوس برا">
          أول ما طيار يسلّم أوردر عليه تحصيل، المبلغ هيظهر هنا لحد ما تأكد إنه وصلك.
        </StatusNote>
      ) : null}

      {couriers.length ? <SectionTitle>مع الطيارين</SectionTitle> : null}
      {couriers.map((c) => {
        const chosen = c.rows.filter((r) => !left.includes(r.order_id));
        const { courier_name, courier_phone } = c.rows[0]!;
        return (
          <Panel key={c.key}>
            <View style={styles.head} testID={`cash-${c.key}`}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{courier_name || 'الطيار'}</Text>
                <Text style={styles.meta}>
                  {ordersCountAr(c.rows.length)} · أقدمهم {minutesAgoAr(c.since)}
                </Text>
              </View>
              <Text style={styles.total}>{formatEgp(c.total)}</Text>
            </View>
            <View>
              {c.rows.map((r) => {
                const on = !left.includes(r.order_id);
                return (
                  <Pressable
                    key={r.order_id}
                    testID={`cash-order-${r.order_id}`}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    accessibilityLabel={`${r.dropoff_address}، ${formatEgp(r.amount_egp)}`}
                    onPress={logged('اختار أوردر للتحصيل', () => toggle(r.order_id))}
                    style={styles.row}
                  >
                    <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} color={on ? colors.sign : colors.lineStrong} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.address} numberOfLines={2}>
                        {r.dropoff_address}
                      </Text>
                      <Text style={styles.meta}>
                        اتسلّم {minutesAgoAr(r.delivered_at)}
                        {r.transfer_state === 'refused' ? ' · التحويل ما وصلش' : paidByTransfer(r.paid_by) ? ` · العميل دفع ${paidByAr(r)}، ولسه مفيش صورة تحويل` : ''}
                      </Text>
                    </View>
                    <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Button
              testID={`cash-receive-${c.key}`}
              icon="cash-check"
              title={chosen.length ? `استلمت الفلوس (${formatEgp(sum(chosen))})` : 'اختار الأوردرات اللي استلمت فلوسها'}
              disabled={!chosen.length}
              loading={busy === c.key}
              onPress={async () => {
                // What stayed out this time is counted again next time.
                if (await onReceive(c.key, chosen)) setLeft([]);
              }}
            />
            {courier_phone ? <Button variant="quiet" icon="phone-outline" title="اتصل بالطيار" onPress={() => onCall(courier_phone)} /> : null}
          </Panel>
        );
      })}

      {transfers.length ? (
        <>
          <SectionTitle>تحويلات إنستاباي ومحافظ</SectionTitle>
          <Body muted>العميل حوّل لك على طول، والطيار بعت الصورة. راجع حسابك قبل ما تأكد.</Body>
        </>
      ) : null}
      {transfers.map((r) => (
        <Panel key={r.order_id}>
          <View style={styles.head} testID={`transfer-${r.order_id}`}>
            <View style={{ flex: 1 }}>
              <Text style={styles.address} numberOfLines={2}>
                {r.dropoff_address}
              </Text>
              <Text style={styles.meta}>
                {[r.courier_name || 'الطيار', paidByAr(r), minutesAgoAr(r.delivered_at)].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={styles.total}>{formatEgp(r.amount_egp)}</Text>
          </View>
          <Pill label={transferStateAr(r.transfer_state)} tone={r.transfer_state === 'waiting' || r.transfer_state === 'checking' ? 'info' : 'warning'} />
          <Receipt orderId={r.order_id} file={transferFile(r.order_id)} title="صورة التحويل">
            {(open) => (
              <Pressable testID={`transfer-photo-${r.order_id}`} accessibilityRole="button" onPress={logged('صورة التحويل', open)} hitSlop={8} style={styles.link}>
                <Icon name="image-outline" size={20} />
                <Label style={styles.linkText}>صورة التحويل</Label>
              </Pressable>
            )}
          </Receipt>
          <Actions>
            <Action testID={`transfer-ok-${r.order_id}`} icon="check" label="الفلوس وصلت" tone="success" loading={busy === r.order_id} onPress={() => onReceive(r.order_id, [r])} />
            <Action testID={`transfer-no-${r.order_id}`} icon="close" label="ما وصلتش" tone="danger" loading={busy === r.order_id} onPress={() => onRefuse(r)} />
          </Actions>
        </Panel>
      ))}

      {received.length ? (
        <Panel title="استلمتها آخر 7 أيام">
          {received.map((r, i) => (
            <View key={r.order_id} testID={`received-${r.order_id}`} style={[styles.done, i > 0 && styles.line]}>
              <Icon name="check-circle" color={colors.success} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={styles.address} numberOfLines={1}>
                  {r.dropoff_address}
                </Text>
                <Text style={styles.meta}>
                  {[r.courier_name, paidByAr(r), minutesAgoAr(r.received_at!), r.received_via === 'relay' ? 'أكّدها Relay' : r.received_by_me ? null : r.received_by_name && `استلمها ${r.received_by_name}`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
            </View>
          ))}
        </Panel>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  name: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  total: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.ink, fontVariant: ['tabular-nums'] },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingVertical: space[2], borderTopWidth: 1, borderTopColor: colors.line },
  address: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.ink },
  amount: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink, fontVariant: ['tabular-nums'] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 44, alignSelf: 'flex-start' },
  linkText: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.sign },
  done: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  line: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[3] },
});
