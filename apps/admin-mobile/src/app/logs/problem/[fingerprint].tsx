import { LOG_RANGES, type LogRange } from '@mashaweer/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { loadEvents } from '../../../lib/data';
import { useLive } from '../../../lib/live';
import { ProblemScreen } from '../../../screens/LogDetailScreen';

export default function ProblemPage() {
  const { fingerprint, range: wanted } = useLocalSearchParams<{ fingerprint: string; range?: string }>();
  const range: LogRange = wanted && wanted in LOG_RANGES ? (wanted as LogRange) : 'month';
  const { data, error } = useLive(() => loadEvents({ range, fingerprint, limit: 50 }), {
    tables: [],
    channel: 'admin-log-problem',
    key: `${fingerprint}:${range}`,
  });
  return (
    <ProblemScreen
      events={data}
      range={range}
      error={error}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/logs'))}
      onOpenSession={(id) => router.push({ pathname: '/logs/session/[id]', params: { id } })}
    />
  );
}
