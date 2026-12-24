import { router, useLocalSearchParams } from 'expo-router';
import { loadSession } from '../../../lib/data';
import { useLive } from '../../../lib/live';
import { SessionScreen } from '../../../screens/LogDetailScreen';

export default function SessionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useLive(() => loadSession(id), { tables: [], channel: 'admin-log-session', key: id });
  return <SessionScreen id={id} events={data} error={error} onBack={() => (router.canGoBack() ? router.back() : router.replace('/logs'))} />;
}
