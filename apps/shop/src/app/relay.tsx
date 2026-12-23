import { askSheet, getSupabase, useAutoRefresh, useHoldUpdate, useLoad } from '@mashaweer/mobile';
import { errorMessageAr, relayLinkCode } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { type Link, RelayLink } from '../screens/RelayLink';

async function loadLink(): Promise<{ link: Link; paid: boolean }> {
  const [link, paid] = await Promise.all([getSupabase().rpc('relay_link'), getSupabase().rpc('my_relay_plan')]);
  if (link.error ?? paid.error) throw link.error ?? paid.error;
  return { link: link.data![0] ?? null, paid: paid.data! };
}

export default function Relay() {
  const { latest, refresh } = useLoad(loadLink);
  const link = latest?.link;
  useAutoRefresh(refresh);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The code can't be shown again.
  useHoldUpdate(code !== null);

  async function make() {
    if (link && !(await askSheet({ icon: 'link-variant', title: 'تعمل كود جديد؟', lines: ['الكود القديم هيقف، وهتحتاج تحط الجديد في Relay.'], ok: 'أيوه، اعمل كود جديد', later: 'لأ' }))) return;
    setBusy(true);
    setError('');
    const { data, error: err } = await getSupabase().rpc('make_relay_key');
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    setCode(relayLinkCode(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, data));
    refresh();
  }

  async function remove() {
    if (!(await askSheet({ icon: 'link-variant-off', title: 'تفصل Relay؟', lines: ['هتأكد التحويلات بنفسك من دلوقتي.'], ok: 'أيوه، افصله', later: 'لأ' }))) return;
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().rpc('remove_relay_key');
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    setCode(null);
    refresh();
  }

  return (
    <RelayLink
      link={link}
      paid={latest?.paid ?? false}
      code={code}
      busy={busy}
      error={error}
      onMake={make}
      onShare={() => code && Share.share({ message: code }).catch(() => setError('المشاركة ما فتحتش. دوس على الكود دوسة طويلة وانسخه.'))}
      onRemove={remove}
      onSupport={() => router.push('/support')}
      onBack={() => router.back()}
      onRefresh={refresh}
    />
  );
}
