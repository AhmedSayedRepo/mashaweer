import { getSupabase, useLoad } from '@mashaweer/mobile';
import { errorMessageAr, normalizeEgyptPhone, parseLatLng, toWesternDigits } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import type { Point } from '../screens/maps';
import { RequestCourier, type RequestForm } from '../screens/RequestCourier';

async function loadShopPoint(): Promise<Point | null> {
  const { data } = await getSupabase().rpc('my_shop_location');
  const row = data?.[0];
  return row?.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng } : null;
}

const EMPTY: RequestForm = { address: '', customerPhone: '', customerName: '', fee: '25', orderValue: '', location: '', note: '' };

export default function Request() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<Point | null>(null);
  const { data: shop } = useLoad(loadShopPoint);

  async function submit() {
    const phone = normalizeEgyptPhone(form.customerPhone);
    const fee = Number(toWesternDigits(form.fee));
    const value = form.orderValue.trim() ? Number(toWesternDigits(form.orderValue)) : 0;
    if (form.address.trim().length < 5) return setError('اكتب عنوان التوصيل بالتفصيل.');
    if (!phone) return setError('رقم موبايل العميل مش صحيح.');
    if (!(fee >= 0)) return setError('اكتب رسوم التوصيل بالأرقام.');
    if (!(value >= 0)) return setError('اكتب قيمة الأوردر بالأرقام.');
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().rpc('request_courier', {
      p_dropoff_address: form.address.trim(),
      p_customer_phone: phone,
      p_delivery_fee: fee,
      p_order_value: value,
      p_customer_name: form.customerName.trim(),
      p_note: form.note.trim(),
      ...(pin ? { p_dropoff_lat: pin.lat, p_dropoff_lng: pin.lng } : {}),
    });
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    router.back();
  }

  return (
    <RequestCourier
      form={form}
      onChange={(patch) => {
        setForm((f) => ({ ...f, ...patch }));
        // A pasted link moves the pin to where it points.
        if (patch.location !== undefined) {
          const found = parseLatLng(patch.location);
          if (found) setPin(found);
        }
      }}
      pinFound={form.location.trim() ? !!parseLatLng(form.location) : null}
      shop={shop ?? null}
      pin={pin}
      onPick={setPin}
      error={error}
      busy={busy}
      onSubmit={submit}
      onBack={() => router.back()}
    />
  );
}
