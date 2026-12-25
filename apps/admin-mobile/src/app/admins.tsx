import { loadAdmins } from '../lib/data';
import { useLive } from '../lib/live';
import { AdminsScreen } from '../screens/AdminsScreen';

export default function AdminsPage() {
  const { data, error, reload, refresh, refreshing } = useLive(loadAdmins, { tables: [], channel: 'admin-admins', pollMs: 60000 });
  return <AdminsScreen data={data} error={error} refreshing={refreshing} onRefresh={refresh} onChanged={reload} />;
}
