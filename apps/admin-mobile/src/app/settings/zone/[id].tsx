import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { colors, glass } from '@mashaweer/mobile';
import { loadSettings } from '../../../lib/data';
import { useLive } from '../../../lib/live';
import { ZoneScreen } from '../../../screens/ZoneScreen';
import { AppHeader, Note, Spinner } from '../../../ui/kit';
import { tr } from '@mashaweer/shared';

/** One zone, or a new one. The form keeps what is being drawn, whatever a later load brings. */
export default function ZonePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useLive(loadSettings, { tables: [], channel: 'admin-zone', pollMs: 600000 });
  const zone = data?.zones.find((z) => z.id === id) ?? null;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  if (id !== 'new' && !zone) {
    return (
      <View style={{ flex: 1, ...glass.page }}>
        <AppHeader title={tr('منطقة')} onBack={back} />
        {!data && !error ? <Spinner /> : <Note tone="warn">{error ? tr('مقدرناش نجيب المنطقة.') : tr('المنطقة دي مش موجودة.')}</Note>}
      </View>
    );
  }
  return <ZoneScreen zone={zone} onBack={back} onSaved={() => {}} />;
}
