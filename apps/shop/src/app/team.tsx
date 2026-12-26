import { getSupabase, useAutoRefresh, useHoldUpdate, useLoad } from '@mashaweer/mobile';
import { errorMessageAr, normalizeEgyptPhone, tr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ShopTeam, type Employee } from '../screens/ShopTeam';

async function loadStaff(): Promise<Employee[]> {
  const { data, error } = await getSupabase().from('shop_staff').select('id, name, phone, user_id').order('created_at');
  if (error) throw error;
  return data;
}

export default function Team() {
  const { latest: staff, refresh } = useLoad(loadStaff);
  useAutoRefresh(refresh);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useHoldUpdate(name !== '' || phone !== '' || busy);

  async function add() {
    const normalized = normalizeEgyptPhone(phone);
    if (!name.trim()) return setError(tr('اكتب اسم الموظف.'));
    if (!normalized) return setError(tr('رقم الموبايل مش صحيح.'));
    setBusy(true);
    setError('');
    const { error: err } = await getSupabase().rpc('add_shop_staff', { p_phone: normalized, p_name: name });
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    setName('');
    setPhone('');
    refresh();
  }

  async function remove(id: string) {
    setError('');
    const { error: err } = await getSupabase().rpc('remove_shop_staff', { p_staff: id });
    if (err) setError(errorMessageAr(err));
    refresh();
  }

  return (
    <ShopTeam
      staff={staff}
      name={name}
      phone={phone}
      onName={setName}
      onPhone={setPhone}
      onAdd={add}
      onRemove={remove}
      error={error}
      busy={busy}
      onBack={() => router.back()}
      onRefresh={refresh}
    />
  );
}
