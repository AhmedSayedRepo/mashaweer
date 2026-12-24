import { loadSecurity } from '../lib/data';
import { useLive } from '../lib/live';
import { SecurityScreen } from '../screens/SecurityScreen';

export default function SecurityPage() {
  const { data, error, reload, refresh, refreshing } = useLive(loadSecurity, { tables: [], channel: 'admin-security', pollMs: 60000 });
  return <SecurityScreen data={data} error={error} refreshing={refreshing} onRefresh={refresh} onChanged={reload} />;
}
