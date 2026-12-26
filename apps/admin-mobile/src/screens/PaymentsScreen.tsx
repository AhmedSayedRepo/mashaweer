import { colors, formatDate, glass } from '@mashaweer/mobile';
import { formatEgp, PAYMENT_METHOD_AR, type ReportRange, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Payment } from '../lib/data';
import { RangePicker, rangeLabel } from '../ui/RangePicker';
import { AppHeader, Badge, Empty, LoadError, Page, Row, Section, Segmented, Spinner, Stats } from '../ui/kit';

type Kind = 'all' | 'subscription' | 'day_pass';

/** Every subscription and daily fee Mashaweer recorded in a period. */
export function PaymentsScreen({
  today,
  range,
  onRange,
  rows,
  error,
  refreshing,
  onRefresh,
  onOpenShop,
  onOpenCourier,
  initialKind = 'all',
}: {
  today: string;
  range: ReportRange;
  onRange: (r: ReportRange) => void;
  rows: Payment[] | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenShop: (id: string) => void;
  onOpenCourier: (id: string) => void;
  initialKind?: Kind;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const all = rows ?? [];
  const shown = kind === 'all' ? all : all.filter((r) => r.kind === kind);
  const sum = (k?: Kind) => all.filter((r) => !k || r.kind === k).reduce((a, r) => a + r.amount, 0);
  const count = (k: Kind) => all.filter((r) => r.kind === k).length;
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('المدفوعات')} meta={rangeLabel(range)} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <RangePicker today={today} value={range} onChange={onRange} />
        <LoadError show={!!error} />
        {!rows ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Stats
              items={[
                { label: tr('إجمالي اللي اتحصّل'), value: formatEgp(sum()), onPress: () => setKind('all') },
                { label: tr('اشتراكات المحلات'), value: formatEgp(sum('subscription')), onPress: () => setKind('subscription') },
                { label: tr('رسوم الطيارين'), value: formatEgp(sum('day_pass')), onPress: () => setKind('day_pass') },
              ]}
            />
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: tr('الكل'), count: all.length },
                { value: 'subscription', label: tr('اشتراكات'), count: count('subscription') },
                { value: 'day_pass', label: tr('رسوم يومية'), count: count('day_pass') },
              ]}
            />
            <Section title={tr('المدفوعات')} count={shown.length}>
              {shown.length === 0 ? <Empty icon="wallet-outline" title={tr('مفيش مدفوعات متسجّلة في الفترة دي')} /> : null}
              {shown.map((r) => (
                <Row
                  key={`${r.kind}-${r.id}`}
                  title={r.who}
                  badge={<Badge tone="ok">{formatEgp(r.amount)}</Badge>}
                  lines={[
                    tr('{0}، {1}', r.kind === 'subscription' ? tr('اشتراك محل') : tr('رسوم يوم'), PAYMENT_METHOD_AR[r.method as keyof typeof PAYMENT_METHOD_AR] ?? r.method),
                    formatDate(r.day),
                    r.note,
                  ]}
                  onPress={() => (r.kind === 'subscription' ? onOpenShop(r.whoId) : onOpenCourier(r.whoId))}
                />
              ))}
            </Section>
          </>
        )}
      </Page>
    </View>
  );
}
