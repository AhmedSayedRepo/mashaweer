import { colors } from '@mashaweer/mobile';
import { LOG_APP_AR, LOG_RANGES, logEventAr, logMessageAr, minutesAgoAr, type LogApp, type LogRange } from '@mashaweer/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { LogRow, Problem } from '../lib/data';
import { appName, LevelBadge, LogItem } from '../ui/logs';
import { AppHeader, Btn, Chips, Empty, Input, LoadError, Muted, Page, Row, Section, Segmented, Spinner } from '../ui/kit';

export type LogFilter = { view: 'problems' | 'events'; range: LogRange; app: LogApp | 'all'; q: string };

const APPS = Object.keys(LOG_APP_AR) as LogApp[];

/** Everything that happens in the apps, and why something went wrong. */
export function LogsScreen({
  filter,
  onFilter,
  problems,
  events,
  now,
  error,
  refreshing,
  onRefresh,
  onOpenProblem,
  onOpenSession,
}: {
  filter: LogFilter;
  onFilter: (f: LogFilter) => void;
  problems: Problem[] | null;
  events: LogRow[] | null;
  now: number;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenProblem: (fingerprint: string) => void;
  onOpenSession: (id: string) => void;
}) {
  const [q, setQ] = useState(filter.q);
  // Searching for a person or a code is about what happened to them, so it opens the events.
  const search = () => onFilter({ ...filter, q: q.trim(), view: q.trim() ? 'events' : filter.view });
  const rows = (problems ?? []).filter((p) => filter.app === 'all' || p.app === filter.app);
  const loaded = filter.view === 'problems' ? problems : events;
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <AppHeader title="السجل" meta="كل اللي بيحصل في التطبيقات، وأسباب أي مشكلة" />
      <Page refreshing={refreshing} onRefresh={onRefresh}>
        <Segmented
          value={filter.view}
          onChange={(view) => {
            if (view === 'problems') setQ('');
            onFilter({ ...filter, view, q: view === 'problems' ? '' : filter.q });
          }}
          options={[
            { value: 'problems', label: 'المشاكل' },
            { value: 'events', label: 'كل الأحداث' },
          ]}
        />
        <Chips
          value={filter.range}
          onChange={(range) => onFilter({ ...filter, range })}
          options={(Object.keys(LOG_RANGES) as LogRange[]).map((r) => ({ value: r, label: LOG_RANGES[r].label }))}
        />
        <Chips
          value={filter.app}
          onChange={(app) => onFilter({ ...filter, app })}
          options={[{ value: 'all', label: 'كل التطبيقات' }, ...APPS.map((a) => ({ value: a, label: LOG_APP_AR[a] }))]}
        />
        <Input label="دوّر" value={q} onChange={setQ} onSubmit={search} placeholder="رقم موبايل، اسم، أو كود المشكلة" />
        <Btn small variant="quiet" icon="search" title="دوّر في السجل" onPress={search} />
        <LoadError show={!!error} />
        {!loaded ? (
          error ? null : <Spinner />
        ) : filter.view === 'problems' ? (
          <Section title="المشاكل" count={rows.length}>
            {rows.length === 0 ? <Empty title="مفيش مشاكل متسجّلة في الفترة دي" /> : null}
            {rows.map((p) => (
              <Row
                key={p.fingerprint}
                testID="log-problem"
                title={logEventAr(p.event)}
                badge={<LevelBadge level={p.level} />}
                lines={[appName(p.app), logMessageAr(p.event, p.message) ?? p.message, `حصلت ${p.times} مرة عند ${p.people} شخص · آخرها ${minutesAgoAr(p.last_at, now)}`]}
                onPress={() => onOpenProblem(p.fingerprint)}
              />
            ))}
          </Section>
        ) : (
          <Section title="الأحداث" count={events!.length}>
            {events!.length === 0 ? <Empty icon="search-outline" title={filter.q ? 'مفيش حاجة بالبحث ده في الفترة دي' : 'لسه مفيش أحداث متسجّلة'} /> : null}
            {events!.map((e) => (
              <LogItem key={e.id} row={e} onSession={onOpenSession} />
            ))}
          </Section>
        )}
        {filter.view === 'events' && events?.length === 200 ? <Muted>دي أحدث 200 حاجة. دوّر أو قلّل الفترة عشان توصل للأقدم.</Muted> : null}
      </Page>
    </View>
  );
}
