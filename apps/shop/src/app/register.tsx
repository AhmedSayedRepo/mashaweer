import { ZonePicker, getSupabase, logError, useAutoRefresh, useBackToSignIn, useHoldUpdate, useLoad } from '@mashaweer/mobile';
import { errorMessageAr, normalizeEgyptPhone, tr } from '@mashaweer/shared';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { describePoint } from '../lib/places';
import { ShopRegister, type ShopForm } from '../screens/ShopRegister';

async function loadInvites() {
  const { data, error } = await getSupabase().rpc('my_shop_invites');
  if (error) throw error;
  return data;
}

/** The name, kind and zone the admin wrote when they added this number. */
async function loadAdded() {
  const { data, error } = await getSupabase().rpc('my_account_invite');
  if (error) throw error;
  return data[0] ?? null;
}

export default function Register() {
  useHoldUpdate();
  const { latest: invites, refresh } = useLoad(loadInvites);
  useAutoRefresh(refresh);
  const [form, setForm] = useState<ShopForm>({ name: '', category: '', phone: '', address: '' });
  const [zone, setZone] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const { latest: added } = useLoad(loadAdded);
  const [filled, setFilled] = useState(false);
  if (added && !filled) {
    setFilled(true);
    setForm((f) => ({ ...f, name: f.name || added.name, category: f.category || added.category }));
    setZone((z) => z ?? added.zone_id);
  }
  // The address the app wrote from the point; what the shop typed itself stays.
  const written = useRef('');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const leave = useBackToSignIn(busy);

  async function useCurrentLocation() {
    setLocating(true);
    setError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError(tr('محتاجين إذن الموقع عشان نحدد مكان المحل.'));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const at = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCoords(at);
      const found = await describePoint(at);
      const before = written.current;
      written.current = found;
      setForm((f) => (f.address.trim() && f.address !== before ? f : { ...f, address: found }));
    } catch (e) {
      logError('location.failed', e, undefined, 'warn');
      setError(tr('مقدرناش نحدد المكان. اتأكد إن الـ GPS شغال.'));
    } finally {
      setLocating(false);
    }
  }

  async function submit() {
    const { name, category, phone, address } = form;
    if (!name.trim()) return setError(tr('اكتب اسم المحل.'));
    const shopPhone = phone.trim() ? normalizeEgyptPhone(phone) : null;
    if (phone.trim() && !shopPhone) return setError(tr('رقم تليفون المحل مش صحيح.'));
    if (!coords) return setError(tr('حدد مكان المحل وإنت جوه المحل.'));
    if (!zone) return setError(tr('اختار المنطقة.'));
    setBusy(true);
    setError('');
    const { error } = await getSupabase().rpc('register_shop', {
      p_name: name.trim(),
      p_category: category.trim() || 'other',
      p_lng: coords.lng,
      p_lat: coords.lat,
      p_address: address.trim(),
      p_zone: zone,
      p_phone: shopPhone ?? undefined,
    });
    setBusy(false);
    if (error) return setError(errorMessageAr(error));
    router.replace('/');
  }

  async function join(id: string) {
    setBusy(true);
    setError('');
    const { error } = await getSupabase().rpc('accept_shop_invite', { p_invite: id });
    setBusy(false);
    refresh();
    if (error) return setError(errorMessageAr(error));
    router.replace('/');
  }

  return (
    <ShopRegister
      invites={invites ?? []}
      onJoin={join}
      form={form}
      onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      located={!!coords}
      locating={locating}
      onLocate={useCurrentLocation}
      zonePicker={<ZonePicker value={zone} onChange={setZone} />}
      error={error}
      busy={busy}
      onSubmit={submit}
      onBack={leave}
    />
  );
}
