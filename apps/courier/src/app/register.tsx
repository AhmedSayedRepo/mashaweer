import { ZonePicker, getSupabase, useBackToSignIn, useHoldUpdate } from '@mashaweer/mobile';
import { errorMessageAr, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { CourierRegister } from '../screens/CourierRegister';

export default function Register() {
  useHoldUpdate();
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [zone, setZone] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const leave = useBackToSignIn(busy);

  async function submit() {
    if (name.trim().length < 2) return setError(tr('اكتب اسمك.'));
    if (!plate.trim()) return setError(tr('اكتب رقم الموتوسيكل.'));
    if (!zone) return setError(tr('اختار المنطقة اللي هتشتغل فيها.'));
    setBusy(true);
    setError('');
    const { error } = await getSupabase().rpc('register_courier', { p_plate: plate.trim(), p_zone: zone });
    if (!error) {
      const { data } = await getSupabase().auth.getUser();
      if (data.user) await getSupabase().from('profiles').update({ full_name: name.trim() }).eq('id', data.user.id);
    }
    setBusy(false);
    if (error) return setError(errorMessageAr(error));
    router.replace('/');
  }

  return (
    <CourierRegister
      name={name}
      onName={setName}
      plate={plate}
      onPlate={setPlate}
      zonePicker={<ZonePicker value={zone} onChange={setZone} />}
      error={error}
      busy={busy}
      onSubmit={submit}
      onBack={leave}
    />
  );
}
