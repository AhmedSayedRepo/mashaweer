import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, fontSize, formatDate, logError, radius, space, glass } from '@mashaweer/mobile';
import {
  deliveredRate,
  fillReportDays,
  formatEgp,
  minutesAr,
  cairoToday,
  reportFileName,
  reportXlsx,
  type AdminReport,
  type ReportRange, tr, currentLang } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { saveXlsx } from '../lib/save-file';
import { RangePicker, rangeLabel } from '../ui/RangePicker';
import { AppHeader, Btn, Empty, Page, Row, Section, Spinner, Stats, Note } from '../ui/kit';

/** Where each figure of the report leads. */
export type ReportLinks = {
  weekly: () => void;
  orders: (filter: 'all' | 'open' | 'delivered' | 'cancelled', from: string, to: string) => void;
  payments: (from: string, to: string, kind: 'all' | 'subscription' | 'day_pass') => void;
  shop: (id: string) => void;
  courier: (id: string) => void;
};

/** Orders, speed and Mashaweer's own income for a range of days. */
export function ReportsScreen({
  today,
  range,
  onRange,
  report,
  error,
  refreshing,
  onRefresh,
  open,
}: {
  open: ReportLinks;
  today: string;
  range: ReportRange;
  onRange: (r: ReportRange) => void;
  report: AdminReport | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const r = range;
  const ready = report && report.from === r.from && report.to === r.to;
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('التقارير')} meta={r.key === 'custom' ? rangeLabel(r) : r.label} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <Btn title={tr('أرقام الأسبوع')} icon="calendar-outline" variant="quiet" onPress={open.weekly} />
        <RangePicker today={today} value={r} onChange={onRange} />
        {error ? <Note tone="bad">{tr('مقدرناش نجيب التقرير. اسحب لتحت عشان تحاول تاني.')}</Note> : null}
        {!ready ? (
          <Spinner />
        ) : (
          <>
            <ExportButton key={`${r.from}:${r.to}`} report={report} />
            <ReportBody report={report} from={r.from} to={r.to} open={open} />
          </>
        )}
      </Page>
    </View>
  );
}

/** The whole report as an Excel file, saved to a folder the admin picks. */
function ExportButton({ report }: { report: AdminReport }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  async function save() {
    setState('busy');
    try {
      const saved = await saveXlsx(reportFileName(report.from, report.to), reportXlsx(report, cairoToday()));
      setState(saved ? 'saved' : 'idle');
    } catch (e) {
      logError('report_export', e);
      setState('failed');
    }
  }
  return (
    <>
      <Btn title={tr('تصدير إكسل')} icon="download-outline" variant="quiet" busy={state === 'busy'} onPress={save} />
      {state === 'saved' ? <Note tone="ok">{tr('اتحفظ ملف الإكسل.')}</Note> : null}
      {state === 'failed' ? <Note tone="bad">{tr('مقدرناش نحفظ الملف. جرّب تاني واختار فولدر تاني.')}</Note> : null}
    </>
  );
}

function ReportBody({ report, from, to, open }: { report: AdminReport; from: string; to: string; open: ReportLinks }) {
  const t = report.totals;
  const rate = deliveredRate(t);
  const days = fillReportDays(report.days, from, to);
  const max = Math.max(1, ...days.map((d) => d.orders));
  const busiest = days.reduce<(typeof days)[number] | undefined>((a, d) => (d.orders > (a?.orders ?? 0) ? d : a), undefined);
  const income = Number(report.income.subscriptions) + Number(report.income.day_passes);
  const orders = (filter: Parameters<ReportLinks['orders']>[0]) => () => open.orders(filter, from, to);
  return (
    <>
      <Stats
        items={[
          { label: tr('أوردرات'), value: t.orders, onPress: orders('all') },
          { label: tr('اتسلّمت'), value: t.delivered, of: rate != null ? `${rate}%` : undefined, onPress: orders('delivered') },
          { label: tr('اتلغت'), value: t.cancelled, onPress: orders('cancelled') },
          { label: tr('لسه شغالة'), value: t.open, onPress: orders('open') },
          { label: tr('متوسط لحد ما طيار يقبل'), value: minutesAr(t.avg_accept_min), onPress: orders('all') },
          { label: tr('متوسط من الطلب للتسليم'), value: minutesAr(t.avg_delivery_min), onPress: orders('delivered') },
        ]}
      />

      <Section title={tr('دخل مشاوير')}>
        <View style={{ padding: 16, gap: 12 }}>
          <Money
            label={tr('اشتراكات المحلات')}
            value={report.income.subscriptions}
            n={report.income.subscriptions_count}
            unit={tr('اشتراك')}
            onPress={() => open.payments(from, to, 'subscription')}
          />
          <Money
            label={tr('رسوم الطيارين اليومية')}
            value={report.income.day_passes}
            n={report.income.day_passes_count}
            unit={tr('يوم')}
            onPress={() => open.payments(from, to, 'day_pass')}
          />
          <Pressable accessibilityRole="button" onPress={() => open.payments(from, to, 'all')} style={({ pressed }) => [s.totalLine, pressed && { opacity: 0.6 }]}>
            <Text style={s.totalLabel}>{tr('الإجمالي')}</Text>
            <Text style={s.totalValue}>{formatEgp(income)}</Text>
          </Pressable>
          <Text
            style={s.hint}
          >{tr('رسوم التوصيل اللي راحت للطيارين: {0} (مشاوير مش بتاخد منها حاجة).', formatEgp(t.delivery_fees))}</Text>
        </View>
      </Section>

      {days.length > 1 ? (
        <Section title={tr('الأوردرات كل يوم')}>
          <View style={s.chart} accessibilityLabel={tr('رسم الأوردرات كل يوم')}>
            {days.map((d) => (
              <Pressable
                key={d.day}
                disabled={!d.orders}
                accessibilityRole="button"
                accessibilityLabel={tr('أوردرات يوم {0}: {1}', formatDate(d.day), d.orders)}
                onPress={() => open.orders('all', d.day, d.day)}
                style={s.barCol}
              >
                <View style={[s.bar, { height: Math.max(2, (d.orders / max) * 110) }]}>
                  <View
                    style={[s.barDone, { height: `${d.orders ? (d.delivered / d.orders) * 100 : 0}%` }]}
                  />
                </View>
                {days.length <= 10 ? <Text style={s.barLabel}>{Number(d.day.slice(8))}</Text> : null}
              </Pressable>
            ))}
          </View>
          <View style={s.legend}>
            <View style={[s.dot, { backgroundColor: colors.accent }]} />
            <Text style={s.hint}>{tr('اتسلّمت')}</Text>
            <View
              style={[
                s.dot,
                { backgroundColor: colors.signTint, borderWidth: 1, borderColor: colors.lineStrong },
              ]}
            />
            <Text style={s.hint}>{tr('الباقي')}</Text>
          </View>
          {busiest ? (
            <Text style={[s.hint, s.chartNote]}>{tr('أكتر يوم: {0} ({1} أوردر)', formatDate(busiest.day), busiest.orders)}</Text>
          ) : null}
        </Section>
      ) : null}

      <Section title={tr('المحلات')} count={report.shops.length} hint={topTen(report.shops.length)}>
        {report.shops.length === 0 ? (
          <Empty icon="storefront-outline" title={tr('مفيش أوردرات في المدة دي')} />
        ) : null}
        {report.shops.slice(0, 10).map((x) => (
          <Row
            key={x.id}
            title={x.name}
            lines={[tr('متوسط التوصيل {0}', minutesAr(x.avg_delivery_min))]}
            onPress={() => open.shop(x.id)}
            figures={[
              { label: tr('أوردرات'), value: x.orders },
              { label: tr('اتسلّم'), value: x.delivered },
              { label: tr('اتلغى'), value: x.cancelled },
            ]}
          />
        ))}
      </Section>

      <Section title={tr('الطيارين')} count={report.couriers.length} hint={topTen(report.couriers.length)}>
        {report.couriers.length === 0 ? <Empty icon="bicycle" title={tr('مفيش توصيلات في المدة دي')} /> : null}
        {report.couriers.slice(0, 10).map((x) => (
          <Row
            key={x.id}
            title={x.name || tr('طيار {0}', x.plate)}
            onPress={() => open.courier(x.id)}
            figures={[
              { label: tr('وصّل'), value: x.delivered },
              { label: tr('كسب'), value: formatEgp(x.fees) },
              { label: tr('متوسط التوصيل'), value: minutesAr(x.avg_delivery_min), wide: true },
            ]}
          />
        ))}
      </Section>
    </>
  );
}

/** The screen lists ten; say so when there are more. */
const topTen = (n: number) => (n > 10 ? tr('أول 10 من {0}. الباقي في ملف الإكسل.', n) : undefined);

function Money({ label, value, n, unit, onPress }: { label: string; value: number; n: number; unit: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.moneyLine, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.moneyLabel}>{label}</Text>
        <Text style={s.hint}>{`${n} ${unit}`}</Text>
      </View>
      <Text style={s.moneyValue}>{formatEgp(value)}</Text>
      {/* RTL: "open" points to the left. */}
      <Ionicons name={currentLang() === 'en' ? 'chevron-forward' : 'chevron-back'} size={18} color={colors.lineStrong} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  moneyLine: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  moneyLabel: { fontFamily: font.semibold, fontSize: fontSize.lg, color: colors.ink },
  moneyValue: {
    fontFamily: font.heavy,
    fontSize: fontSize.xl,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  totalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: space[3],
  },
  totalLabel: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.heading },
  totalValue: {
    fontFamily: font.heavy,
    fontSize: fontSize['2xl'],
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  hint: { fontFamily: font.regular, fontSize: fontSize.sm, color: colors.muted, lineHeight: 19 },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 140,
    paddingHorizontal: space[4],
    paddingTop: space[4],
  },
  barCol: { flex: 1, alignItems: 'center', gap: 4, justifyContent: 'flex-end' },
  bar: {
    width: '100%',
    maxWidth: 28,
    backgroundColor: colors.signTint,
    borderRadius: radius.xs,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barDone: { backgroundColor: colors.accent, width: '100%' },
  barLabel: {
    fontFamily: font.medium,
    fontSize: fontSize.xs,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[2], padding: space[4] },
  dot: { width: 10, height: 10, borderRadius: 3 },
  chartNote: { paddingHorizontal: space[4], paddingBottom: space[4] },
});
