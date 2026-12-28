import { router } from 'expo-router';
import { loadWeekly } from '../lib/data';
import { useLive } from '../lib/live';
import { WeeklyScreen } from '../screens/WeeklyScreen';

export default function Weekly() {
  const { data, error, refresh, refreshing } = useLive(loadWeekly, { tables: [], channel: 'admin-weekly', pollMs: 60000 });
  return <WeeklyScreen report={data} error={error} refreshing={refreshing} onRefresh={refresh} onBack={() => router.back()} />;
}
