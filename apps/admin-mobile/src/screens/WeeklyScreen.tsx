import { colors, font, fontSize, formatDate, glass, space } from '@mashaweer/mobile';
import { cairoToday, tr, weeklyFigures, type WeeklyReport } from '@mashaweer/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader, Chips, LoadError, Muted, Page, Section, Spinner } from '../ui/kit';

/** The campaign's numbers, one week at a time. */
export function WeeklyScreen({
  report,
  error,
  refreshing,
  onRefresh,
  onBack,
}: {
  report: WeeklyReport | null;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onBack?: () => void;
}) {
  const [back, setBack] = useState('0');
  const names = [tr('الأسبوع ده'), tr('اللي فات'), tr('من أسبوعين'), tr('من 3 أسابيع')];
  const week = report?.weeks[Number(back)];
  return (
    <View style={{ flex: 1, ...glass.page }}>
      <AppHeader title={tr('أرقام الأسبوع')} meta={tr('الأسبوع بيبدأ السبت')} onBack={onBack} />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <LoadError show={!!error} onRetry={onRefresh} />
        {!report || !week ? (
          error ? null : <Spinner />
        ) : (
          <>
            <Chips options={report.weeks.map((_, i) => ({ value: String(i), label: names[i]! }))} value={back} onChange={setBack} />
            <Section title={`${formatDate(week.from)} - ${formatDate(week.to)}`}>
              {weeklyFigures(week).map((f) => (
                <View key={f.key} style={s.figure} testID={`weekly-${f.key}`}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.label}>{f.label}</Text>
                    {f.target ? <Muted>{tr('الهدف: {0}', f.target)}</Muted> : null}
                  </View>
                  <Text style={s.value}>{f.value}</Text>
                </View>
              ))}
            </Section>
            {week.counted_to < week.to && week.counted_to < cairoToday() ? (
              <Muted>{tr('محلات كل يوم متحسبة لحد {0}.', formatDate(week.counted_to))}</Muted>
            ) : null}
            <Muted>{tr('الورديات بتتسجّل من {0}. قبل كده مش متسجّلة.', formatDate(report.shifts_since))}</Muted>
          </>
        )}
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  figure: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: 1, borderTopColor: colors.line },
  label: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink },
  value: { fontFamily: font.heavy, fontSize: fontSize.xl, color: colors.ink, fontVariant: ['tabular-nums'], textAlign: 'center', maxWidth: '45%' },
});
