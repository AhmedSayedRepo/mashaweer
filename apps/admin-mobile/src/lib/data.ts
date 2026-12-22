import { getSupabase } from '@mashaweer/mobile';
import { cairoToday, errorMessageAr, type AdminReport, type Database, type Enums } from '@mashaweer/shared';

/**
 * The admin app reads the same data as the web dashboard (apps/admin/src/lib/data.ts), from the
 * phone with the admin's own session. RLS and the admin_* functions check is_admin() on the server.
 */

const ORDER_COLUMNS =
  'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, dropoff_address, delivery_fee_egp, order_value_egp, shop_id, courier_id, shops(name, phone, profiles(phone)), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))';

export async function loadNetwork() {
  const supabase = getSupabase();
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles, staff] = await Promise.all([
    supabase
      .from('shops')
      .select('id, owner_id, name, category, status, address_text, phone, zones(name), profiles(phone)')
      .order('created_at'),
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, national_id_path, license_path, zones(name), profiles(full_name, phone)',
      )
      .order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on').order('ends_on', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase.from('orders').select(ORDER_COLUMNS).order('requested_at', { ascending: false }).limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
    supabase.from('shop_staff').select('user_id').not('user_id', 'is', null),
  ]);
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error ?? staff.error;
  if (error) throw error;

  const latestSub = new Map<string, string>();
  for (const s of subs.data ?? []) if (!latestSub.has(s.shop_id)) latestSub.set(s.shop_id, s.ends_on);
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));
  // Accounts that signed in but never registered: usually someone who opened the wrong app first.
  const inShops = new Set([...(shops.data ?? []).map((s) => s.owner_id), ...(staff.data ?? []).map((s) => s.user_id)]);
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) =>
    p.role === 'shop' ? !inShops.has(p.id) : !courierIds.has(p.id),
  );

  return {
    today,
    shops: shops.data ?? [],
    couriers: couriers.data ?? [],
    orders: orders.data ?? [],
    unregistered,
    latestSub,
    paidToday,
  };
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>;
export type Shop = Network['shops'][number];
export type Courier = Network['couriers'][number];
export type Order = Network['orders'][number];
export type Unregistered = Network['unregistered'][number];

export type MapCourier = Database['public']['Functions']['admin_map_couriers']['Returns'][number];
export type MapOrder = Database['public']['Functions']['admin_map_orders']['Returns'][number];

export async function loadMap() {
  const supabase = getSupabase();
  const [couriers, orders] = await Promise.all([
    supabase.rpc('admin_map_couriers'),
    supabase.rpc('admin_map_orders'),
  ]);
  if (couriers.error ?? orders.error) throw couriers.error ?? orders.error;
  return { couriers: couriers.data ?? [], orders: orders.data ?? [] };
}
export type MapData = Awaited<ReturnType<typeof loadMap>>;

export async function loadReport(from: string, to: string): Promise<AdminReport> {
  const { data, error } = await getSupabase().rpc('admin_report', { p_from: from, p_to: to });
  if (error) throw error;
  return data as unknown as AdminReport;
}

/** One shop with its subscriptions and latest orders. */
export async function loadShop(id: string) {
  const supabase = getSupabase();
  const [shop, subs, orders, customers] = await Promise.all([
    supabase
      .from('shops')
      .select('id, name, category, status, address_text, phone, created_at, zones(name), profiles(phone)')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('subscriptions')
      .select('id, amount_egp, starts_on, ends_on, method, created_at')
      .eq('shop_id', id)
      .order('ends_on', { ascending: false }),
    supabase
      .from('orders')
      .select(ORDER_COLUMNS)
      .eq('shop_id', id)
      .order('requested_at', { ascending: false })
      .limit(30),
    supabase.rpc('admin_shop_customer_count', { p_shop: id }),
  ]);
  if (shop.error ?? subs.error ?? orders.error) throw shop.error ?? subs.error ?? orders.error;
  return {
    shop: shop.data,
    subs: subs.data ?? [],
    orders: orders.data ?? [],
    customers: customers.data ?? 0,
  };
}
export type ShopDetail = Awaited<ReturnType<typeof loadShop>>;

/** One courier with signed links to their documents, day passes and latest orders. */
export async function loadCourier(id: string) {
  const supabase = getSupabase();
  const [courier, passes, orders] = await Promise.all([
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, national_id_path, license_path, created_at, zones(name), profiles(full_name, phone)',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('courier_day_passes')
      .select('id, pass_date, amount_egp, method')
      .eq('courier_id', id)
      .order('pass_date', { ascending: false })
      .limit(30),
    supabase
      .from('orders')
      .select(ORDER_COLUMNS)
      .eq('courier_id', id)
      .order('requested_at', { ascending: false })
      .limit(30),
  ]);
  if (courier.error ?? passes.error ?? orders.error) throw courier.error ?? passes.error ?? orders.error;
  const c = courier.data;
  const sign = async (path: string | null | undefined) => {
    if (!path) return null;
    const { data } = await supabase.storage.from('courier-docs').createSignedUrl(path, 600);
    return data?.signedUrl ?? null;
  };
  const [nationalId, license] = c
    ? await Promise.all([sign(c.national_id_path), sign(c.license_path)])
    : [null, null];
  return { courier: c, docs: { nationalId, license }, passes: passes.data ?? [], orders: orders.data ?? [] };
}
export type CourierDetail = Awaited<ReturnType<typeof loadCourier>>;

/* ------------------------------------------------------------------ actions */

/** Every action returns an Arabic error message, or null when it worked. */
type Result = Promise<string | null>;

function fail(error: { message?: string; code?: string } | null): string | null {
  return error ? errorMessageAr(error) : null;
}

export async function setShopStatus(shopId: string, status: Enums<'shop_status'>): Result {
  const { error } = await getSupabase().rpc('admin_set_shop_status', { p_shop: shopId, p_status: status });
  return fail(error);
}

export async function setCourierStatus(courierId: string, status: Enums<'courier_status'>): Result {
  const { error } = await getSupabase().rpc('admin_set_courier_status', {
    p_courier: courierId,
    p_status: status,
  });
  return fail(error);
}

export async function setUserRole(userId: string, role: 'shop' | 'courier'): Result {
  const { error } = await getSupabase().rpc('admin_set_user_role', { p_user: userId, p_role: role });
  return fail(error);
}

export async function recordSubscription(p: {
  shopId: string;
  amount: number;
  startsOn: string;
  endsOn: string;
  method: Enums<'payment_method'>;
}): Result {
  if (!(p.amount >= 0) || !p.startsOn || !p.endsOn) return 'كمّل المبلغ والتواريخ.';
  if (p.endsOn < p.startsOn) return 'تاريخ النهاية قبل البداية.';
  const { error } = await getSupabase().rpc('record_subscription_payment', {
    p_shop: p.shopId,
    p_amount: p.amount,
    p_starts_on: p.startsOn,
    p_ends_on: p.endsOn,
    p_method: p.method,
  });
  return fail(error);
}

export async function recordDayPass(p: {
  courierId: string;
  amount: number;
  method: Enums<'payment_method'>;
}): Result {
  if (!(p.amount >= 0)) return 'اكتب المبلغ.';
  const { error } = await getSupabase().rpc('record_day_pass', {
    p_courier: p.courierId,
    p_amount: p.amount,
    p_method: p.method,
  });
  if (error?.code === '23505') return 'رسوم النهارده متسجّلة للطيار ده قبل كده.';
  return fail(error);
}

export async function assignOrder(orderId: string, courierId: string): Result {
  const { error } = await getSupabase().rpc('admin_assign_order', { p_order: orderId, p_courier: courierId });
  return fail(error);
}

/** `from` is the courier the admin saw on the order: if it changed meanwhile, nothing happens. */
export async function reassignOrder(orderId: string, from: string, to: string): Result {
  const { error } = await getSupabase().rpc('admin_reassign_order', { p_order: orderId, p_from: from, p_to: to });
  return fail(error);
}

/** Closes an order the courier delivered but could not record. */
export async function completeOrder(orderId: string): Result {
  const { error } = await getSupabase().rpc('admin_complete_order', { p_order: orderId });
  return fail(error);
}

export async function cancelOrder(orderId: string): Result {
  const { error } = await getSupabase().rpc('cancel_order', { p_order: orderId });
  return fail(error);
}
