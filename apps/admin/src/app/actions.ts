'use server';

import { adminAddedAr, errorMessageAr, isLoginEmail, loginEmailNotSavedAr, mailTestAr, normalizeEgyptPhone } from '@mashaweer/shared';
import type { Enums } from '@mashaweer/shared';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { logWebError } from '@/lib/log';
import { cameByLink, getSupabase, requireAdmin, tryPassword } from '@/lib/supabase';

export type ActionState = { error?: string; ok?: string; values?: Record<string, string> };

export async function signIn(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await getSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email') ?? ''),
    password: String(form.get('password') ?? ''),
  });
  if (error) return { error: 'الإيميل أو كلمة السر غلط.' };
  redirect('/');
}

/** Signs out this browser only: left alone too long (see AutoLogout). */
export async function signOutIdle() {
  const supabase = await getSupabase();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/login');
}

export async function signOut() {
  const supabase = await getSupabase();
  await supabase.auth.signOut();
  redirect('/login');
}

async function adminClient() {
  const { supabase, isAdmin } = await requireAdmin();
  if (!isAdmin) throw new Error('admin_only');
  return supabase;
}

export async function setShopStatus(shopId: string, status: Enums<'shop_status'>) {
  const supabase = await adminClient();
  await supabase.rpc('admin_set_shop_status', { p_shop: shopId, p_status: status });
  revalidatePath('/', 'layout');
}

export async function setCourierStatus(courierId: string, status: Enums<'courier_status'>) {
  const supabase = await adminClient();
  await supabase.rpc('admin_set_courier_status', { p_courier: courierId, p_status: status });
  revalidatePath('/', 'layout');
}

/** For a courier held on shift by money that the shop forgot to confirm (see admin_end_shift). */
export async function endShift(courierId: string): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } = await supabase.rpc('admin_end_shift', { p_courier: courierId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return {};
}

export async function recordSubscription(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const amount = Number(form.get('amount'));
  const startsOn = String(form.get('starts_on') ?? '');
  const endsOn = String(form.get('ends_on') ?? '');
  // React resets the form after every action, so hand back what the admin typed.
  const values = { amount: String(form.get('amount') ?? ''), starts_on: startsOn, ends_on: endsOn, method: String(form.get('method') ?? 'cash'), plan: String(form.get('plan') ?? '') };
  if (!values.amount || !(amount >= 0) || !startsOn || !endsOn) return { error: 'كمّل المبلغ والتواريخ.', values };
  if (endsOn < startsOn) return { error: 'تاريخ النهاية قبل البداية.', values };
  const { error } = await supabase.rpc('record_subscription_payment', {
    p_shop: String(form.get('shop_id')),
    p_amount: amount,
    p_starts_on: startsOn,
    p_ends_on: endsOn,
    p_method: String(form.get('method')) as Enums<'payment_method'>,
    p_with_relay: values.plan === 'relay',
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتسجّل الاشتراك.' };
}

export async function recordDayPass(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const amount = Number(form.get('amount'));
  if (!(amount >= 0)) return { error: 'اكتب المبلغ.' };
  const { error } = await supabase.rpc('record_day_pass', {
    p_courier: String(form.get('courier_id')),
    p_amount: amount,
    p_method: String(form.get('method')) as Enums<'payment_method'>,
  });
  if (error) {
    return { error: error.code === '23505' ? 'رسوم النهارده متسجّلة للطيار ده قبل كده.' : errorMessageAr(error) };
  }
  revalidatePath('/', 'layout');
  return { ok: 'اتسجّلت رسوم النهارده.' };
}

export async function cancelOrder(orderId: string) {
  const supabase = await adminClient();
  await supabase.rpc('cancel_order', { p_order: orderId });
  revalidatePath('/', 'layout');
}

/** The super admin adds another admin (see supabase/functions/admin-users). */
export async function addAdmin(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  // React resets the form after every action, so hand back what was typed, without the password.
  const values = { name: String(form.get('name') ?? ''), email: String(form.get('email') ?? '') };
  const { data, error } = await supabase.functions.invoke<{ error?: string; mail?: string }>('admin-users', {
    body: { ...values, password: String(form.get('password') ?? '') },
  });
  const refused = data?.error;
  if (error || refused) return { error: errorMessageAr({ message: refused }), values };
  revalidatePath('/', 'layout');
  return { ok: adminAddedAr(data?.mail) };
}

/* The mail that sends new admins their sign-in. The database lets the super admin alone near it. */

export async function saveMail(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = { name: String(form.get('name') ?? ''), email: String(form.get('email') ?? '') };
  const { error } = await supabase.rpc('admin_save_mail_settings', {
    p_sender_name: values.name,
    p_sender_email: values.email,
    p_password: String(form.get('password') ?? ''),
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ. ابعت ميل تجربة تتأكد إنه شغال.', values };
}

export async function testMail(): Promise<ActionState> {
  const supabase = await adminClient();
  const { data, error } = await supabase.functions.invoke<{ mail?: string }>('admin-users', { body: { action: 'test_mail' } });
  const result = mailTestAr(error ? undefined : data?.mail);
  return result.ok ? { ok: result.text } : { error: result.text };
}

export async function clearMail(): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } = await supabase.rpc('admin_clear_mail_settings');
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return {};
}

export async function removeAdmin(userId: string): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } = await supabase.rpc('admin_remove', { p_user: userId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return {};
}

/** Fixes an account whose first login happened in the wrong app (see admin_set_user_role). */
export async function setUserRole(userId: string, role: 'shop' | 'courier') {
  const supabase = await adminClient();
  await supabase.rpc('admin_set_user_role', { p_user: userId, p_role: role });
  revalidatePath('/', 'layout');
}

/** Gives a waiting order to the courier the admin picked (see admin_assign_order). */
export async function assignOrder(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const courierId = String(form.get('courier_id') ?? '');
  if (!courierId) return { error: 'اختار الطيار.' };
  const { error } = await supabase.rpc('admin_assign_order', { p_order: orderId, p_courier: courierId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return { ok: 'الأوردر اتسجّل على الطيار.' };
}

/** Moves an order from the courier the admin saw on it to another one (see admin_reassign_order). */
export async function reassignOrder(orderId: string, fromCourier: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const courierId = String(form.get('courier_id') ?? '');
  if (!courierId) return { error: 'اختار الطيار.' };
  const { error } = await supabase.rpc('admin_reassign_order', { p_order: orderId, p_from: fromCourier, p_to: courierId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return { ok: 'الأوردر اتحوّل للطيار الجديد.' };
}

/** Closes an order the courier delivered but could not record: 'done', or gives up on it: 'cancel'. */
export async function closeOrder(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } =
    form.get('how') === 'done'
      ? await supabase.rpc('admin_complete_order', { p_order: orderId })
      : await supabase.rpc('cancel_order', { p_order: orderId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return { ok: 'اتسجّل.' };
}

/** Distances are typed in km and the wait in minutes; the database keeps metres and seconds. */
export async function saveSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = { radius: String(form.get('radius')), wide: String(form.get('wide')), wait: String(form.get('wait')), code: String(form.get('code') ?? '') };
  const { error } = await supabase.rpc('admin_save_settings', {
    p_radius_m: Math.round(Number(values.radius) * 1000),
    p_wide_radius_m: Math.round(Number(values.wide) * 1000),
    p_widen_after_s: Math.round(Number(values.wait) * 60),
    p_delivery_code: values.code === 'on',
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل من دلوقتي.', values };
}

/** Sums are typed in pounds and distances in km; the database keeps metres. */
export async function saveDeliveryRules(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['byDistance', 'fixed', 'full', 'span', 'min', 'restaurant', 'range', 'lateCut', 'lateMin'].map((k) => [k, String(form.get(k) ?? '')]));
  const { error } = await supabase.rpc('admin_save_delivery_rules', {
    p_auto: values.byDistance === 'on',
    p_fixed: Math.round(Number(values.fixed)),
    p_full: Math.round(Number(values.full)),
    p_span_m: Math.round(Number(values.span) * 1000),
    p_min: Math.round(Number(values.min)),
    p_restaurant: Math.round(Number(values.restaurant)),
    p_range_m: Math.round(Number(values.range) * 1000),
    p_late_cut: Math.round(Number(values.lateCut)),
    p_late_min: Math.round(Number(values.lateMin)),
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل على الأوردرات الجاية.', values };
}

/** A restaurant's order goes out alone, at its own delivery price if one is set. */
export async function setRestaurant(shopId: string, on: boolean): Promise<void> {
  const supabase = await adminClient();
  await supabase.rpc('admin_set_restaurant', { p_shop: shopId, p_on: on });
  revalidatePath('/', 'layout');
}

export async function setLaunchCampaign(on: boolean): Promise<{ error?: string }> {
  const supabase = await adminClient();
  const { error } = await supabase.rpc('admin_set_launch_campaign', { p_on: on });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return {};
}

/** What the network does by itself: who gets an order first, when an order is late, and the shops' daily summary. */
export async function saveAutomations(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['auto', 'offer', 'accept', 'pickup', 'delivery', 'summary'].map((k) => [k, String(form.get(k) ?? '')]));
  const { error } = await supabase.rpc('admin_save_automations', {
    p_auto_dispatch: values.auto === 'on',
    p_offer_seconds: Math.round(Number(values.offer)),
    p_late_accept_min: Math.round(Number(values.accept)),
    p_late_pickup_min: Math.round(Number(values.pickup)),
    p_late_delivery_min: Math.round(Number(values.delivery)),
    p_day_summary: values.summary === 'on',
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل من دلوقتي.', values };
}

/** Who is signed out after being away, and when. */
export async function saveAutoLogout(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['shop', 'courier', 'admin', 'idle', 'from', 'to'].map((k) => [k, String(form.get(k) ?? '')]));
  const { error } = await supabase.rpc('admin_save_auto_logout', {
    p_shop: values.shop === 'on',
    p_courier: values.courier === 'on',
    p_admin: values.admin === 'on',
    p_idle_min: Math.round(Number(values.idle)),
    p_from: Math.round(Number(values.from)),
    p_to: Math.round(Number(values.to)),
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل من دلوقتي.', values };
}

/** The delivery time of every shop that has none of its own. */
export async function saveDeliverySla(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = { sla: String(form.get('sla') ?? '') };
  const { error } = await supabase.rpc('admin_save_delivery_sla', { p_minutes: Math.round(Number(values.sla)) });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل من دلوقتي.', values };
}

/** An empty field puts the shop back on the standard time. */
/** The super admin adds their own shop-app number to a shop, or takes themself off it. */
export async function ownShop(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const shop = String(form.get('shop'));
  const values = { phone: String(form.get('phone') ?? '').trim() };
  const leaving = form.get('do') === 'leave';
  const phone = normalizeEgyptPhone(values.phone);
  if (!leaving && !phone) return { error: 'اكتب رقم موبايل مصري صح.', values };
  const { error } = leaving
    ? await supabase.rpc('super_admin_leave_shop', { p_shop: shop })
    : await supabase.rpc('super_admin_join_shop', { p_shop: shop, p_phone: phone! });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: leaving ? 'اتشلت من المحل.' : 'اتضفت.' };
}

export async function saveShopSla(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = { sla: String(form.get('sla') ?? '').trim() };
  const { error } = await supabase.rpc('admin_set_shop_sla', {
    p_shop: String(form.get('shop')),
    // The generated types don't know a function's argument may be null.
    p_minutes: (values.sla ? Math.round(Number(values.sla)) : null) as number,
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  return { ok: 'اتحفظ، واشتغل من دلوقتي.', values };
}

export async function saveZone(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = { name: String(form.get('name') ?? ''), active: String(form.get('active') ?? '') };
  const { error } = await supabase.rpc('admin_save_zone', {
    // Null adds a zone, and a null border means none; the generated types don't know a function's argument may be null.
    p_zone: (String(form.get('id') ?? '') || null) as string,
    p_name: values.name,
    p_active: values.active === 'on',
    p_boundary: JSON.parse(String(form.get('boundary') || 'null')),
  });
  if (error) return { error: errorMessageAr(error), values };
  revalidatePath('/', 'layout');
  redirect('/settings');
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

/** A typed email that cannot be one, checked before anything is saved. */
const badEmail = (form: FormData) => {
  const email = text(form, 'email').trim();
  return email !== '' && !isLoginEmail(email) ? 'اكتب الإيميل صح.' : null;
};

/** Saves the email of a shop or a courier, after the account itself. Nothing to do when the form has none and had none. */
async function saveLoginEmail(supabase: Awaited<ReturnType<typeof adminClient>>, phone: string, form: FormData, welcome: boolean) {
  const email = text(form, 'email').trim();
  if (!email && !text(form, 'emailBefore')) return true;
  const { error } = await supabase.rpc('admin_set_login_email', { p_phone: phone, p_email: email, p_welcome: welcome });
  return !error;
}

/** Adds a shop or a courier by phone number (see admin_add_account). */
export async function addAccount(role: 'shop' | 'courier', _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['name', 'phone', 'email', 'plate', 'category', 'zone', 'approved'].map((k) => [k, text(form, k)]));
  const invalid = badEmail(form);
  if (invalid) return { error: invalid, values };
  const phone = normalizeEgyptPhone(values.phone!) ?? '';
  const { data, error } = await supabase.rpc('admin_add_account', {
    p_role: role,
    p_phone: phone,
    p_name: values.name!,
    p_zone: (values.zone || null) as string,
    p_plate: values.plate,
    p_category: values.category,
    p_approved: values.approved === 'on',
  });
  if (error) return { error: errorMessageAr(error), values };
  const mailed = await saveLoginEmail(supabase, phone, form, true);
  revalidatePath('/', 'layout');
  if (!mailed) return { error: loginEmailNotSavedAr.add, values };
  redirect(role === 'courier' ? (data ? `/couriers/${data}` : '/couriers#waiting') : '/shops#waiting');
}

export async function saveCourier(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['name', 'phone', 'email', 'plate', 'zone'].map((k) => [k, text(form, k)]));
  const invalid = badEmail(form);
  if (invalid) return { error: invalid, values };
  const phone = normalizeEgyptPhone(values.phone!) ?? '';
  const { error } = await supabase.rpc('admin_save_courier', {
    p_courier: id,
    p_name: values.name!,
    p_phone: phone,
    p_plate: values.plate!,
    p_zone: (values.zone || null) as string,
  });
  if (error) return { error: errorMessageAr(error), values };
  const mailed = await saveLoginEmail(supabase, phone, form, false);
  revalidatePath('/', 'layout');
  if (!mailed) return { error: loginEmailNotSavedAr.edit, values };
  redirect(`/couriers/${id}`);
}

export async function saveShop(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const values = Object.fromEntries(['name', 'phone', 'email', 'category', 'address', 'zone'].map((k) => [k, text(form, k)]));
  const invalid = badEmail(form);
  if (invalid) return { error: invalid, values };
  const phone = normalizeEgyptPhone(values.phone!) ?? '';
  const { error } = await supabase.rpc('admin_save_shop', {
    p_shop: id,
    p_name: values.name!,
    p_phone: phone,
    p_category: values.category!,
    p_address: values.address!,
    p_zone: (values.zone || null) as string,
  });
  if (error) return { error: errorMessageAr(error), values };
  const mailed = await saveLoginEmail(supabase, phone, form, false);
  revalidatePath('/', 'layout');
  if (!mailed) return { error: loginEmailNotSavedAr.edit, values };
  redirect(`/shops/${id}`);
}

/** Removes one thing for good, after the button asked again (see components/confirm-delete.tsx). */
export async function deleteItem(kind: 'invite' | 'signup' | 'zone' | 'staff' | 'subscription' | 'day_pass', id: string): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } =
    kind === 'invite'
      ? await supabase.rpc('admin_delete_invite', { p_invite: id })
      : kind === 'signup'
        ? await supabase.rpc('admin_delete_signup', { p_request: id })
      : kind === 'zone'
        ? await supabase.rpc('admin_delete_zone', { p_zone: id })
        : kind === 'staff'
          ? await supabase.rpc('remove_shop_staff', { p_staff: id })
          : await supabase.rpc('admin_delete_payment', { p_kind: kind, p_id: id });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return {};
}

export async function answerTicket(ticketId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const reply = String(form.get('reply') ?? '');
  const { error } = await supabase.rpc('admin_answer_ticket', { p_ticket: ticketId, p_reply: reply, p_close: form.get('close') === 'yes' });
  if (error) return { error: errorMessageAr(error), values: { reply } };
  revalidatePath('/', 'layout');
  return { ok: 'الرد اتبعت.' };
}

/** Erases an account for good (see admin_erase_user). The photos go first: afterwards nothing says where they are. */
export async function eraseUser(userId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  if (String(form.get('confirm') ?? '').trim() !== 'امسح') return { error: 'اكتب كلمة «امسح» للتأكيد.' };
  const { count, error: openError } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .in('status', ['requested', 'accepted', 'picked_up'])
    .eq('courier_id', userId);
  if (openError) return { error: errorMessageAr(openError) };
  if (count) return { error: errorMessageAr({ message: 'account_has_open_orders' }) };
  const docs = supabase.storage.from('courier-docs');
  // What they sent with the request to join is under signup/, not their own folder.
  const { data: papers, error: papersError } = await supabase.from('couriers').select('national_id_path, license_path').eq('id', userId).maybeSingle();
  if (papersError) return { error: errorMessageAr(papersError) };
  const sent = [papers?.national_id_path, papers?.license_path].filter((p): p is string => !!p?.startsWith('signup/'));
  if (sent.length) {
    const { error } = await docs.remove(sent);
    if (error) return { error: 'صور الطيار ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.' };
  }
  const { data: files, error: listError } = await docs.list(userId);
  if (listError) return { error: 'مقدرناش نوصل لصور الطيار. جرّب تاني.' };
  if (files.length) {
    const { data: removed, error } = await docs.remove(files.map((f) => `${userId}/${f.name}`));
    if (error || removed.length !== files.length) return { error: 'صور الطيار ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.' };
  }
  // The screenshots of fees they paid by transfer.
  const fees = supabase.storage.from('order-receipts');
  const { data: shots, error: shotsError } = await fees.list(`fee/${userId}`, { limit: 1000 });
  if (shotsError) return { error: errorMessageAr(shotsError) };
  if (shots.length) {
    const { error } = await fees.remove(shots.map((f) => `fee/${userId}/${f.name}`));
    if (error) return { error: 'صور التحويلات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.' };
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
    if (ordersError) return { error: errorMessageAr(ordersError) };
    if (!orders.length) break;
    const { error } = await supabase.storage.from('order-receipts').remove(orders.map((o) => `${o.id}/receipt`));
    if (error) return { error: 'صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.' };
  }
  for (let from = 0; ; from += 1000) {
    const { data: transfers, error: ordersError } = await supabase
      .from('order_transfers')
      .select('order_id, orders!inner(shops!inner(owner_id))')
      .eq('orders.shops.owner_id', userId)
      .order('order_id')
      .range(from, from + 999);
    if (ordersError) return { error: errorMessageAr(ordersError) };
    if (!transfers.length) break;
    const { error } = await supabase.storage.from('order-receipts').remove(transfers.map((t) => `${t.order_id}/transfer`));
    if (error) return { error: 'صور الريسيتات ما اتمسحتش كلها، فالحساب لسه موجود. جرّب تاني.' };
  }
  const { error } = await supabase.rpc('admin_erase_user', { p_user: userId });
  if (error) return { error: errorMessageAr(error) };
  revalidatePath('/', 'layout');
  return { ok: 'الحساب اتمسح.' };
}

const TOO_MANY = 'جرّبت كتير. استنى دقيقة وجرّب تاني.';
const WRONG_CODE = 'الكود غلط أو وقته خلص. اكتب الكود اللي ظاهر دلوقتي.';

function readCode(form: FormData) {
  const code = String(form.get('code') ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** Null when the code is right. It can come from any of the admin's authenticator apps. */
async function checkCode(form: FormData): Promise<string | null> {
  const { supabase, user } = await requireAdmin();
  const code = readCode(form);
  if (!user || !code) return 'اكتب الـ 6 أرقام.';
  for (const factor of (user.factors ?? []).filter((f) => f.status === 'verified' && f.factor_type === 'totp')) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (!error) return null;
    if (error.status === 429) return TOO_MANY;
  }
  return WRONG_CODE;
}

/** The second step of signing in. */
export async function enterCode(_prev: ActionState, form: FormData): Promise<ActionState> {
  const error = await checkCode(form);
  if (error) return { error };
  redirect('/');
}

/** Emails a link that opens /password. Says the same for an email it does not know. */
export async function sendPasswordLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  const email = String(form.get('email') ?? '').trim();
  if (!email) return { error: 'اكتب الإيميل.' };
  const supabase = await getSupabase();
  // Supabase only sends people to addresses on its own list, whatever this header says.
  const origin = (await headers()).get('origin');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/confirm` });
  if (error?.status === 429) return { error: 'اتبعت كذا رسالة ورا بعض. استنى شوية وجرّب تاني.' };
  if (error) return { error: 'الرسالة ما اتبعتتش. جرّب تاني بعد شوية.' };
  return { ok: 'لو الإيميل ده عليه حساب، هتوصلك رسالة فيها لينك. افتحه من نفس المتصفح ده.' };
}

/** A new password for whoever is signed in: with the current one, or by the emailed link. Signs out everywhere else. */
export async function setPassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get('password') ?? '');
  if (password.length < 8) return { error: 'كلمة السر لازم تكون 8 حروف أو أكتر.' };
  if (password !== form.get('again')) return { error: 'الكلمتين مش زي بعض.' };
  const supabase = await getSupabase();
  if (!(await cameByLink(supabase))) {
    const { data } = await supabase.auth.getUser();
    const known = await tryPassword(data.user?.email ?? '', String(form.get('current') ?? ''));
    if (known === 'too_many') return { error: TOO_MANY };
    if (known === 'wrong') return { error: 'كلمة السر الحالية غلط.' };
  }
  // The emailed link is one step only: with two-step sign-in, the code is still needed.
  if (form.has('code')) {
    const error = await checkCode(form);
    if (error) return { error };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === 'same_password') return { error: 'دي نفس كلمة السر القديمة.' };
  if (error?.code === 'weak_password') return { error: 'كلمة السر دي سهلة. اختار واحدة أصعب.' };
  if (error) return { error: 'كلمة السر ما اتغيرتش. اطلب لينك جديد وجرّب تاني.' };
  await supabase.auth.signOut({ scope: 'others' });
  redirect('/');
}

export type NewFactor = { error?: string; id?: string; qr?: string; secret?: string };

/** Starts linking an authenticator app. Nothing changes for the account until confirmFactor. */
export async function startFactor(): Promise<NewFactor> {
  const supabase = await adminClient();
  const { data: list } = await supabase.auth.mfa.listFactors();
  // Left over from set-ups that were never finished.
  for (const f of list?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    issuer: 'Mashaweer',
    friendlyName: `mashaweer-${Date.now()}`,
  });
  if (error) return { error: 'ما قدرناش نبدأ. جرّب تاني.' };
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmFactor(factorId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const code = readCode(form);
  if (!code) return { error: 'اكتب الـ 6 أرقام.' };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: WRONG_CODE };
  revalidatePath('/', 'layout');
  return { ok: 'اشتغل. من دلوقتي الدخول محتاج الكود.' };
}

export async function removeFactor(factorId: string): Promise<ActionState> {
  const supabase = await adminClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) return { error: 'ما اتشالش. جرّب تاني.' };
  revalidatePath('/', 'layout');
  return { ok: 'اتشال.' };
}

/** An error in the admin's own browser (see components/error-report.tsx). */
export async function reportBrowserError(error: { message: string; stack?: string }, path: string) {
  const { supabase, isAdmin } = await requireAdmin();
  if (!isAdmin) return;
  const { data } = await supabase.auth.getSession();
  await logWebError(
    'crash.browser',
    { message: String(error.message).slice(0, 1000), stack: error.stack ? String(error.stack).slice(0, 8000) : undefined },
    String(path).slice(0, 120),
    undefined,
    data.session ? `Bearer ${data.session.access_token}` : null,
  );
}
