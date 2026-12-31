import { type WeeklyReport, autoLogoutSetting, cairoToday, inCairoDays, isMissingFunction, queryBounds, slaMinutes, subscriptionPlanAr, type AdminReport } from '@mashaweer/shared';
import { cache } from 'react';
import { formatDate } from './format';
import { requireAdmin, type getSupabase } from './supabase';

type Client = Awaited<ReturnType<typeof getSupabase>>;

/** Everything the admin screens read. The network is small, so one load serves every page. */
export async function loadNetwork(supabase: Client) {
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles, tickets, ratings, staff, invites, signups, logins, customerRatings, cash, late, sla, campaign] = await Promise.all([
    supabase.from('shops').select('id, owner_id, name, category, status, address_text, zones(name), profiles(phone)').order('created_at'),
    supabase.from('couriers').select('id, plate_number, status, is_available, free_until, national_id_path, license_path, zones(name), profiles(full_name, phone), courier_locations(updated_at)').order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on, with_relay').order('ends_on', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase
      .from('orders')
      .select(
        'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, receipt_at, dropoff_address, delivery_fee_egp, order_value_egp, courier_id, shops(name, sla_minutes), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))',
      )
      .order('requested_at', { ascending: false })
      .limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
    supabase.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.rpc('admin_courier_ratings'),
    supabase.from('shop_staff').select('shop_id, user_id').not('user_id', 'is', null),
    supabase.from('account_invites').select('id, role, name, phone, zones(name)').order('created_at'),
    supabase.from('signup_requests').select('id, role, name, phone, area, plate_number, created_at').order('created_at'),
    supabase.rpc('admin_login_codes'),
    supabase.rpc('admin_customer_ratings'),
    supabase.rpc('admin_courier_cash'),
    supabase.rpc('admin_late_orders'),
    supabase.from('app_settings').select('value').eq('key', 'delivery_sla_min').maybeSingle(),
    supabase.from('app_settings').select('value').eq('key', 'launch_campaign').maybeSingle(),
  ]);

  const latestSub = new Map<string, string>();
  // The shops whose latest subscription is with Relay.
  const relayPlan = new Set<string>();
  for (const s of subs.data ?? []) {
    if (latestSub.has(s.shop_id)) continue;
    latestSub.set(s.shop_id, s.ends_on);
    if (s.with_relay) relayPlan.add(s.shop_id);
  }
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error ?? tickets.error ?? ratings.error ?? staff.error ?? invites.error ?? signups.error ?? (isMissingFunction(logins.error) ? null : logins.error) ?? (isMissingFunction(customerRatings.error) ? null : customerRatings.error) ?? (isMissingFunction(cash.error) ? null : cash.error) ?? (isMissingFunction(late.error) ? null : late.error);

  // Accounts that signed in but never registered a shop or a courier: usually someone who
  // opened the wrong app first. The admin can switch their type.
  const employees = new Map((staff.data ?? []).map((s) => [s.user_id, s.shop_id]));
  const inShops = new Set([...(shops.data ?? []).map((s) => s.owner_id), ...employees.keys()]);
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) => p.phone !== null && (p.role === 'shop' ? !inShops.has(p.id) : !courierIds.has(p.id)));

  return {
    today,
    /** The standard delivery time in minutes, for shops without their own. */
    slaStandard: slaMinutes(null, sla.data?.value),
    // An erased account keeps its row for the old orders and payments, and has no number any more.
    shops: (shops.data ?? []).filter((s) => s.profiles?.phone),
    couriers: (couriers.data ?? []).filter((c) => c.profiles?.phone),
    /** Added by an admin, before their first sign-in. */
    invites: invites.data ?? [],
    /** Asked to join from the landing page. */
    signups: signups.data ?? [],
    /** Waiting for the admin to send them their sign-in code. */
    logins: logins.data ?? [],
    orders: orders.data ?? [],
    unregistered,
    /** Which shop each employee works in. */
    employees,
    latestSub,
    relayPlan,
    paidToday,
    /** The launch campaign is on: new couriers' free weeks count. */
    campaign: campaign.data?.value === true,
    /** The shops' money that couriers still hold. */
    cash: cash.data ?? [],
    /** Restaurant orders that were late by the courier's time, warnings too. */
    late: late.data ?? [],
    openTickets: tickets.count ?? 0,
    ratings: new Map((ratings.data ?? []).map((r) => [r.courier_id, r])),
    /** What the customers gave, from the tracking link. */
    customerRatings: new Map((customerRatings.data ?? []).map((r) => [r.courier_id, r])),
    error,
  };
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>;
export type HeldCash = Network['cash'][number];
export type Shop = Network['shops'][number];
export type Courier = Network['couriers'][number];
export type Order = Network['orders'][number];

/** The network for the signed-in admin, loaded once per request and shared by the layout and the page. */
export const getNetwork = cache(async () => {
  const { supabase } = await requireAdmin();
  return loadNetwork(supabase);
});

/** The most orders one period lists. */
export const PERIOD_ORDERS = 1000;

/** The orders requested in these Cairo days, the same ones the report counts. */
export async function loadOrdersBetween(from: string, to: string) {
  const { supabase } = await requireAdmin();
  const { since, until } = queryBounds(from, to);
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .gte('requested_at', since)
    .lt('requested_at', until)
    .order('requested_at', { ascending: false })
    .limit(PERIOD_ORDERS);
  const rows = (data ?? []) as unknown as Order[];
  return { rows: rows.filter((o) => inCairoDays(o.requested_at, from, to)), cut: rows.length === PERIOD_ORDERS, error };
}

/** Couriers and moving orders for the live map. */
export async function loadMap() {
  const { supabase } = await requireAdmin();
  const [couriers, orders] = await Promise.all([supabase.rpc('admin_map_couriers'), supabase.rpc('admin_map_orders')]);
  return { couriers: couriers.data ?? [], orders: orders.data ?? [], error: couriers.error ?? orders.error };
}
export type MapData = Awaited<ReturnType<typeof loadMap>>;
export type MapCourier = MapData['couriers'][number];
export type MapOrder = MapData['orders'][number];

export async function loadReport(from: string, to: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('admin_report', { p_from: from, p_to: to });
  return { report: (data as unknown as AdminReport | null) ?? null, error };
}

export async function loadWeekly() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('admin_weekly_numbers', { p_weeks: 4 });
  return { weekly: (data as unknown as WeeklyReport | null) ?? null, error };
}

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
export async function loadPayments(from: string, to: string) {
  const { supabase } = await requireAdmin();
  const [subs, passes] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('id, shop_id, amount_egp, starts_on, ends_on, method, with_relay, created_at, shops(name)')
      .gte('created_at', `${from}T00:00:00+02:00`)
      .lt('created_at', `${nextDay(to)}T00:00:00+02:00`)
      .order('created_at', { ascending: false }),
    supabase
      .from('courier_day_passes')
      .select('id, courier_id, pass_date, amount_egp, method, couriers(plate_number, profiles(full_name))')
      .gte('pass_date', from)
      .lte('pass_date', to)
      .order('pass_date', { ascending: false }),
  ]);
  const rows: Payment[] = [
    ...(subs.data ?? []).map((s) => ({
      id: s.id,
      kind: 'subscription' as const,
      day: cairoToday(new Date(s.created_at)),
      who: s.shops?.name ?? 'محل',
      whoId: s.shop_id,
      amount: Number(s.amount_egp),
      method: s.method,
      note: `${subscriptionPlanAr(s.with_relay)}، من ${formatDate(s.starts_on)} لحد ${formatDate(s.ends_on)}`,
    })),
    ...(passes.data ?? []).map((p) => ({
      id: p.id,
      kind: 'day_pass' as const,
      day: p.pass_date,
      who: p.couriers?.profiles?.full_name || 'طيار من غير اسم',
      whoId: p.courier_id,
      amount: Number(p.amount_egp),
      method: p.method,
      note: p.couriers?.plate_number ? `لوحة ${p.couriers.plate_number}` : '',
    })),
  ].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.kind.localeCompare(b.kind)));
  return { rows, error: subs.error ?? passes.error };
}

function nextDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const ORDER_COLUMNS =
  'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, receipt_at, dropoff_address, delivery_fee_egp, order_value_egp, courier_id, shops(name, sla_minutes), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))';

/** One courier with their documents, day passes and latest orders. */
export async function loadCourier(id: string) {
  const { supabase } = await requireAdmin();
  const [courier, passes, orders, ratings, customerAverages, customerRatings, cash, campaign] = await Promise.all([
    supabase
      .from('couriers')
      .select('id, plate_number, status, is_available, free_until, national_id_path, license_path, created_at, zone_id, zones(name), profiles(full_name, phone), courier_locations(updated_at)')
      .eq('id', id)
      .maybeSingle(),
    supabase.from('courier_day_passes').select('id, pass_date, amount_egp, method').eq('courier_id', id).order('pass_date', { ascending: false }).limit(30),
    supabase.from('orders').select(ORDER_COLUMNS).eq('courier_id', id).order('requested_at', { ascending: false }).limit(30),
    supabase.from('courier_ratings').select('order_id, stars, comment, created_at, shops(name)').eq('courier_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.rpc('admin_customer_ratings'),
    supabase.from('customer_ratings').select('order_id, stars, created_at, orders(shops(name))').eq('courier_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.rpc('admin_courier_cash', { p_courier: id }),
    supabase.from('app_settings').select('value').eq('key', 'launch_campaign').maybeSingle(),
  ]);
  const c = courier.data;
  const docs = { national_id: null as string | null, license: null as string | null };
  if (c) {
    const sign = async (path: string | null) => {
      if (!path) return null;
      const { data } = await supabase.storage.from('courier-docs').createSignedUrl(path, 600);
      return data?.signedUrl ?? null;
    };
    [docs.national_id, docs.license] = await Promise.all([sign(c.national_id_path), sign(c.license_path)]);
  }
  return {
    courier: c,
    docs,
    passes: passes.data ?? [],
    orders: orders.data ?? [],
    ratings: ratings.data ?? [],
    customerAverage: customerAverages.data?.find((r) => r.courier_id === id) ?? null,
    customerRatings: customerRatings.data ?? [],
    cash: cash.data ?? [],
    campaign: campaign.data?.value === true,
    error:
      courier.error ?? passes.error ?? orders.error ?? ratings.error ?? (isMissingFunction(customerAverages.error) ? null : (customerAverages.error ?? customerRatings.error)) ?? (isMissingFunction(cash.error) ? null : cash.error),
  };
}

/** One shop with its subscriptions and latest orders. */
/** The email of a shop or a courier: '' when they have none, undefined when it could not be read. */
export async function loadLoginEmail(phone: string): Promise<string | undefined> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('admin_login_email', { p_phone: phone });
  return error ? undefined : (data ?? '');
}

export async function loadShop(id: string) {
  const { supabase } = await requireAdmin();
  const [shop, subs, orders, customers, staff, sla, own] = await Promise.all([
    supabase.from('shops').select('id, owner_id, name, category, status, address_text, phone, created_at, zone_id, sla_minutes, is_restaurant, zones(name), profiles(phone)').eq('id', id).maybeSingle(),
    supabase.from('subscriptions').select('id, amount_egp, starts_on, ends_on, method, with_relay, created_at').eq('shop_id', id).order('ends_on', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('orders').select(ORDER_COLUMNS).eq('shop_id', id).order('requested_at', { ascending: false }).limit(30),
    supabase.rpc('admin_shop_customer_count', { p_shop: id }),
    supabase.from('shop_staff').select('id, name, phone, user_id').eq('shop_id', id).order('created_at'),
    supabase.from('app_settings').select('value').eq('key', 'delivery_sla_min').maybeSingle(),
    supabase.rpc('super_admin_shop_row'),
  ]);
  return {
    shop: shop.data,
    // Refused for every admin but the super admin, who alone is shown the section.
    own: own.error ? null : { row: own.data?.[0] ?? null },
    slaStandard: slaMinutes(null, sla.data?.value),
    subs: subs.data ?? [],
    orders: orders.data ?? [],
    customers: customers.data ?? 0,
    staff: staff.data ?? [],
    error: shop.error ?? subs.error ?? orders.error ?? customers.error ?? staff.error,
  };
}

export async function loadZones() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('zones').select('id, name').order('name');
  return data ?? [];
}

/** The numbers on the settings page, and the zones with their borders. */
export async function loadSettings() {
  const { supabase } = await requireAdmin();
  const [rows, zones, mail, superAdmin, free] = await Promise.all([
    supabase.from('app_settings').select('key, value'),
    supabase.rpc('admin_zones'),
    supabase.rpc('admin_mail_settings'),
    supabase.rpc('is_super_admin'),
    supabase.from('couriers').select('id', { count: 'exact', head: true }).eq('status', 'approved').gte('free_until', cairoToday()),
  ]);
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
    sla: slaMinutes(null, rows.data?.find((r) => r.key === 'delivery_sla_min')?.value),
    autoLogout: autoLogoutSetting(rows.data?.find((r) => r.key === 'auto_logout')?.value),
    zones: zones.data ?? [],
    // Null for anyone but the super admin, whose switch it is.
    campaign: superAdmin.data ? { on: rows.data?.find((r) => r.key === 'launch_campaign')?.value === true, free: free.count ?? 0 } : null,
    // Null for anyone but the super admin, whom alone the database answers.
    mail: mail.error ? null : { name: mail.data?.[0]?.sender_name ?? '', email: mail.data?.[0]?.sender_email ?? '' },
    error: rows.error ?? zones.error,
  };
}
export type Zone = Awaited<ReturnType<typeof loadSettings>>['zones'][number];

/** The latest messages from shops and couriers, newest first. */
export async function loadTickets() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from('support_tickets')
    .select(
      'id, user_id, kind, body, status, reply, created_at, profiles(full_name, phone), orders(dropoff_address, shops(name), couriers(profiles(full_name)))',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  return { tickets: data ?? [], error };
}

/** The newest APK of each app, for the people the admin sends it to. */
export async function loadApps() {
  const { supabase } = await requireAdmin();
  return (await supabase.rpc('latest_apps')).data ?? [];
}

/** One request to join, to fill the form that accepts it. */
export async function loadSignup(id: string | undefined, role: 'shop' | 'courier') {
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('signup_requests').select('name, phone, area, plate_number, national_id_path, license_path').eq('id', id).eq('role', role).maybeSingle();
  if (!data) return undefined;
  const sign = async (path: string | null) => (path ? ((await supabase.storage.from('courier-docs').createSignedUrl(path, 600)).data?.signedUrl ?? null) : null);
  const [idPhoto, licensePhoto] = await Promise.all([sign(data.national_id_path), sign(data.license_path)]);
  return { name: data.name, phone: data.phone, area: data.area, plate: data.plate_number, idPhoto, licensePhoto };
}
