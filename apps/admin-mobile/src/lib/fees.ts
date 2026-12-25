// Transfers that pay Mashaweer, customers' transfers to shops, and what each shop pays a month.
import { getSupabase } from '@mashaweer/mobile';
import { type Database, errorMessageAr, relayLinkCode, toWesternDigits } from '@mashaweer/shared';

export type FeeTransfer = Database['public']['Functions']['admin_fee_transfers']['Returns'][number];
export type CustomerTransfer = Database['public']['Functions']['admin_shop_transfers']['Returns'][number];
type Result = Promise<string | null>;

const fail = (error: { message?: string; code?: string } | null) => (error ? errorMessageAr(error) : null);
/** A typed amount, or NaN. */
export const amountOf = (v: string) => (v.trim() ? Number(toWesternDigits(v).replace('٫', '.').replace(',', '.')) : NaN);

export async function loadTransfers() {
  const supabase = getSupabase();
  const [fees, customers] = await Promise.all([supabase.rpc('admin_fee_transfers'), supabase.rpc('admin_shop_transfers')]);
  if (fees.error ?? customers.error) throw fees.error ?? customers.error;
  return { fees: fees.data ?? [], customers: customers.data ?? [] };
}
export type TransfersData = Awaited<ReturnType<typeof loadTransfers>>;

export const feeFile = (t: Pick<FeeTransfer, 'sent_by' | 'id'>) => `fee/${t.sent_by}/${t.id}`;

export async function confirmFee(id: string): Result {
  const { error } = await getSupabase().rpc('admin_confirm_fee_transfer', { p_id: id });
  return fail(error);
}

export async function refuseFee(id: string): Result {
  const { error } = await getSupabase().rpc('admin_refuse_fee_transfer', { p_id: id });
  return fail(error);
}

/** Every shop that works, with its monthly amount, and the number shops send it to. */
export async function loadShopFees() {
  const supabase = getSupabase();
  const [shops, fees, settings, superAdmin] = await Promise.all([
    supabase.from('shops').select('id, name, status').neq('status', 'suspended').order('name'),
    supabase.from('shop_fees').select('shop_id, amount_egp, with_relay'),
    supabase.from('app_settings').select('key, value').in('key', ['shop_transfer_number', 'shop_transfer_link']),
    supabase.rpc('is_super_admin'),
  ]);
  if (shops.error ?? fees.error ?? settings.error) throw shops.error ?? fees.error ?? settings.error;
  const byShop = new Map((fees.data ?? []).map((f) => [f.shop_id, f]));
  const text = (key: string) => String(settings.data?.find((r) => r.key === key)?.value ?? '');
  return {
    shops: (shops.data ?? []).map((s) => ({ id: s.id, name: s.name, fee: byShop.get(s.id) ?? null })),
    number: text('shop_transfer_number'),
    link: text('shop_transfer_link'),
    canSetNumber: !!superAdmin.data,
  };
}
export type ShopFeesData = Awaited<ReturnType<typeof loadShopFees>>;
export type ShopWithFee = ShopFeesData['shops'][number];

/** A null amount removes the shop's. */
export async function setShopFee(shopId: string, amount: number | null, withRelay: boolean): Result {
  if (amount !== null && !(amount > 0)) return 'اكتب المبلغ الشهري.';
  // The database takes null: the generated type doesn't say so.
  const { error } = await getSupabase().rpc('admin_set_shop_fee', { p_shop: shopId, p_amount: amount as number, p_with_relay: withRelay });
  return fail(error);
}

export async function saveShopPayTo(number: string, link: string): Result {
  const { error } = await getSupabase().rpc('admin_save_shop_transfer_settings', { p_number: toWesternDigits(number), p_link: link });
  return fail(error);
}

export async function saveCourierPayTo(fee: number, number: string, link: string): Result {
  if (!(fee >= 0)) return 'اكتب رسوم اليوم.';
  const { error } = await getSupabase().rpc('admin_save_transfer_settings', { p_fee: fee, p_number: toWesternDigits(number), p_link: link });
  return fail(error);
}

/** The code to paste in Relay, shown once. */
export async function makeAdminRelayCode(): Promise<{ code: string } | { error: string }> {
  const { data, error } = await getSupabase().rpc('make_admin_relay_key');
  if (error) return { error: errorMessageAr(error) };
  return { code: relayLinkCode(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, data) };
}

export async function removeAdminRelay(): Result {
  const { error } = await getSupabase().rpc('remove_admin_relay_key');
  return fail(error);
}

/** Today's fee as the settings have it, for the form that records one by hand. */
export async function loadDayFee(): Promise<number | null> {
  const { data } = await getSupabase().from('app_settings').select('value').eq('key', 'day_pass_fee_egp').maybeSingle();
  const fee = Number(data?.value);
  return fee > 0 ? fee : null;
}
