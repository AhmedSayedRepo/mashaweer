import { Body, Button, ErrorText, Field, Screen, Title, ZonePicker, getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, normalizeEgyptPhone } from '@mashaweer/shared';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';

export default function Register() {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function useCurrentLocation() {
    setLocating(true);
    setError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('محتاجين إذن الموقع عشان نحدد مكان المحل.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      setError('مقدرناش نحدد المكان. اتأكد إن الـ GPS شغال.');
    } finally {
      setLocating(false);
    }
  }

  async function submit() {
    if (!name.trim()) return setError('اكتب اسم المحل.');
    const shopPhone = phone.trim() ? normalizeEgyptPhone(phone) : null;
    if (phone.trim() && !shopPhone) return setError('رقم تليفون المحل مش صحيح.');
    if (!address.trim()) return setError('اكتب عنوان المحل.');
    if (!coords) return setError('حدد مكان المحل وإنت جوه المحل.');
    if (!zone) return setError('اختار المنطقة.');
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

  return (
    <Screen>
      <Title>سجّل محلك</Title>
      <Body muted>بعد التسجيل الإدارة هتكلمك تتفقوا على الاشتراك وتفعّل الحساب.</Body>
      <Field testID="shop-name" label="اسم المحل" value={name} onChangeText={setName} />
      <Field
        testID="shop-category"
        label="نوع النشاط"
        placeholder="صيدلية، سوبر ماركت، مطعم..."
        value={category}
        onChangeText={setCategory}
      />
      <Field
        testID="shop-phone"
        label="تليفون المحل (اختياري)"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />
      <Field
        testID="shop-address"
        label="العنوان"
        placeholder="الشارع، علامة مميزة"
        value={address}
        onChangeText={setAddress}
      />
      <Button
        testID="use-location"
        variant="secondary"
        title={coords ? 'اتحدد المكان ✓ (اضغط تاني لو اتحركت)' : 'حدد مكان المحل من موبايلي'}
        onPress={useCurrentLocation}
        loading={locating}
      />
      <ZonePicker value={zone} onChange={setZone} />
      <ErrorText>{error}</ErrorText>
      <Button testID="register-submit" title="سجّل المحل" onPress={submit} loading={busy} />
    </Screen>
  );
}
