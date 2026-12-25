import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
import { router } from 'expo-router';
import { feeByTransfer, useShopFee } from '../lib/fee';
import { SubscriptionDetails, type Payment } from '../screens/SubscriptionDetails';

async function loadPayments(userId: string): Promise<Payment[]> {
  const supabase = getSupabase();
  const { data: shop } = await supabase.from('shops').select('id').eq('owner_id', userId).maybeSingle();
  if (!shop) return [];
  const { data } = await supabase
    .from('subscriptions')
    .select('id, amount_egp, starts_on, ends_on, method, with_relay')
    .eq('shop_id', shop.id)
    .order('ends_on', { ascending: false }).order('created_at', { ascending: false });
  return data ?? [];
}

export default function Subscription() {
  const { latest, refresh } = useLoad(loadPayments);
  useAutoRefresh(refresh);
  const { fee } = useShopFee(true);
  return (
    <SubscriptionDetails
      payments={latest}
      onBack={() => router.back()}
      renewAmount={feeByTransfer(fee) ? Number(fee!.fee_egp) : undefined}
      onRenew={() => router.push('/renew')}
    />
  );
}
