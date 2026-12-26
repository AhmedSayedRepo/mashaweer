import { askSheet, getSupabase, useAutoRefresh, useLoad, useRelayPairing } from '@mashaweer/mobile';
import { errorMessageAr, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { type Link, RelayLink } from '../screens/RelayLink';

async function loadLink(): Promise<{ link: Link; paid: boolean }> {
  const [link, paid] = await Promise.all([getSupabase().rpc('relay_link'), getSupabase().rpc('my_relay_plan')]);
  if (link.error ?? paid.error) throw link.error ?? paid.error;
  return { link: link.data![0] ?? null, paid: paid.data! };
}

async function makeTicket() {
  const { data, error } = await getSupabase().rpc('make_relay_pairing');
  return error ? { error: errorMessageAr(error) } : { ticket: data };
}

export default function Relay() {
  const { latest, refresh } = useLoad(loadLink);
  const link = latest?.link;
  useAutoRefresh(refresh);
  const pairing = useRelayPairing(makeTicket, link?.created_at, refresh);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (!(await askSheet({ icon: 'link-variant-off', title: tr('تفصل Relay؟'), lines: [tr('هتأكد التحويلات بنفسك من دلوقتي.')], ok: tr('أيوه، افصله'), later: tr('لأ') }))) return;
    setRemoving(true);
    setError('');
    const { error: err } = await getSupabase().rpc('remove_relay_key');
    setRemoving(false);
    if (err) return setError(errorMessageAr(err));
    pairing.hide();
    refresh();
  }

  return (
    <RelayLink
      link={link}
      paid={latest?.paid ?? false}
      qr={pairing.qr}
      busy={pairing.busy || removing}
      error={error || pairing.error}
      onOpen={() => void pairing.open()}
      onShowQr={() => void pairing.show()}
      onHideQr={pairing.hide}
      onRemove={remove}
      onSupport={() => router.push('/support')}
      onBack={() => router.back()}
      onRefresh={refresh}
    />
  );
}
