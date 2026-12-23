import { getSupabase } from '@mashaweer/mobile';
import { cairoToday, errorMessageAr, isMissingFunction, normalizeEgyptPhone, type AdminReport, type Database, type Enums } from '@mashaweer/shared';

/**
 * The admin app reads the same data as the web dashboard (apps/admin/src/lib/data.ts), from the
 * phone with the admin's own session. RLS and the admin_* functions check is_admin() on the server.
 */

const ORDER_COLUMNS =
  'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, receipt_at, dropoff_address, delivery_fee_egp, order_value_egp, shop_id, courier_id, shops(name, phone, profiles(phone)), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))';

export async function loadNetwork() {
  const supabase = getSupabase();
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles, staff, invites, signups, logins, cash] = await Promise.all([
    supabase
      .from('shops')
      .select('id, owner_id, name, category, status, address_text, phone, zones(name), profiles(phone)')
      .order('created_at'),
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, national_id_path, license_path, zones(name), profiles(full_name, phone), courier_locations(updated_at)',
      )
      .order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on, with_relay').order('ends_on', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase.from('orders').select(ORDER_COLUMNS).order('requested_at', { ascending: false }).limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
    supabase.from('shop_staff').select('user_id').not('user_id', 'is', null),
    supabase.from('account_invites').select('id, role, name, phone, zones(name)').order('created_at'),
    supabase.from('signup_requests').select('id, role, name, phone, area').order('created_at'),
    supabase.rpc('admin_login_codes'),
    supabase.rpc('admin_courier_cash'),
  ]);
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error ?? staff.error ?? invites.error ?? signups.error ?? (isMissingFunction(logins.error) ? null : logins.error) ?? (isMissingFunction(cash.error) ? null : cash.error);
  if (error) throw error;

  const latestSub = new Map<string, string>();
  // The shops whose latest subscription is with Relay.
  const relayPlan = new Set<string>();
  for (const s of subs.data ?? []) {
    if (latestSub.has(s.shop_id)) continue;
    latestSub.set(s.shop_id, s.ends_on);
    if (s.with_relay) relayPlan.add(s.shop_id);
  }
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));
  // Accounts that signed in but never registered: usually someone who opened the wrong app first.
  const inShops = new Set([...(shops.data ?? []).map((s) => s.owner_id), ...(staff.data ?? []).map((s) => s.user_id)]);
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) =>
    p.phone !== null && (p.role === 'shop' ? !inShops.has(p.id) : !courierIds.has(p.id)),
  );

  return {
    today,
    // An erased account keeps its row for the old orders and payments, and has no number any more.
    shops: (shops.data ?? []).filter((x) => x.profiles?.phone),
    couriers: (couriers.data ?? []).filter((c) => c.profiles?.phone),
    /** Added by an admin, before their first sign-in. */
    invites: invites.data ?? [],
    /** Asked to join from the landing page. */
    signups: signups.data ?? [],
    /** Waiting for the admin to send them their sign-in code. */
    logins: logins.data ?? [],
    orders: orders.data ?? [],
    /** The shops' money that couriers still hold. */
    cash: cash.data ?? [],
    unregistered,
    latestSub,
    relayPlan,
    paidToday,
  };
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>;
export type HeldCash = Network['cash'][number];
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
      .select('id, owner_id, name, category, status, address_text, phone, created_at, zone_id, zones(name), profiles(phone)')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('subscriptions')
      .select('id, amount_egp, starts_on, ends_on, method, with_relay, created_at')
      .eq('shop_id', id)
      .order('ends_on', { ascending: false }).order('created_at', { ascending: false }),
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
  const [courier, passes, orders, averages, customerRatings, places, cash] = await Promise.all([
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, national_id_path, license_path, created_at, zone_id, zones(name), profiles(full_name, phone)',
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
    supabase.rpc('admin_customer_ratings'),
    supabase
      .from('customer_ratings')
      .select('order_id, stars, created_at, orders(shops(name))')
      .eq('courier_id', id)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase.rpc('admin_map_couriers').eq('courier_id', id),
    supabase.rpc('admin_courier_cash', { p_courier: id }),
  ]);
  const error = courier.error ?? passes.error ?? orders.error ?? places.error ?? (isMissingFunction(cash.error) ? null : cash.error);
  if (error) throw error;
  const c = courier.data;
  const sign = async (path: string | null | undefined) => {
    if (!path) return null;
    const { data } = await supabase.storage.from('courier-docs').createSignedUrl(path, 600);
    return data?.signedUrl ?? null;
  };
  const [nationalId, license] = c
    ? await Promise.all([sign(c.national_id_path), sign(c.license_path)])
    : [null, null];
  return {
    courier: c,
    docs: { nationalId, license },
    passes: passes.data ?? [],
    orders: orders.data ?? [],
    // The rest of the page works without the ratings, so their failure is said in their own place.
    rating: averages.error ? null : (averages.data.find((r) => r.courier_id === id) ?? { average: null, ratings: 0 }),
    customerRatings: customerRatings.data ?? [],
    cash: cash.data ?? [],
    /** As on the live map: approved couriers only. */
    place: places.data?.[0] ?? null,
  };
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

export async function endShift(courierId: string): Result {
  const { error } = await getSupabase().rpc('admin_end_shift', { p_courier: courierId });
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
  withRelay: boolean;
}): Result {
  if (!(p.amount >= 0) || !p.startsOn || !p.endsOn) return 'كمّل المبلغ والتواريخ.';
  if (p.endsOn < p.startsOn) return 'تاريخ النهاية قبل البداية.';
  const { error } = await getSupabase().rpc('record_subscription_payment', {
    p_shop: p.shopId,
    p_amount: p.amount,
    p_starts_on: p.startsOn,
    p_ends_on: p.endsOn,
    p_method: p.method,
    p_with_relay: p.withRelay,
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

type Account = { name: string; phone: string; zone: string | null; plate: string; category: string; address: string };

/** Adds a shop or a courier by phone number (see admin_add_account). */
export async function addAccount(role: 'shop' | 'courier', a: Account, approved: boolean): Result {
  const { error } = await getSupabase().rpc('admin_add_account', {
    p_role: role,
    p_phone: normalizeEgyptPhone(a.phone) ?? '',
    p_name: a.name,
    p_zone: a.zone as string,
    p_plate: a.plate,
    p_category: a.category,
    p_approved: approved,
  });
  return error ? errorMessageAr(error) : null;
}

export async function saveAccount(role: 'shop' | 'courier', id: string, a: Account): Result {
  const phone = normalizeEgyptPhone(a.phone) ?? '';
  const zone = a.zone as string;
  const { error } =
    role === 'courier'
      ? await getSupabase().rpc('admin_save_courier', { p_courier: id, p_name: a.name, p_phone: phone, p_plate: a.plate, p_zone: zone })
      : await getSupabase().rpc('admin_save_shop', { p_shop: id, p_name: a.name, p_phone: phone, p_category: a.category, p_address: a.address, p_zone: zone });
  return error ? errorMessageAr(error) : null;
}

export async function deleteInvite(id: string): Result {
  const { error } = await getSupabase().rpc('admin_delete_invite', { p_invite: id });
  return error ? errorMessageAr(error) : null;
}

export async function deleteSignup(id: string): Result {
  const { error } = await getSupabase().rpc('admin_delete_signup', { p_request: id });
  return error ? errorMessageAr(error) : null;
}

export async function deletePayment(kind: 'subscription' | 'day_pass', id: string): Result {
  const { error } = await getSupabase().rpc('admin_delete_payment', { p_kind: kind, p_id: id });
  return error ? errorMessageAr(error) : null;
}

/** Erases an account for good, as the dashboard does: the photos first, because afterwards nothing says where they are. */
export async function eraseAccount(userId: string): Result {
  const supabase = getSupabase();
  const { count, error: openError } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ['requested', 'accepted', 'picked_up'])
    .eq('courier_id', userId);
  if (openError) return errorMessageAr(openError);
  if (count) return errorMessageAr({ message: 'account_has_open_orders' });
  const docs = supabase.storage.from('courier-docs');
  const { data: files, error: listError } = await docs.list(userId);
  if (listError) return 'مقدرناش نوصل لصور الطيار. جرّب تاني.';
  if (files.length) {
    const { data: removed, error } = await docs.remove(files.map((f) => `${userId}/${f.name}`));
    if (error || removed.length !== files.length) return 'صور الطيار ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.';
  }
  // A shop's receipts and its customers' transfers, which carry their names and numbers.
  for (let from = 0; ; from += 1000) {
    const { data: orders, error: ordersError } = await supabase
      .from('orders')
      .select('id, shops!inner(owner_id)')
      .eq('shops.owner_id', userId)
      .not('receipt_at', 'is', null)
      .order('id')
      .range(from, from + 999);
    if (ordersError) return errorMessageAr(ordersError);
    if (!orders.length) break;
    const { error } = await supabase.storage.from('order-receipts').remove(orders.map((o) => `${o.id}/receipt`));
    if (error) return 'صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.';
  }
  for (let from = 0; ; from += 1000) {
    const { data: transfers, error: ordersError } = await supabase
      .from('order_transfers')
      .select('order_id, orders!inner(shops!inner(owner_id))')
      .eq('orders.shops.owner_id', userId)
      .order('order_id')
      .range(from, from + 999);
    if (ordersError) return errorMessageAr(ordersError);
    if (!transfers.length) break;
    const { error } = await supabase.storage.from('order-receipts').remove(transfers.map((t) => `${t.order_id}/transfer`));
    if (error) return 'صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.';
  }
  const { error } = await supabase.rpc('admin_erase_user', { p_user: userId });
  return error ? errorMessageAr(error) : null;
}
