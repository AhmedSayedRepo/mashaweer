import { router } from 'expo-router';
import { useState } from 'react';
import { loadEvents, loadProblems } from '../../lib/data';
import { useLive } from '../../lib/live';
import { useNow } from '../../lib/useNow';
import { LogsScreen, type LogFilter } from '../../screens/LogsScreen';

export default function Logs() {
  const [filter, setFilter] = useState<LogFilter>({ view: 'problems', range: 'week', app: 'all', q: '' });
  // The app filter of the problems is applied on the screen; the events are asked for by app.
  const key = filter.view === 'problems' ? `problems:${filter.range}` : `events:${filter.range}:${filter.app}:${filter.q}`;
  const { data, error, refresh, refreshing } = useLive(
    async () =>
      filter.view === 'problems'
        ? { key, problems: await loadProblems(filter.range), events: null }
        : { key, problems: null, events: await loadEvents({ range: filter.range, app: filter.app === 'all' ? undefined : filter.app, q: filter.q }) },
    { tables: [], channel: 'admin-logs', pollMs: 30000, key },
  );
  const now = useNow();
  // Not the last search's answer under the new one.
  const mine = data?.key === key ? data : null;
  return (
    <LogsScreen
      filter={filter}
      onFilter={setFilter}
      problems={mine?.problems ?? null}
      events={mine?.events ?? null}
      now={now}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpenProblem={(fingerprint) => router.push({ pathname: '/logs/problem/[fingerprint]', params: { fingerprint, range: filter.range } })}
      onOpenSession={(id) => router.push({ pathname: '/logs/session/[id]', params: { id } })}
    />
  );
}
