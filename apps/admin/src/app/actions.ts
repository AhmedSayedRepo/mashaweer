'use server';

import { errorMessageAr } from '@mashaweer/shared';
import type { Enums } from '@mashaweer/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { logWebError } from '@/lib/log';
import { getSupabase, requireAdmin } from '@/lib/supabase';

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

export async function recordSubscription(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await adminClient();
  const amount = Number(form.get('amount'));
  const startsOn = String(form.get('starts_on') ?? '');
  const endsOn = String(form.get('ends_on') ?? '');
  // React resets the form after every action, so hand back what the admin typed.
  const values = { amount: String(form.get('amount') ?? ''), starts_on: startsOn, ends_on: endsOn, method: String(form.get('method') ?? 'cash') };
  if (!(amount >= 0) || !startsOn || !endsOn) return { error: 'كمّل المبلغ والتواريخ.', values };
  if (endsOn < startsOn) return { error: 'تاريخ النهاية قبل البداية.', values };
  const { error } = await supabase.rpc('record_subscription_payment', {
    p_shop: String(form.get('shop_id')),
    p_amount: amount,
    p_starts_on: startsOn,
    p_ends_on: endsOn,
    p_method: String(form.get('method')) as Enums<'payment_method'>,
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

const WRONG_CODE = 'الكود غلط أو وقته خلص. اكتب الكود اللي ظاهر دلوقتي.';

function readCode(form: FormData) {
  const code = String(form.get('code') ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** The second step of signing in. The code can come from any of the admin's authenticator apps. */
export async function enterCode(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await requireAdmin();
  const code = readCode(form);
  if (!user || !code) return { error: 'اكتب الـ 6 أرقام.' };
  for (const factor of (user.factors ?? []).filter((f) => f.status === 'verified' && f.factor_type === 'totp')) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (!error) redirect('/');
    if (error.status === 429) return { error: 'جرّبت كتير. استنى دقيقة وجرّب تاني.' };
  }
  return { error: WRONG_CODE };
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
