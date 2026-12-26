import { colors, font, fontSize, radius, space } from '@mashaweer/mobile';
import { eventReport, LOG_APP_AR, LOG_LEVEL_AR, logEventAr, logMessageAr, splitData, whoIs, type LogApp, type LogLevel, tr } from '@mashaweer/shared';
import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import type { LogRow } from '../lib/data';
import { formatClock, formatLogTime } from '../lib/logFormat';
import type { Tone } from '../lib/format';
import { Badge, Btn, kit } from './kit';

const LEVEL_TONE: Record<LogLevel, Tone> = { info: 'none', warn: 'warn', error: 'bad', fatal: 'bad' };
export const appName = (app: string) => LOG_APP_AR[app as LogApp] ?? app;

export function LevelBadge({ level }: { level: string }) {
  return <Badge tone={LEVEL_TONE[level as LogLevel] ?? 'none'}>{LOG_LEVEL_AR[level as LogLevel] ?? level}</Badge>;
}

/** Technical text stays left to right and exactly as recorded. */
export function Raw({ children }: { children: string }) {
  if (!children || children === 'ok') return null;
  return (
    <Text selectable style={s.raw}>
      {children}
    </Text>
  );
}

/** One event: what happened, to whom and where, with the technical details folded away. */
export function LogItem({ row, inSession, onSession }: { row: LogRow; inSession?: boolean; onSession?: (id: string) => void }) {
  const { stack, steps, rest } = splitData(row.data);
  const hint = logMessageAr(row.event, row.message);
  const problem = row.level !== 'info';
  const hasDetails = problem || Object.keys(rest).length > 0;
  const [open, setOpen] = useState(!inSession && row.level === 'fatal');
  const session = row.session_id;
  return (
    <View testID="log-item" style={[s.item, problem && s.problem]}>
      <Text style={s.time}>{formatLogTime(row.occurred_at)}</Text>
      <View style={kit.inline}>
        {problem ? <LevelBadge level={row.level} /> : null}
        <Text style={s.title}>{logEventAr(row.event)}</Text>
      </View>
      {hint ? <Text style={s.hint}>{hint}</Text> : <Raw>{row.message}</Raw>}
      {!inSession ? <Text style={s.meta}>{[appName(row.app), whoIs(row), row.screen].filter(Boolean).join(' · ')}</Text> : null}
      {hasDetails || (session && onSession) ? (
        <View style={kit.inline}>
          {hasDetails ? <Btn small variant="quiet" icon={open ? 'chevron-up' : 'chevron-down'} title={tr('التفاصيل')} onPress={() => setOpen(!open)} /> : null}
          {session && onSession ? <Btn small variant="quiet" icon="footsteps-outline" title={tr('شوف عمل إيه قبلها')} onPress={() => onSession(session)} /> : null}
        </View>
      ) : null}
      {open && hasDetails ? (
        <View style={s.details}>
          {hint ? <Raw>{row.message}</Raw> : null}
          {steps.length > 0 ? (
            <>
              <Text style={s.sub}>{tr('آخر خطوات قبلها')}</Text>
              <Raw>{steps.map((x) => `${formatClock(x.at)}  ${x.what}`).join('\n')}</Raw>
            </>
          ) : null}
          {Object.keys(rest).length > 0 ? <Raw>{JSON.stringify(rest, null, 1)}</Raw> : null}
          {stack ? <Raw>{stack}</Raw> : null}
          <Text style={s.meta}>{[row.device, row.app_version ? `v${row.app_version}` : null].filter(Boolean).join(' · ')}</Text>
          {problem ? <Btn small variant="quiet" icon="share-outline" title={tr('ابعت التفاصيل')} onPress={() => void Share.share({ message: eventReport(row) })} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  item: { paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: 1, borderTopColor: colors.line, gap: space[1] },
  problem: { borderStartWidth: 3, borderStartColor: colors.danger },
  time: { fontFamily: font.regular, fontSize: fontSize.xs, color: colors.muted, fontVariant: ['tabular-nums'] },
  title: { fontFamily: font.semibold, fontSize: fontSize.md, color: colors.ink, flexShrink: 1 },
  hint: { fontFamily: font.regular, fontSize: fontSize.md, lineHeight: 21, color: colors.inkSoft },
  meta: { fontFamily: font.regular, fontSize: fontSize.sm, lineHeight: 20, color: colors.muted },
  raw: { fontFamily: 'monospace', fontSize: 12, lineHeight: 18, color: colors.inkSoft, textAlign: 'left', writingDirection: 'ltr' },
  details: { gap: space[2], backgroundColor: colors.well, borderRadius: radius.md, padding: space[3] },
  sub: { fontFamily: font.semibold, fontSize: fontSize.sm, color: colors.ink },
});
