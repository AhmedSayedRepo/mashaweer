import { Body, Button, ErrorText, Field, Screen, Title, ZonePicker, getSupabase } from '@mashaweer/mobile';
import { errorMessageAr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';

export default function Register() {
  const [plate, setPlate] = useState('');
  const [zone, setZone] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!plate.trim()) return setError('اكتب رقم الموتوسيكل.');
    if (!zone) return setError('اختار المنطقة اللي هتشتغل فيها.');
    setBusy(true);
    setError('');
    const { error } = await getSupabase().rpc('register_courier', { p_plate: plate.trim(), p_zone: zone });
    setBusy(false);
    if (error) return setError(errorMessageAr(error));
    router.replace('/');
  }

  return (
    <Screen>
      <Title>سجّل كطيار</Title>
      <Body muted>البيانات دي بتروح للإدارة تراجعها. صور البطاقة والرخصة هنطلبها في الخطوة الجاية.</Body>
      <Field testID="plate-input" label="رقم الموتوسيكل" value={plate} onChangeText={setPlate} />
      <ZonePicker value={zone} onChange={setZone} />
      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title="سجّل" onPress={submit} loading={busy} />
    </Screen>
  );
}
