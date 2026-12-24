import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { loadSettings } from '../../lib/data';
import { useLive } from '../../lib/live';
import { SettingsScreen } from '../../screens/SettingsScreen';

export default function Settings() {
  const { data, error, reload, refresh, refreshing } = useLive(loadSettings, { tables: [], channel: 'admin-settings', pollMs: 60000 });
  // Coming back from a zone: show what was saved there.
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return (
    <SettingsScreen
      data={data}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
      onChanged={reload}
      onOpenZone={(id) => router.push({ pathname: '/settings/zone/[id]', params: { id } })}
    />
  );
}
