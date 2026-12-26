import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, font, fontSize, formatDate, radius } from '@mashaweer/mobile';
import { addDays, monthAr, reportRanges, type ReportRange, tr, currentLang } from '@mashaweer/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Btn, Chips, Muted, Segmented, Sheet } from './kit';

export const rangeLabel = (r: ReportRange) => (r.from === r.to ? formatDate(r.from) : tr('{0} لحد {1}', formatDate(r.from), formatDate(r.to)));

/** The dashboard's periods: its quick ranges, or any two days. */
export function RangePicker({ today, value, onChange }: { today: string; value: ReportRange; onChange: (r: ReportRange) => void }) {
  const ranges = reportRanges(today);
  const [picking, setPicking] = useState(false);
  return (
    <>
      <Chips
        value={value.key}
        onChange={(key) => {
          if (key === 'custom') return setPicking(true);
          onChange(ranges.find((r) => r.key === key)!);
        }}
        options={[...ranges.map((r) => ({ value: r.key, label: r.label })), { value: 'custom', label: tr('فترة مخصوصة') }]}
      />
      {picking ? (
        <CustomSheet
          today={today}
          start={value}
          onClose={() => setPicking(false)}
          onPick={(from, to) => {
            setPicking(false);
            onChange({ key: 'custom', label: tr('فترة مخصوصة'), from, to });
          }}
        />
      ) : null}
    </>
  );
}

function CustomSheet({ today, start, onClose, onPick }: { today: string; start: ReportRange; onClose: () => void; onPick: (from: string, to: string) => void }) {
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [side, setSide] = useState<'from' | 'to'>('from');
  const [month, setMonth] = useState(start.from.slice(0, 7));
  const first = `${month}-01`;
  // Weeks start on Saturday.
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 1) % 7;
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  while (days.length % 7) days.push(null);
  const move = (n: -1 | 1) => setMonth((n < 0 ? addDays(first, -1) : addDays(first, 31)).slice(0, 7));
  // As on the dashboard: no days still to come, and a year at most.
  const tooLong = to > addDays(from, 366);

  function pick(day: string) {
    if (side === 'from') {
      setFrom(day);
      if (to < day) setTo(day);
      setSide('to');
    } else {
      setTo(day);
      if (from > day) setFrom(day);
    }
  }

  return (
    <Sheet open onClose={onClose} title={tr('اختار الفترة')}>
      <Segmented
        value={side}
        onChange={(v) => {
          setSide(v);
          setMonth((v === 'from' ? from : to).slice(0, 7));
        }}
        options={[
          { value: 'from', label: tr('من {0}', formatDate(from)) },
          { value: 'to', label: tr('لحد {0}', formatDate(to)) },
        ]}
      />
      <View style={s.head}>
        <Arrow icon={currentLang() === 'en' ? 'chevron-back' : 'chevron-forward'} label={tr('الشهر اللي فات')} onPress={() => move(-1)} />
        <Text style={s.month}>{monthAr(first)}</Text>
        <Arrow icon={currentLang() === 'en' ? 'chevron-forward' : 'chevron-back'} label={tr('الشهر اللي بعده')} onPress={() => move(1)} disabled={month >= today.slice(0, 7)} />
      </View>
      <View style={s.grid}>
        {[tr('سبت'), tr('حد'), tr('اتنين'), tr('تلات'), tr('أربع'), tr('خميس'), tr('جمعة')].map((d) => (
          <Text key={d} style={[s.cell, s.weekday]}>
            {d}
          </Text>
        ))}
        {days.map((day, i) => {
          if (!day) return <View key={i} style={s.cell} />;
          const end = day === from || day === to;
          const future = day > today;
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityLabel={formatDate(day)}
              accessibilityState={{ selected: end, disabled: future }}
              disabled={future}
              onPress={() => pick(day)}
              style={[s.cell, s.day, day >= from && day <= to && s.inside, end && s.end]}
            >
              <Text style={[s.dayText, end && { color: colors.onSign }, future && { color: colors.lineStrong }]}>{Number(day.slice(8))}</Text>
            </Pressable>
          );
        })}
      </View>
      {tooLong ? <Muted>{tr('أقصى فترة سنة.')}</Muted> : null}
      <Btn grow title={tr('اعرض')} disabled={tooLong} onPress={() => onPick(from, to)} />
    </Sheet>
  );
}

function Arrow({ icon, label, onPress, disabled }: { icon: 'chevron-forward' | 'chevron-back'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={10} style={disabled && { opacity: 0.3 }}>
      <Ionicons name={icon} size={24} color={colors.accent} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontFamily: font.bold, fontSize: fontSize.lg, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, minHeight: 40 },
  weekday: { fontFamily: font.medium, fontSize: fontSize.xs, color: colors.muted, textAlign: 'center' },
  day: { alignItems: 'center', justifyContent: 'center' },
  inside: { backgroundColor: colors.signTint },
  end: { backgroundColor: colors.sign, borderRadius: radius.md },
  dayText: { fontFamily: font.medium, fontSize: fontSize.md, color: colors.ink, fontVariant: ['tabular-nums'] },
});
