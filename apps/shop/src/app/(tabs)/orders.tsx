import { getSupabase } from '@mashaweer/mobile';
import { errorMessageAr } from '@mashaweer/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useShopCash } from '../../lib/cash';
import { useMonths, useOrderHistory } from '../../lib/history';
import { OrderHistory } from '../../screens/OrderHistory';

export default function Orders() {
  const { items, error, reload } = useOrderHistory();
  const { items: cash, reload: reloadCash } = useShopCash();
  const { months, refresh } = useMonths();
  const [rateError, setRateError] = useState('');

  async function rate(id: string, stars: number) {
    setRateError('');
    const { error: err } = await getSupabase().rpc('rate_courier', { p_order: id, p_stars: stars });
    if (err) setRateError(errorMessageAr(err));
    await reload();
  }

  return (
    <OrderHistory
      orders={items}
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
