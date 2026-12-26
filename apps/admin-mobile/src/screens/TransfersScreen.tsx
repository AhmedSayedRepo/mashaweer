import { colors, font, fontSize, space, transferFile, glass } from '@mashaweer/mobile';
import { type TransferStanding, canDecideFee, formatEgp, minutesAgoAr, transferBadgeAr, transferReasonAr, transferStanding, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type FeeTransfer, type TransfersData, confirmFee, feeFile, refuseFee } from '../lib/fees';
import { AppHeader, Badge, Btn, Chips, Empty, LoadError, Muted, Note, Page, Row, Section, Segmented, Spinner } from '../ui/kit';
import { TransferPhoto } from '../ui/TransferPhoto';

export type TransfersTab = 'shops' | 'couriers';
type Filter = TransferStanding | 'all';

const TONE = { waiting: 'warn', accepted: 'ok', rejected: 'bad' } as const;

/** Every transfer of the week: couriers' fees and shops' months to decide, customers' transfers to follow. */
export function TransfersScreen({
  data,
  error,
  refreshing,
  onRefresh,
  onChanged,
  onBack,
  initialTab = 'couriers',
}: {
  data: TransfersData | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onChanged: () => void;
  onBack?: () => void;
  initialTab?: TransfersTab;
}) {
  const [tab, setTab] = useState<TransfersTab>(initialTab);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState('');
  const couriers = (data?.fees ?? []).filter((t) => !t.shop_id);
  const shopFees = (data?.fees ?? []).filter((t) => t.shop_id);
  const customers = data?.customers ?? [];
  const standings = (tab === 'couriers' ? couriers : [...shopFees, ...customers]).map((t) => transferStanding(t));
  const count = (s: TransferStanding) => standings.filter((x) => x === s).length;
  const shows = (t: { state: string; received_at?: string | null }) => filter === 'all' || transferStanding(t) === filter;

  async function decide(id: string, run: (id: string) => Promise<string | null>) {
    setBusy(id);
    setFailed('');
    const err = await run(id);
    setBusy(null);
    if (err) setFailed(err);
    onChanged();
  }

  const fee = (t: FeeTransfer) => {
    const standing = transferStanding(t);
    const reason = transferReasonAr(t);
    return (
      <View key={t.id} style={styles.fee} testID={`fee-${t.id}`}>
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1, gap: space[1] }}>
            <Text style={styles.name}>{t.name || t.phone || tr('من غير اسم')}</Text>
            <Muted>{tr('{0} · بعت {1}', formatEgp(Number(t.amount_egp)), minutesAgoAr(t.sent_at))}</Muted>
            <Badge tone={TONE[standing]}>{transferBadgeAr(t, t.confirmed_via)}</Badge>
            {reason ? <Text style={[styles.reason, standing === 'rejected' && { color: colors.danger }]}>{reason}</Text> : null}
          </View>
          <TransferPhoto file={feeFile(t)} />
        </View>
        {canDecideFee(t.state) ? (
          <View style={styles.actions}>
            <Btn grow testID={`accept-${t.id}`} title={t.shop_id ? tr('قبول وتجديد') : tr('قبول وبدء الوردية')} icon="checkmark" busy={busy === t.id} onPress={() => void decide(t.id, confirmFee)} />
            <Btn testID={`refuse-${t.id}`} title={tr('رفض')} variant="danger" disabled={busy === t.id} onPress={() => void decide(t.id, refuseFee)} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('التحويلات')} meta={tr('آخر 7 أيام، وأي تحويل لسه ما اتأكدش')} onBack={onBack} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} />
        {!data ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: 'shops', label: tr('المحلات') },
                { value: 'couriers', label: tr('الطيارين') },
              ]}
            />
            <Chips
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: tr('الكل') },
                { value: 'waiting', label: tr('مستنية'), count: count('waiting') },
                { value: 'accepted', label: tr('اتأكدت'), count: count('accepted') },
                { value: 'rejected', label: tr('اترفضت'), count: count('rejected') },
              ]}
            />
            {failed ? <Note tone="bad">{failed}</Note> : null}
            {tab === 'couriers' ? (
              <Section title={tr('رسوم الطيارين')} count={couriers.filter(shows).length}>
                {couriers.filter(shows).length ? couriers.filter(shows).map(fee) : <Empty icon="wallet-outline" title={tr('مفيش تحويلات هنا')} />}
              </Section>
            ) : (
              <>
                <Section title={tr('اشتراكات المحلات')} count={shopFees.filter(shows).length}>
                  {shopFees.filter(shows).length ? shopFees.filter(shows).map(fee) : <Empty icon="wallet-outline" title={tr('مفيش تحويلات هنا')} />}
                </Section>
                <Section title={tr('تحويلات العملاء للمحلات')} count={customers.filter(shows).length} hint={tr('للمتابعة بس، القبول والرفض عند المحل.')}>
                  {customers.filter(shows).map((t) => {
                    const standing = transferStanding(t);
                    return (
                      <Row
                        key={t.order_id}
                        title={t.shop_name}
                        badge={<Badge tone={TONE[standing]}>{transferBadgeAr(t)}</Badge>}
                        lines={[`${formatEgp(Number(t.amount_egp))} · ${minutesAgoAr(t.sent_at)}`, [t.courier_name, t.dropoff_address].filter(Boolean).join(' · '), transferReasonAr(t, 'shop')]}
                        actions={<TransferPhoto file={transferFile(t.order_id)} />}
                      />
                    );
                  })}
                </Section>
              </>
            )}
          </>
        )}
      </Page>
    </View>
  );
}

const styles = StyleSheet.create({
  fee: { padding: space[4], gap: space[3], borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  reason: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.warning },
  actions: { flexDirection: 'row', gap: space[2] },
});
