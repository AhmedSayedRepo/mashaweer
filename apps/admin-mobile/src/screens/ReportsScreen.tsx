import { colors, font, fontSize, formatDate, logError, radius, space } from '@mashaweer/mobile';
import {
  deliveredRate,
  fillReportDays,
  formatEgp,
  minutesAr,
  cairoToday,
  reportFileName,
  reportXlsx,
  type AdminReport,
  type ReportRange,
} from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { saveXlsx } from '../lib/save-file';
import { RangePicker, rangeLabel } from '../ui/RangePicker';
import { AppHeader, Btn, Empty, Page, Row, Section, Spinner, Stats, Note } from '../ui/kit';

/** Orders, speed and Mashaweer's own income for a range of days. */
export function ReportsScreen({
  today,
  range,
  onRange,
  report,
  error,
  refreshing,
  onRefresh,
}: {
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
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title="التقارير" meta={r.key === 'custom' ? rangeLabel(r) : r.label} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <RangePicker today={today} value={r} onChange={onRange} />
        {error ? <Note tone="bad">مقدرناش نجيب التقرير. اسحب لتحت عشان تحاول تاني.</Note> : null}
        {!ready ? (
          <Spinner />
        ) : (
          <>
            <ExportButton key={`${r.from}:${r.to}`} report={report} />
            <ReportBody report={report} from={r.from} to={r.to} />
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
      <Btn title="تصدير إكسل" icon="download-outline" variant="quiet" busy={state === 'busy'} onPress={save} />
      {state === 'saved' ? <Note tone="ok">اتحفظ ملف الإكسل.</Note> : null}
      {state === 'failed' ? <Note tone="bad">مقدرناش نحفظ الملف. جرّب تاني واختار فولدر تاني.</Note> : null}
    </>
  );
}

function ReportBody({ report, from, to }: { report: AdminReport; from: string; to: string }) {
  const t = report.totals;
  const rate = deliveredRate(t);
  const days = fillReportDays(report.days, from, to);
  const max = Math.max(1, ...days.map((d) => d.orders));
  const busiest = days.reduce<(typeof days)[number] | undefined>((a, d) => (d.orders > (a?.orders ?? 0) ? d : a), undefined);
  const income = Number(report.income.subscriptions) + Number(report.income.day_passes);
  return (
    <>
      <Stats
        items={[
          { label: 'أوردرات', value: t.orders },
          { label: 'اتسلّمت', value: t.delivered, of: rate != null ? `${rate}%` : undefined },
          { label: 'اتلغت', value: t.cancelled },
          { label: 'لسه شغالة', value: t.open },
          { label: 'متوسط لحد ما طيار يقبل', value: minutesAr(t.avg_accept_min) },
          { label: 'متوسط من الطلب للتسليم', value: minutesAr(t.avg_delivery_min) },
        ]}
      />

      <Section title="دخل مشاوير">
        <View style={{ padding: 16, gap: 12 }}>
          <Money
            label="اشتراكات المحلات"
            value={report.income.subscriptions}
            n={report.income.subscriptions_count}
            unit="اشتراك"
          />
          <Money
            label="رسوم الطيارين اليومية"
            value={report.income.day_passes}
            n={report.income.day_passes_count}
            unit="يوم"
          />
          <View style={s.totalLine}>
            <Text style={s.totalLabel}>الإجمالي</Text>
            <Text style={s.totalValue}>{formatEgp(income)}</Text>
          </View>
          <Text
            style={s.hint}
          >{`رسوم التوصيل اللي راحت للطيارين: ${formatEgp(t.delivery_fees)} (مشاوير مش بتاخد منها حاجة).`}</Text>
        </View>
      </Section>

      {days.length > 1 ? (
        <Section title="الأوردرات كل يوم">
          <View style={s.chart} accessibilityLabel="رسم الأوردرات كل يوم">
            {days.map((d) => (
              <View key={d.day} style={s.barCol}>
                <View style={[s.bar, { height: Math.max(2, (d.orders / max) * 110) }]}>
                  <View
                    style={[s.barDone, { height: `${d.orders ? (d.delivered / d.orders) * 100 : 0}%` }]}
                  />
                </View>
                {days.length <= 10 ? <Text style={s.barLabel}>{Number(d.day.slice(8))}</Text> : null}
              </View>
            ))}
          </View>
          <View style={s.legend}>
            <View style={[s.dot, { backgroundColor: colors.sign }]} />
            <Text style={s.hint}>اتسلّمت</Text>
            <View
              style={[
                s.dot,
                { backgroundColor: colors.signTint, borderWidth: 1, borderColor: colors.lineStrong },
              ]}
            />
            <Text style={s.hint}>الباقي</Text>
          </View>
          {busiest ? (
            <Text style={[s.hint, s.chartNote]}>{`أكتر يوم: ${formatDate(busiest.day)} (${busiest.orders} أوردر)`}</Text>
          ) : null}
        </Section>
      ) : null}

      <Section title="المحلات" count={report.shops.length} hint={topTen(report.shops.length)}>
        {report.shops.length === 0 ? (
          <Empty icon="storefront-outline" title="مفيش أوردرات في المدة دي" />
        ) : null}
        {report.shops.slice(0, 10).map((x) => (
          <Row
            key={x.id}
            title={x.name}
            lines={[`متوسط التوصيل ${minutesAr(x.avg_delivery_min)}`]}
            figures={[
              { label: 'أوردرات', value: x.orders },
              { label: 'اتسلّم', value: x.delivered },
              { label: 'اتلغى', value: x.cancelled },
            ]}
          />
        ))}
      </Section>

      <Section title="الطيارين" count={report.couriers.length} hint={topTen(report.couriers.length)}>
        {report.couriers.length === 0 ? <Empty icon="bicycle" title="مفيش توصيلات في المدة دي" /> : null}
        {report.couriers.slice(0, 10).map((x) => (
          <Row
            key={x.id}
            title={x.name || `طيار ${x.plate}`}
            figures={[
              { label: 'وصّل', value: x.delivered },
              { label: 'كسب', value: formatEgp(x.fees) },
              { label: 'متوسط التوصيل', value: minutesAr(x.avg_delivery_min), wide: true },
            ]}
          />
        ))}
      </Section>
    </>
  );
}

/** The screen lists ten; say so when there are more. */
const topTen = (n: number) => (n > 10 ? `أول 10 من ${n}. الباقي في ملف الإكسل.` : undefined);

function Money({ label, value, n, unit }: { label: string; value: number; n: number; unit: string }) {
  return (
    <View style={s.moneyLine}>
      <View style={{ flex: 1 }}>
        <Text style={s.moneyLabel}>{label}</Text>
        <Text style={s.hint}>{`${n} ${unit}`}</Text>
      </View>
      <Text style={s.moneyValue}>{formatEgp(value)}</Text>
    </View>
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
  totalLabel: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.signDeep },
  totalValue: {
    fontFamily: font.heavy,
    fontSize: fontSize['2xl'],
    color: colors.sign,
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
  barDone: { backgroundColor: colors.sign, width: '100%' },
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
