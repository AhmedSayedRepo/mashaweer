import { getSupabase } from '@mashaweer/mobile';
import { errorMessageAr, isDay } from '@mashaweer/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useShopCash } from '../../lib/cash';
import { useMonths, useOrderHistory } from '../../lib/history';
import { type Only, OrderHistory } from '../../screens/OrderHistory';

export default function Orders() {
  const { items, error, reload } = useOrderHistory();
  const { items: cash, reload: reloadCash } = useShopCash();
  const { months, refresh } = useMonths();
  const [rateError, setRateError] = useState('');
  // A figure tapped on another tab says which orders to show; `at` is new on every press.
  const { day, phone, at } = useLocalSearchParams<{ day?: string; phone?: string; at?: string }>();
  const [only, setOnly] = useState<Only | null>(null);
  useEffect(() => {
    setOnly(isDay(day) ? { day } : phone ? { phone } : null);
  }, [at, day, phone]);

  async function rate(id: string, stars: number) {
    setRateError('');
    const { error: err } = await getSupabase().rpc('rate_courier', { p_order: id, p_stars: stars });
    if (err) setRateError(errorMessageAr(err));
    await reload();
  }

  return (
    <OrderHistory
      orders={items}
      only={only}
      onOnly={setOnly}
      months={months}
      failed={error}
      error={rateError}
      cash={Object.fromEntries((cash ?? []).map((r) => [r.order_id, r]))}
      onCash={() => router.push('/cash')}
      onRate={rate}
      onComplain={(o) => router.push({ pathname: '/support', params: { order: o.id, label: o.dropoff_address } })}
      onRefresh={() => {
        refresh();
        reloadCash();
        return reload();
      }}
    />
  );
}
