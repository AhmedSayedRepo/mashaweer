import { Action, Actions, Body, ErrorText, Icon, Label, Money, Panel, Pill, Receipt, Screen, StatusNote, colors, font, fontSize, logged, radius, shadow, space, transferFile } from '@mashaweer/mobile';
import { type TransferStanding, formatEgp, minutesAgoAr, transferBadgeAr, transferReasonAr, transferStanding } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ShopTransfer } from '../lib/transfers';

type Props = {
  rows: ShopTransfer[] | null;
  failed: boolean;
  error: string;
  /** The order being confirmed or refused. */
  busy: string | null;
  onReceive: (row: ShopTransfer) => void;
  onRefuse: (row: ShopTransfer) => void;
  onBack: () => void;
  onRefresh: () => unknown;
};

const TONE = { waiting: 'warning', accepted: 'success', rejected: 'danger' } as const;

/** Every customer's transfer of the week: what was accepted, what was not and why, and what still waits. */
export function ShopTransfers({ rows, failed, error, busy, onReceive, onRefuse, onBack, onRefresh }: Props) {
  const [filter, setFilter] = useState<TransferStanding | 'all'>('all');
  const all = rows ?? [];
  const count = (s: TransferStanding) => all.filter((r) => transferStanding(r) === s).length;
  const shown = filter === 'all' ? all : all.filter((r) => transferStanding(r) === filter);
  const filters = [
    { key: 'all', label: 'الكل' },
    { key: 'waiting', label: `مستنية ${count('waiting')}` },
    { key: 'accepted', label: `اتأكدت ${count('accepted')}` },
    { key: 'rejected', label: `اترفضت ${count('rejected')}` },
  ] as const;
  return (
    <Screen sign={{ title: 'التحويلات', sub: 'آخر 7 أيام', onBack }} onRefresh={onRefresh}>
      <View style={styles.filters}>
        {filters.map((f) => {
          const on = f.key === filter;
          return (
            <Pressable
              key={f.key}
              testID={`filter-${f.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={logged(f.label, () => setFilter(f.key))}
              style={[styles.filter, on && styles.filterOn]}
            >
              <Text style={[styles.filterText, on && { color: colors.onSign }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <Body muted>{failed ? 'مش قادرين نوصل للسيرفر. اتأكد من النت.' : 'بنحمّل…'}</Body> : null}
      {rows && !shown.length ? <StatusNote tone="info" title="مفيش تحويلات هنا">تحويلات العملاء اللي الطيارين بعتوا صورها بتظهر هنا.</StatusNote> : null}
      {shown.map((r) => {
        const standing = transferStanding(r);
        const reason = transferReasonAr(r, 'shop');
        // The money can be marked only once the order is delivered.
        const open = standing !== 'accepted' && r.delivered;
        return (
          <Panel key={r.order_id} title={formatEgp(Number(r.amount_egp))} aside={standing === 'accepted' ? <Money>{transferBadgeAr(r)}</Money> : <Pill label={transferBadgeAr(r)} tone={TONE[standing]} />}>
            <View testID={`shop-transfer-${r.order_id}`}>
              <Text style={styles.address} numberOfLines={2}>
                {r.dropoff_address}
              </Text>
              <Text style={styles.meta}>
                {r.courier_name || 'الطيار'} · {minutesAgoAr(r.sent_at)}
              </Text>
              {reason ? <Text style={[styles.reason, standing === 'rejected' && { color: colors.danger }]}>{reason}</Text> : null}
            </View>
            <Receipt orderId={r.order_id} file={transferFile(r.order_id)} title="صورة التحويل">
              {(show) => (
                <Pressable accessibilityRole="button" onPress={logged('صورة التحويل', show)} hitSlop={8} style={styles.link}>
                  <Icon name="image-outline" size={20} />
                  <Label style={styles.linkText}>صورة التحويل</Label>
                </Pressable>
              )}
            </Receipt>
            {open ? (
              <Actions>
                <Action icon="check" label="استلمت الفلوس" tone="success" loading={busy === r.order_id} onPress={() => onReceive(r)} />
                {r.state !== 'refused' ? <Action icon="close" label="ما وصلتش" tone="danger" loading={busy === r.order_id} onPress={() => onRefuse(r)} /> : null}
              </Actions>
            ) : null}
          </Panel>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  filter: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: shadow.card },
  filterOn: { backgroundColor: colors.sign, borderColor: colors.sign, boxShadow: shadow.button },
  filterText: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.inkSoft },
  address: { fontFamily: font.regular, fontSize: fontSize.md, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted },
  reason: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.warning, marginTop: space[1] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 44, alignSelf: 'flex-start' },
  linkText: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.accent },
});
