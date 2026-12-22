import { cairoToday, type AdminReport } from '@mashaweer/shared';
import { cache } from 'react';
import { formatDate } from './format';
import { requireAdmin, type getSupabase } from './supabase';

type Client = Awaited<ReturnType<typeof getSupabase>>;

/** Everything the admin screens read. The network is small, so one load serves every page. */
export async function loadNetwork(supabase: Client) {
  const today = cairoToday();
  const [shops, couriers, subs, passes, orders, profiles] = await Promise.all([
    supabase.from('shops').select('id, owner_id, name, category, status, address_text, zones(name), profiles(phone)').order('created_at'),
    supabase.from('couriers').select('id, plate_number, status, is_available, national_id_path, license_path, zones(name), profiles(full_name, phone)').order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on').order('ends_on', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
    supabase
      .from('orders')
      .select(
        'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, dropoff_address, delivery_fee_egp, order_value_egp, courier_id, shops(name), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))',
      )
      .order('requested_at', { ascending: false })
      .limit(200),
    supabase.from('profiles').select('id, phone, role, created_at').in('role', ['shop', 'courier']),
  ]);

  const latestSub = new Map<string, string>();
  for (const s of subs.data ?? []) if (!latestSub.has(s.shop_id)) latestSub.set(s.shop_id, s.ends_on);
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));
  const error = shops.error ?? couriers.error ?? subs.error ?? passes.error ?? orders.error ?? profiles.error;

  // Accounts that signed in but never registered a shop or a courier: usually someone who
  // opened the wrong app first. The admin can switch their type.
  const shopOwners = new Set((shops.data ?? []).map((s) => s.owner_id));
  const courierIds = new Set((couriers.data ?? []).map((c) => c.id));
  const unregistered = (profiles.data ?? []).filter((p) => (p.role === 'shop' ? !shopOwners.has(p.id) : !courierIds.has(p.id)));

  return {
    today,
    shops: shops.data ?? [],
    couriers: couriers.data ?? [],
    orders: orders.data ?? [],
    unregistered,
    latestSub,
    paidToday,
    error,
  };
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>;
export type Shop = Network['shops'][number];
export type Courier = Network['couriers'][number];
export type Order = Network['orders'][number];

/** The network for the signed-in admin, loaded once per request and shared by the layout and the page. */
export const getNetwork = cache(async () => {
  const { supabase } = await requireAdmin();
  return loadNetwork(supabase);
});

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
      .select('id, shop_id, amount_egp, starts_on, ends_on, method, created_at, shops(name)')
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
      note: `من ${formatDate(s.starts_on)} لحد ${formatDate(s.ends_on)}`,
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
  'id, status, requested_at, accepted_at, picked_up_at, delivered_at, cancelled_at, dropoff_address, delivery_fee_egp, order_value_egp, courier_id, shops(name), couriers(plate_number, profiles(full_name, phone), courier_locations(updated_at))';

/** One courier with their documents, day passes and latest orders. */
export async function loadCourier(id: string) {
  const { supabase } = await requireAdmin();
  const [courier, passes, orders] = await Promise.all([
    supabase
      .from('couriers')
      .select('id, plate_number, status, is_available, national_id_path, license_path, created_at, zones(name), profiles(full_name, phone)')
      .eq('id', id)
      .maybeSingle(),
    supabase.from('courier_day_passes').select('id, pass_date, amount_egp, method').eq('courier_id', id).order('pass_date', { ascending: false }).limit(30),
    supabase.from('orders').select(ORDER_COLUMNS).eq('courier_id', id).order('requested_at', { ascending: false }).limit(30),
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
  return { courier: c, docs, passes: passes.data ?? [], orders: orders.data ?? [], error: courier.error ?? passes.error ?? orders.error };
}

/** One shop with its subscriptions and latest orders. */
export async function loadShop(id: string) {
  const { supabase } = await requireAdmin();
  const [shop, subs, orders, customers] = await Promise.all([
    supabase.from('shops').select('id, name, category, status, address_text, phone, created_at, zones(name), profiles(phone)').eq('id', id).maybeSingle(),
    supabase.from('subscriptions').select('id, amount_egp, starts_on, ends_on, method, created_at').eq('shop_id', id).order('ends_on', { ascending: false }),
    supabase.from('orders').select(ORDER_COLUMNS).eq('shop_id', id).order('requested_at', { ascending: false }).limit(30),
    supabase.from('shop_customers').select('id', { count: 'exact', head: true }).eq('shop_id', id),
  ]);
  return {
    shop: shop.data,
    subs: subs.data ?? [],
    orders: orders.data ?? [],
    customers: customers.count ?? 0,
    error: shop.error ?? subs.error ?? orders.error,
  };
}
