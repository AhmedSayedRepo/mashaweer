import { formatDate, getSupabase } from '@mashaweer/mobile';
import { type WeeklyReport, autoLogoutSetting, type AutoLogout,
  addDays,
  adminAddedAr,
  cairoToday,
  errorMessageAr,
  inCairoDays,
  mailTestAr,
  isMissingFunction,
  likePattern,
  normalizeEgyptPhone,
  queryBounds,
  sinceFor,
  slaMinutes,
  subscriptionPlanAr,
  type AdminReport,
  type Database,
  type Enums,
  type Json,
  type LogApp,
  type LogRange, tr } from '@mashaweer/shared';

/**
 * The admin app reads the same data as the web dashboard (apps/admin/src/lib/data.ts), from the
 * phone with the admin's own session. RLS and the admin_* functions check is_admin() on the server.
 */

const ORDER_COLUMNS =
  'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, receipt_at, dropoff_address, delivery_fee_egp, order_value_egp, shop_id, courier_id, shops(name, phone, sla_minutes, profiles(phone)), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))';

export async function loadNetwork() {
  const supabase = getSupabase();
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles, staff, invites, signups, logins, cash, late, tickets, unserved, fees, sla, campaign] = await Promise.all([
    supabase
      .from('shops')
      .select('id, owner_id, name, category, status, address_text, phone, zones(name), profiles(phone)')
      .order('created_at'),
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, free_until, national_id_path, license_path, zones(name), profiles(full_name, phone), courier_locations(updated_at)',
      )
      .order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on, with_relay').order('ends_on', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase.from('orders').select(ORDER_COLUMNS).order('requested_at', { ascending: false }).limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
    supabase.from('shop_staff').select('shop_id, user_id').not('user_id', 'is', null),
    supabase.from('account_invites').select('id, role, name, phone, zones(name)').order('created_at'),
    supabase.from('signup_requests').select('id, role, name, phone, area, plate_number, national_id_path, license_path').order('created_at'),
    supabase.rpc('admin_login_codes'),
    supabase.rpc('admin_courier_cash'),
    supabase.rpc('admin_late_orders'),
    supabase.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.rpc('unserved_orders'),
    // Fee screenshots that wait for someone. A database without them yet counts none.
    supabase.from('fee_transfers').select('id', { count: 'exact', head: true }).not('state', 'in', '(confirmed,refused)').gt('sent_at', new Date(Date.now() - 7 * 86_400_000).toISOString()),
    supabase.from('app_settings').select('value').eq('key', 'delivery_sla_min').maybeSingle(),
    supabase.from('app_settings').select('value').eq('key', 'launch_campaign').maybeSingle(),
  ]);
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error ?? staff.error ?? invites.error ?? signups.error ?? tickets.error ?? (isMissingFunction(logins.error) ? null : logins.error) ?? (isMissingFunction(cash.error) ? null : cash.error) ?? (isMissingFunction(late.error) ? null : late.error);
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
  const employees = new Map((staff.data ?? []).map((s) => [s.user_id, s.shop_id]));
  const inShops = new Set([...(shops.data ?? []).map((s) => s.owner_id), ...employees.keys()]);
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) =>
    p.phone !== null && (p.role === 'shop' ? !inShops.has(p.id) : !courierIds.has(p.id)),
  );

  // Waiting orders that no courier on shift can take. Without an answer they only read as waiting.
  const nobody = new Set(unserved.data?.map((u) => u.order_id));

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
    orders: (orders.data ?? []).map((o): typeof o & { unserved?: boolean } => ({ ...o, unserved: nobody.has(o.id) })),
    /** The shops' money that couriers still hold. */
    cash: cash.data ?? [],
    /** Restaurant orders that were late by the courier's time, warnings too. */
    late: late.data ?? [],
    unregistered,
    latestSub,
    relayPlan,
    paidToday,
    /** The launch campaign is on: new couriers' free weeks count. */
    campaign: campaign.data?.value === true,
    /** Which shop each employee works in. */
    employees,
    openTickets: tickets.count ?? 0,
    feeTransfers: fees.count ?? 0,
    /** The standard delivery time in minutes, for shops without their own. */
    slaStandard: slaMinutes(null, sla.data?.value),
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

export async function loadWeekly(): Promise<WeeklyReport> {
  const { data, error } = await getSupabase().rpc('admin_weekly_numbers', { p_weeks: 4 });
  if (error) throw error;
  return data as unknown as WeeklyReport;
}

/** The most orders one period lists. */
export const PERIOD_ORDERS = 1000;

/** The orders requested in these Cairo days, the same ones the report counts. */
export async function loadOrdersBetween(from: string, to: string): Promise<{ rows: Order[]; cut: boolean }> {
  const { since, until } = queryBounds(from, to);
  const { data, error } = await getSupabase()
    .from('orders')
    .select(ORDER_COLUMNS)
    .gte('requested_at', since)
    .lt('requested_at', until)
    .order('requested_at', { ascending: false })
    .limit(PERIOD_ORDERS);
  if (error) throw error;
  const rows: Order[] = data ?? [];
  return { rows: rows.filter((o) => inCairoDays(o.requested_at, from, to)), cut: rows.length === PERIOD_ORDERS };
}

/** One order that is older than the ones the network holds; null when there is none. */
export async function loadOrder(id: string): Promise<Order | null> {
  const { data, error } = await getSupabase().from('orders').select(ORDER_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

/** One shop with its subscriptions and latest orders. */
export async function loadShop(id: string) {
  const supabase = getSupabase();
  const [shop, subs, orders, customers, staff, sla, own] = await Promise.all([
    supabase
      .from('shops')
      .select('id, owner_id, name, category, status, address_text, phone, created_at, zone_id, sla_minutes, is_restaurant, zones(name), profiles(phone)')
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
    supabase.from('shop_staff').select('id, name, phone, user_id').eq('shop_id', id).order('created_at'),
    supabase.from('app_settings').select('value').eq('key', 'delivery_sla_min').maybeSingle(),
    supabase.rpc('super_admin_shop_row'),
  ]);
  const error = shop.error ?? subs.error ?? orders.error ?? staff.error;
  if (error) throw error;
  return {
    shop: shop.data,
    slaStandard: slaMinutes(null, sla.data?.value),
    subs: subs.data ?? [],
    orders: orders.data ?? [],
    customers: customers.data ?? 0,
    staff: staff.data ?? [],
    // Refused for every admin but the super admin, who alone is shown the section.
    own: own.error ? null : { row: own.data?.[0] ?? null },
  };
}
export type ShopDetail = Awaited<ReturnType<typeof loadShop>>;

/** One courier with signed links to their documents, day passes and latest orders. */
export async function loadCourier(id: string) {
  const supabase = getSupabase();
  const [courier, passes, orders, averages, customerRatings, places, cash, shopRatings, campaign] = await Promise.all([
    supabase
      .from('couriers')
      .select(
        'id, plate_number, status, is_available, free_until, national_id_path, license_path, created_at, zone_id, zones(name), profiles(full_name, phone)',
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
    supabase
      .from('courier_ratings')
      .select('order_id, stars, comment, created_at, shops(name)')
      .eq('courier_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.from('app_settings').select('value').eq('key', 'launch_campaign').maybeSingle(),
  ]);
  const error = courier.error ?? passes.error ?? orders.error ?? shopRatings.error ?? places.error ?? (isMissingFunction(cash.error) ? null : cash.error);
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
    shopRatings: shopRatings.data ?? [],
    cash: cash.data ?? [],
    campaign: campaign.data?.value === true,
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
  if (!(p.amount >= 0) || !p.startsOn || !p.endsOn) return tr('كمّل المبلغ والتواريخ.');
  if (p.endsOn < p.startsOn) return tr('تاريخ النهاية قبل البداية.');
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
  if (!(p.amount >= 0)) return tr('اكتب المبلغ.');
  const { error } = await getSupabase().rpc('record_day_pass', {
    p_courier: p.courierId,
    p_amount: p.amount,
    p_method: p.method,
  });
  if (error?.code === '23505') return tr('رسوم النهارده متسجّلة للطيار ده قبل كده.');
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

/** The email of a shop or a courier: '' when they have none, null when it could not be read. */
export async function loginEmail(phone: string): Promise<string | null> {
  const { data, error } = await getSupabase().rpc('admin_login_email', { p_phone: normalizeEgyptPhone(phone) ?? phone });
  return error ? null : (data ?? '');
}

/** Sets the email, or takes it off when empty. `welcome` mails them that the account was added. */
export async function setLoginEmail(phone: string, email: string, welcome: boolean): Result {
  const { error } = await getSupabase().rpc('admin_set_login_email', { p_phone: normalizeEgyptPhone(phone) ?? '', p_email: email, p_welcome: welcome });
  return error ? errorMessageAr(error) : null;
}

export async function deleteInvite(id: string): Result {
  const { error } = await getSupabase().rpc('admin_delete_invite', { p_invite: id });
  return error ? errorMessageAr(error) : null;
}

/** A link to a courier's paper in the private bucket, good for ten minutes. */
export async function courierDocUrl(path: string): Promise<string | null> {
  const { data } = await getSupabase().storage.from('courier-docs').createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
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
  // What they sent with the request to join is under signup/, not their own folder.
  const { data: papers, error: papersError } = await supabase.from('couriers').select('national_id_path, license_path').eq('id', userId).maybeSingle();
  if (papersError) return errorMessageAr(papersError);
  const sent = [papers?.national_id_path, papers?.license_path].filter((p): p is string => !!p?.startsWith('signup/'));
  if (sent.length) {
    const { error } = await docs.remove(sent);
    if (error) return tr('صور الطيار ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.');
  }
  const { data: files, error: listError } = await docs.list(userId);
  if (listError) return tr('مقدرناش نوصل لصور الطيار. جرّب تاني.');
  if (files.length) {
    const { data: removed, error } = await docs.remove(files.map((f) => `${userId}/${f.name}`));
    if (error || removed.length !== files.length) return tr('صور الطيار ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.');
  }
  // The screenshots of fees they paid by transfer.
  const fees = supabase.storage.from('order-receipts');
  const { data: shots, error: shotsError } = await fees.list(`fee/${userId}`, { limit: 1000 });
  if (shotsError) return errorMessageAr(shotsError);
  if (shots.length) {
    const { error } = await fees.remove(shots.map((f) => `fee/${userId}/${f.name}`));
    if (error) return tr('صور التحويلات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.');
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
    if (error) return tr('صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.');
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
    if (error) return tr('صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.');
  }
  const { error } = await supabase.rpc('admin_erase_user', { p_user: userId });
  return error ? errorMessageAr(error) : null;
}

export async function deleteStaff(id: string): Result {
  const { error } = await getSupabase().rpc('remove_shop_staff', { p_staff: id });
  return fail(error);
}

export async function joinOwnShop(shopId: string, phone: string): Result {
  const { error } = await getSupabase().rpc('super_admin_join_shop', { p_shop: shopId, p_phone: phone });
  return fail(error);
}

export async function leaveOwnShop(shopId: string): Result {
  const { error } = await getSupabase().rpc('super_admin_leave_shop', { p_shop: shopId });
  return fail(error);
}

/* ------------------------------------------------------- support messages */

/** The latest messages from shops and couriers, newest first. */
export async function loadTickets() {
  const { data, error } = await getSupabase()
    .from('support_tickets')
    .select(
      'id, user_id, kind, body, status, reply, created_at, profiles(full_name, phone), orders(dropoff_address, shops(name), couriers(profiles(full_name)))',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}
export type Ticket = Awaited<ReturnType<typeof loadTickets>>[number];

export async function answerTicket(id: string, reply: string, close: boolean): Result {
  const { error } = await getSupabase().rpc('admin_answer_ticket', { p_ticket: id, p_reply: reply, p_close: close });
  return fail(error);
}

/* -------------------------------------------------------------------- log */

const LOG_COLUMNS =
  'id, occurred_at, app, level, event, message, screen, data, user_id, session_id, app_version, device, fingerprint, profiles(full_name, phone, role, shops(name))';

/** The same failure grouped into one row, worst and newest first. */
export async function loadProblems(range: LogRange) {
  const { data, error } = await getSupabase().rpc('admin_log_problems', { p_since: sinceFor(range) });
  if (error) throw error;
  return data;
}
export type Problem = Awaited<ReturnType<typeof loadProblems>>[number];

/** Single events, newest first. `q` can be a phone, a problem code, a shop's or person's name, or words from the message. */
export async function loadEvents(f: { range: LogRange; app?: LogApp; q?: string; fingerprint?: string; limit?: number }) {
  const supabase = getSupabase();
  let query = supabase.from('app_logs').select(LOG_COLUMNS).gte('occurred_at', sinceFor(f.range)).order('occurred_at', { ascending: false }).limit(f.limit ?? 200);
  if (f.app) query = query.eq('app', f.app);
  if (f.fingerprint) query = query.eq('fingerprint', f.fingerprint);

  const q = f.q?.trim();
  if (q) {
    const phone = normalizeEgyptPhone(q);
    if (/^[0-9a-f]{6}$/i.test(q)) {
      query = query.like('session_id', `${q.toLowerCase()}%`);
    } else {
      const [people, shops] = phone
        ? [await supabase.from('profiles').select('id').in('phone', [phone, phone.replace('+', '')]), null]
        : await Promise.all([
            supabase.from('profiles').select('id').ilike('full_name', likePattern(q)).limit(50),
            supabase.from('shops').select('owner_id').ilike('name', likePattern(q)).limit(50),
          ]);
      const ids = [...(people.data ?? []).map((p) => p.id), ...(shops?.data ?? []).map((s) => s.owner_id)];
      if (ids.length || phone) query = query.in('user_id', ids);
      else query = query.ilike('message', likePattern(q));
    }
  }
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export type LogRow = Awaited<ReturnType<typeof loadEvents>>[number];

/** Everything that happened in one run of an app, in order. */
export async function loadSession(id: string) {
  const { data, error } = await getSupabase()
    .from('app_logs')
    .select(LOG_COLUMNS)
    .eq('session_id', id)
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(500);
  if (error) throw error;
  return data.reverse();
}

/* --------------------------------------------------------------- security */

export async function loadSecurity() {
  const supabase = getSupabase();
  const [factors, actions] = await Promise.all([supabase.auth.mfa.listFactors(), supabase.rpc('admin_action_log', { p_limit: 200 })]);
  if (factors.error ?? actions.error) throw factors.error ?? actions.error;
  return { factors: factors.data.totp.filter((f) => f.status === 'verified'), actions: actions.data ?? [] };
}
export type Security = Awaited<ReturnType<typeof loadSecurity>>;

/** Starts linking an authenticator app. Nothing changes for the account until confirmFactor. */
export async function startFactor() {
  const { mfa } = getSupabase().auth;
  const { data: list } = await mfa.listFactors();
  // Left over from set-ups that were never finished.
  for (const f of list?.all ?? []) if (f.status === 'unverified') await mfa.unenroll({ factorId: f.id });
  const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Mashaweer', friendlyName: `mashaweer-${Date.now()}` });
  if (error) return null;
  return { id: data.id, uri: data.totp.uri, qr: data.totp.qr_code, secret: data.totp.secret };
}
export type NewFactor = NonNullable<Awaited<ReturnType<typeof startFactor>>>;

export async function confirmFactor(factorId: string, code: string): Result {
  if (!/^\d{6}$/.test(code)) return tr('اكتب الـ 6 أرقام.');
  const { error } = await getSupabase().auth.mfa.challengeAndVerify({ factorId, code });
  return error ? tr('الكود غلط أو وقته خلص. اكتب الكود اللي ظاهر دلوقتي.') : null;
}

export async function removeFactor(factorId: string): Result {
  const { error } = await getSupabase().auth.mfa.unenroll({ factorId });
  return error ? tr('ما اتشالش. جرّب تاني.') : null;
}

/** A new password for the signed-in admin. Signs out everywhere else. */
export async function changePassword(password: string, again: string): Result {
  if (password.length < 8) return tr('كلمة السر لازم تكون 8 حروف أو أكتر.');
  if (password !== again) return tr('الكلمتين مش زي بعض.');
  const { auth } = getSupabase();
  const { error } = await auth.updateUser({ password });
  if (error?.code === 'same_password') return tr('دي نفس كلمة السر القديمة.');
  if (error?.code === 'weak_password') return tr('كلمة السر دي سهلة. اختار واحدة أصعب.');
  if (error) return tr('كلمة السر ما اتغيرتش. اخرج وادخل تاني وجرّب.');
  await auth.signOut({ scope: 'others' });
  return null;
}

/* ----------------------------------------------------------------- admins */

export async function loadAdmins() {
  const { data, error } = await getSupabase().rpc('admin_list');
  if (error) throw error;
  return data;
}
export type AdminRow = Awaited<ReturnType<typeof loadAdmins>>[number];

/** The super admin adds another admin (see supabase/functions/admin-users). `done` says if they were mailed. */
export async function addAdmin(a: { name: string; email: string; password: string }): Promise<{ error: string } | { done: string }> {
  const { data, error } = await getSupabase().functions.invoke<{ error?: string; mail?: string }>('admin-users', { body: a });
  const refused = data?.error;
  return error || refused ? { error: errorMessageAr({ message: refused }) } : { done: adminAddedAr(data?.mail) };
}

export async function removeAdmin(userId: string): Result {
  const { error } = await getSupabase().rpc('admin_remove', { p_user: userId });
  return error ? errorMessageAr(error) : null;
}

/* --------------------------------------------------------------- settings */

/** The numbers on the settings screen, the zones with their borders, and the newest APKs. */
export async function loadSettings() {
  const supabase = getSupabase();
  const [rows, zones, apps, mail, relay, superAdmin, free] = await Promise.all([
    supabase.from('app_settings').select('key, value'),
    supabase.rpc('admin_zones'),
    supabase.rpc('latest_apps'),
    supabase.rpc('admin_mail_settings'),
    supabase.rpc('admin_relay_link'),
    supabase.rpc('is_super_admin'),
    supabase.from('couriers').select('id', { count: 'exact', head: true }).eq('status', 'approved').gte('free_until', cairoToday()),
  ]);
  if (rows.error ?? zones.error) throw rows.error ?? zones.error;
  const number = (key: string) => Number(rows.data?.find((r) => r.key === key)?.value ?? 0);
  return {
    settings: {
      radius: number('dispatch_radius_m'),
      wide: number('dispatch_wide_radius_m'),
      wait: number('dispatch_widen_after_s'),
      code: number('delivery_code_required') === 1,
    },
    // Nothing is sent to customers while this is off, so the code has nowhere to go.
    messages: number('customer_messages') === 1,
    delivery: {
      auto: number('delivery_fee_auto') === 1,
      fixed: number('delivery_fee_fixed'),
      full: number('delivery_fee_full'),
      span: number('delivery_span_m'),
      min: number('delivery_fee_min'),
      restaurant: number('restaurant_fee'),
      range: number('trip_range_m'),
      lateCut: number('late_restaurant_cut_pct'),
      lateMin: number('late_restaurant_min'),
    },
    automations: {
      auto: number('auto_dispatch') === 1,
      offer: number('offer_seconds'),
      accept: number('late_accept_min'),
      pickup: number('late_pickup_min'),
      delivery: number('late_delivery_min'),
      summary: number('day_summary') === 1,
    },
    autoLogout: autoLogoutSetting(rows.data?.find((r) => r.key === 'auto_logout')?.value),
    /** Null for anyone but the super admin, whose switch it is. */
    campaign: superAdmin.data ? { on: rows.data?.find((r) => r.key === 'launch_campaign')?.value === true, free: free.count ?? 0 } : null,
    /** The standard delivery time in minutes. */
    sla: slaMinutes(null, rows.data?.find((r) => r.key === 'delivery_sla_min')?.value),
    zones: zones.data ?? [],
    // Where couriers' fees are paid to, and the Relay that confirms them: the super admin's alone.
    transfer:
      superAdmin.data && !relay.error
        ? {
            fee: number('day_pass_fee_egp'),
            number: String(rows.data?.find((r) => r.key === 'transfer_number')?.value ?? ''),
            link: String(rows.data?.find((r) => r.key === 'transfer_link')?.value ?? ''),
            relay: relay.data?.[0] ?? null,
          }
        : null,
    apps: apps.data ?? [],
    // Null for anyone but the super admin, whom alone the database answers.
    mail: mail.error ? null : { name: mail.data?.[0]?.sender_name ?? '', email: mail.data?.[0]?.sender_email ?? '' },
  };
}
export type SettingsData = Awaited<ReturnType<typeof loadSettings>>;
export type Zone = SettingsData['zones'][number];

/** The mail that sends new admins their sign-in. An empty password keeps the saved one. */
export async function saveMail(m: { name: string; email: string; password: string }): Result {
  const { error } = await getSupabase().rpc('admin_save_mail_settings', { p_sender_name: m.name, p_sender_email: m.email, p_password: m.password });
  return fail(error);
}

export async function testMail(): Promise<{ ok: boolean; text: string }> {
  const { data, error } = await getSupabase().functions.invoke<{ mail?: string }>('admin-users', { body: { action: 'test_mail' } });
  return mailTestAr(error ? undefined : data?.mail);
}

export async function clearMail(): Result {
  const { error } = await getSupabase().rpc('admin_clear_mail_settings');
  return fail(error);
}

/** Distances are typed in km and the wait in minutes; the database keeps metres and seconds. */
export async function saveSettings(p: { radiusKm: number; wideKm: number; waitMin: number; code: boolean }): Result {
  const { error } = await getSupabase().rpc('admin_save_settings', {
    p_radius_m: Math.round(p.radiusKm * 1000),
    p_wide_radius_m: Math.round(p.wideKm * 1000),
    p_widen_after_s: Math.round(p.waitMin * 60),
    p_delivery_code: p.code,
  });
  return fail(error);
}

export async function saveDeliveryRules(p: SettingsData['delivery']): Result {
  const { error } = await getSupabase().rpc('admin_save_delivery_rules', {
    p_auto: p.auto,
    p_fixed: p.fixed,
    p_full: p.full,
    p_span_m: p.span,
    p_min: p.min,
    p_restaurant: p.restaurant,
    p_range_m: p.range,
    p_late_cut: p.lateCut,
    p_late_min: p.lateMin,
  });
  return fail(error);
}

export async function setRestaurant(shopId: string, on: boolean): Result {
  const { error } = await getSupabase().rpc('admin_set_restaurant', { p_shop: shopId, p_on: on });
  return fail(error);
}

export async function saveAutomations(p: SettingsData['automations']): Result {
  const { error } = await getSupabase().rpc('admin_save_automations', {
    p_auto_dispatch: p.auto,
    p_offer_seconds: Math.round(p.offer),
    p_late_accept_min: Math.round(p.accept),
    p_late_pickup_min: Math.round(p.pickup),
    p_late_delivery_min: Math.round(p.delivery),
    p_day_summary: p.summary,
  });
  return fail(error);
}

export async function saveDeliverySla(minutes: number): Result {
  const { error } = await getSupabase().rpc('admin_save_delivery_sla', { p_minutes: minutes });
  return fail(error);
}

export async function saveAutoLogout(p: AutoLogout): Result {
  const { error } = await getSupabase().rpc('admin_save_auto_logout', {
    p_shop: p.shop,
    p_courier: p.courier,
    p_admin: p.admin,
    p_idle_min: p.idleMin,
    p_from: p.from,
    p_to: p.to,
  });
  return fail(error);
}

/** Null puts the shop back on the standard time. */
export async function saveShopSla(shop: string, minutes: number | null): Result {
  // The generated types don't know a function's argument may be null.
  const { error } = await getSupabase().rpc('admin_set_shop_sla', { p_shop: shop, p_minutes: minutes as number });
  return fail(error);
}

export async function saveZone(p: { id: string | null; name: string; active: boolean; boundary: Json }): Result {
  const { error } = await getSupabase().rpc('admin_save_zone', {
    // Null adds a zone, and a null border means none; the generated types don't know a function's argument may be null.
    p_zone: p.id as string,
    p_name: p.name,
    p_active: p.active,
    p_boundary: p.boundary,
  });
  return fail(error);
}

export async function deleteZone(id: string): Result {
  const { error } = await getSupabase().rpc('admin_delete_zone', { p_zone: id });
  return fail(error);
}

/* --------------------------------------------------------------- payments */

export type Payment = {
  id: string;
  kind: 'subscription' | 'day_pass';
  day: string;
  who: string;
  whoId: string;
  amount: number;
  method: string;
  note: string;
};

/** Every payment Mashaweer recorded in the range: subscriptions by the day they were recorded, day passes by the day they cover. */
export async function loadPayments(from: string, to: string): Promise<Payment[]> {
  const supabase = getSupabase();
  const [subs, passes] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('id, shop_id, amount_egp, starts_on, ends_on, method, with_relay, created_at, shops(name)')
      .gte('created_at', `${from}T00:00:00+02:00`)
      .lt('created_at', `${addDays(to, 1)}T00:00:00+02:00`)
      .order('created_at', { ascending: false }),
    supabase
      .from('courier_day_passes')
      .select('id, courier_id, pass_date, amount_egp, method, couriers(plate_number, profiles(full_name))')
      .gte('pass_date', from)
      .lte('pass_date', to)
      .order('pass_date', { ascending: false }),
  ]);
  if (subs.error ?? passes.error) throw subs.error ?? passes.error;
  return [
    ...(subs.data ?? []).map((s) => ({
      id: s.id,
      kind: 'subscription' as const,
      day: cairoToday(new Date(s.created_at)),
      who: s.shops?.name ?? tr('محل'),
      whoId: s.shop_id,
      amount: Number(s.amount_egp),
      method: s.method,
      note: tr('{0}، من {1} لحد {2}', subscriptionPlanAr(s.with_relay), formatDate(s.starts_on), formatDate(s.ends_on)),
    })),
    ...(passes.data ?? []).map((p) => ({
      id: p.id,
      kind: 'day_pass' as const,
      day: p.pass_date,
      who: p.couriers?.profiles?.full_name || tr('طيار من غير اسم'),
      whoId: p.courier_id,
      amount: Number(p.amount_egp),
      method: p.method,
      note: p.couriers?.plate_number ? tr('لوحة {0}', p.couriers.plate_number) : '',
    })),
  ].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.kind.localeCompare(b.kind)));
}

export async function setLaunchCampaign(on: boolean): Result {
  const { error } = await getSupabase().rpc('admin_set_launch_campaign', { p_on: on });
  return fail(error);
}
