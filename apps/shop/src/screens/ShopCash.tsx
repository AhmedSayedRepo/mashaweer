import { Action, Actions, Body, Button, Columns, ErrorText, Figures, Grid, Icon, Label, Money, Panel, Pill, Receipt, Screen, SectionTitle, StatusNote, useShell, colors, font, fontSize, logged, space, transferFile } from '@mashaweer/mobile';
import { PAID_BY_AR, type PayMethod, formatEgp, groupCash, minutesAgoAr, ordersCountAr, paidByTransfer, transferStateAr, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type LateCutRow, type ShopCashRow, splitCash } from '../lib/cash';

type Props = {
  rows: ShopCashRow[] | null;
  /** A restaurant's: what couriers owe it for late orders. */
  cuts: LateCutRow[];
  onReceiveCut: (key: string, rows: LateCutRow[]) => unknown;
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

const sum = (rows: { amount_egp: number }[]) => rows.reduce((n, r) => n + (Number(r.amount_egp) || 0), 0);

/** The shop's money that couriers collected: who has it, since when, and the button that says it arrived. */
export function ShopCash({ rows, cuts, failed, error, busy, onReceive, onReceiveCut, onRefuse, onCall, onBack, onRefresh }: Props) {
  // Orders the shop took out of the count, when the courier brought only part of the money.
  const [left, setLeft] = useState<string[]>([]);
  const { withCouriers, transfers, received } = splitCash(rows ?? []);
  const couriers = groupCash(withCouriers, (r) => r.courier_id);
  const owedCuts = cuts.filter((c) => !c.received_at);
  const paidCuts = cuts.filter((c) => c.received_at);
  // On a computer what is still out is added up beside the list.
  const shell = useShell();
  // One photo can be for several orders of one customer: one line with their total.
  const photos = groupCash(transfers, (r) => r.transfer_id ?? r.order_id);
  const toggle = (id: string) => setLeft((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  const list = (
    <>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <Body muted>{failed ? tr('مش قادرين نوصل للسيرفر. اتأكد من النت.') : tr('بنحمّل…')}</Body> : null}
      {rows && !withCouriers.length && !transfers.length && !owedCuts.length ? (
        <StatusNote testID="cash-clear" tone="success" title={tr('مفيش فلوس برا')}>{tr('فلوس أي أوردر فيه تحصيل بتظهر هنا لحد ما تأكد إنها وصلتك.')}</StatusNote>
      ) : null}

      {couriers.length ? <SectionTitle>{tr('مع الطيارين')}</SectionTitle> : null}
      <Grid min={380} fill>
      {couriers.map((c) => {
        const chosen = c.rows.filter((r) => !left.includes(r.order_id));
        const { courier_name, courier_phone } = c.rows[0]!;
        return (
          <Panel key={c.key} title={courier_name || tr('الطيار')} aside={<Money>{formatEgp(c.total)}</Money>}>
            <Text testID={`cash-${c.key}`} style={styles.meta}>{tr('{0}، أقدمهم {1}', ordersCountAr(c.rows.length), minutesAgoAr(c.since))}</Text>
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
                    accessibilityLabel={tr('{0}، {1}', r.dropoff_address, formatEgp(r.amount_egp))}
                    onPress={logged('اختار أوردر للتحصيل', () => toggle(r.order_id))}
                    style={styles.row}
                  >
                    <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} color={on ? colors.accent : colors.lineStrong} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.address} numberOfLines={2}>
                        {r.dropoff_address}
                      </Text>
                      <Text style={styles.meta}>{tr('اتسلّم {0}{1}', minutesAgoAr(r.delivered_at), r.transfer_state === 'refused' ? tr(' · التحويل ما وصلش') : paidByTransfer(r.paid_by) ? tr(' · العميل دفع {0}، ولسه مفيش صورة تحويل', paidByAr(r)) : '')}</Text>
                    </View>
                    <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Button
              testID={`cash-receive-${c.key}`}
              icon="cash-check"
              title={chosen.length ? tr('استلمت الفلوس ({0})', formatEgp(sum(chosen))) : tr('اختار الأوردرات اللي استلمت فلوسها')}
              disabled={!chosen.length}
              loading={busy === c.key}
              onPress={async () => {
                // What stayed out this time is counted again next time.
                if (await onReceive(c.key, chosen)) setLeft([]);
              }}
            />
            {courier_phone ? <Button variant="quiet" icon="phone-outline" title={tr('اتصل بالطيار')} onPress={() => onCall(courier_phone)} /> : null}
          </Panel>
        );
      })}
      </Grid>

      {owedCuts.length ? <SectionTitle>{tr('خصم تأخير على الطيارين')}</SectionTitle> : null}
      <Grid min={380} fill>
      {groupCash(owedCuts, (r) => r.courier_id).map((c) => {
        const { courier_name, courier_phone } = c.rows[0]!;
        const key = `late-${c.key}`;
        return (
          <Panel key={key} title={courier_name || tr('الطيار')} aside={<Money>{formatEgp(c.total)}</Money>}>
            <Body muted>{tr('أوردرات اتأخرت مع الطيار، والخصم من دليفريها بيدفعهولك.')}</Body>
            {c.rows.map((r) => (
              <View key={r.order_id} testID={`late-cut-order-${r.order_id}`} style={styles.part}>
                <Text style={[styles.address, { flex: 1 }]} numberOfLines={2}>
                  {r.dropoff_address}
                </Text>
                <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
              </View>
            ))}
            <Button testID={`late-cuts-receive-${c.key}`} icon="cash-check" title={tr('استلمت الخصم ({0})', formatEgp(c.total))} loading={busy === key} onPress={() => onReceiveCut(key, c.rows)} />
            {courier_phone ? <Button variant="quiet" icon="phone-outline" title={tr('اتصل بالطيار')} onPress={() => onCall(courier_phone)} /> : null}
          </Panel>
        );
      })}
      </Grid>

      {transfers.length ? (
        <>
          <SectionTitle>{tr('تحويلات إنستاباي ومحافظ')}</SectionTitle>
          <Body muted>{tr('العميل حوّل لك، والطيار بعت الصورة. راجع حسابك قبل ما تأكد.')}</Body>
        </>
      ) : null}
      <Grid min={380} fill>
      {photos.map(({ key, total, rows: orders }) => {
        const r = orders[0]!;
        const working = busy === key || orders.some((o) => o.order_id === busy);
        return (
          <Panel key={key} title={paidByAr(r) ? tr('تحويل {0}', paidByAr(r)) : tr('تحويل')} aside={<Money>{formatEgp(total)}</Money>}>
            <View testID={`transfer-${key}`}>
              {orders.length > 1 ? (
                <>
                  <Text testID="transfer-orders" style={styles.together}>{tr('{0} في تحويل واحد', ordersCountAr(orders.length))}</Text>
                  {orders.map((o) => (
                    <View key={o.order_id} style={styles.part}>
                      <Text style={[styles.address, { flex: 1 }]} numberOfLines={2}>
                        {o.dropoff_address}
                      </Text>
                      <Text style={styles.amount}>{formatEgp(o.amount_egp)}</Text>
                    </View>
                  ))}
                </>
              ) : (
                <Text style={styles.address} numberOfLines={2}>
                  {r.dropoff_address}
                </Text>
              )}
              <Text style={styles.meta}>{tr('{0}، {1}', r.courier_name || tr('الطيار'), minutesAgoAr(r.delivered_at))}</Text>
            </View>
            <Pill label={transferStateAr(r.transfer_state)} tone={r.transfer_state === 'waiting' || r.transfer_state === 'checking' ? 'info' : 'warning'} />
            <Receipt orderId={key} file={transferFile(key)} title={tr('صورة التحويل')}>
              {(open) => (
                <Pressable testID={`transfer-photo-${key}`} accessibilityRole="button" onPress={logged('صورة التحويل', open)} hitSlop={8} style={styles.link}>
                  <Icon name="image-outline" size={20} />
                  <Label style={styles.linkText}>{tr('صورة التحويل')}</Label>
                </Pressable>
              )}
            </Receipt>
            <Actions>
              <Action testID={`transfer-ok-${key}`} icon="check" label={tr('الفلوس وصلت')} tone="success" loading={working} onPress={() => onReceive(key, orders)} />
              <Action testID={`transfer-no-${key}`} icon="close" label={tr('ما وصلتش')} tone="danger" loading={working} onPress={() => onRefuse(r)} />
            </Actions>
          </Panel>
        );
      })}
      </Grid>

      {paidCuts.length ? (
        <Panel title={tr('خصومات استلمتها آخر 7 أيام')}>
          {paidCuts.map((r, i) => (
            <View key={r.order_id} style={[styles.done, i > 0 && styles.line]}>
              <Icon name="check-circle" color={colors.success} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={styles.address} numberOfLines={1}>
                  {r.dropoff_address}
                </Text>
                <Text style={styles.meta}>{[r.courier_name, minutesAgoAr(r.received_at!)].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
            </View>
          ))}
        </Panel>
      ) : null}

      {received.length ? (
        <Panel title={tr('استلمتها آخر 7 أيام')}>
          {received.map((r, i) => (
            <View key={r.order_id} testID={`received-${r.order_id}`} style={[styles.done, i > 0 && styles.line]}>
              <Icon name="check-circle" color={colors.success} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={styles.address} numberOfLines={1}>
                  {r.dropoff_address}
                </Text>
                <Text style={styles.meta}>
                  {[r.courier_name, paidByAr(r), minutesAgoAr(r.received_at!), r.received_via === 'relay' ? tr('أكّدها Relay') : r.received_by_me ? null : r.received_by_name && tr('استلمها {0}', r.received_by_name)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={styles.amount}>{formatEgp(r.amount_egp)}</Text>
            </View>
          ))}
        </Panel>
      ) : null}
    </>
  );
  const summary = (
    <Panel title={tr('فلوسك لسه برا')} aside={<Money>{formatEgp(sum(withCouriers) + sum(transfers))}</Money>}>
      <Figures
        items={[
          { label: tr('مع الطيارين'), value: formatEgp(sum(withCouriers)) },
          { label: tr('تحويلات مستنية'), value: formatEgp(sum(transfers)) },
        ]}
      />
      <Body muted>{tr('فلوس أي أوردر فيه تحصيل بتظهر هنا لحد ما تأكد إنها وصلتك.')}</Body>
    </Panel>
  );
  return (
    <Screen sign={{ title: tr('تحصيل الفلوس'), onBack }} onRefresh={onRefresh}>
      {shell ? <Columns firstWidth={340} first={summary} second={list} /> : list}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingVertical: space[2], borderTopWidth: 1, borderTopColor: colors.line },
  address: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.ink },
  amount: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink, fontVariant: ['tabular-nums'] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 44, alignSelf: 'flex-start' },
  linkText: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.accent },
  done: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  together: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  part: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[1] },
  line: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[3] },
});
