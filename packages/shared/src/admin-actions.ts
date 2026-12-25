import type { Json } from './database.types';
import { formatEgp } from './orders';

type Change = [Json, Json];

const STATUS: Record<string, Record<string, string>> = {
  shops: { active: 'فعّل المحل', suspended: 'وقف المحل', pending: 'رجّع المحل للانتظار' },
  couriers: { approved: 'وافق على الطيار', suspended: 'وقف الطيار', pending: 'رجّع الطيار للانتظار' },
  orders: { cancelled: 'لغى أوردر', delivered: 'سجّل إن أوردر اتسلّم' },
};

const DELETED: Record<string, (d: Record<string, Change | undefined>) => string> = {
  subscriptions: (d) => `مسح اشتراك ${formatEgp(Number(d.amount_egp?.[0]))}`,
  courier_day_passes: (d) => `مسح رسوم يوم ${formatEgp(Number(d.amount_egp?.[0]))}`,
  zones: (d) => `مسح منطقة ${String(d.name?.[0] ?? '')}`,
  shop_fees: () => 'شال المبلغ الشهري لمحل',
};

/** What an admin did, in words. `details` is {"column": [before, after]} (see log_admin_action). */
export function describeAction(action: string, details: Json): string {
  const [table = '', op] = action.split('.');
  const d = (details ?? {}) as Record<string, Change | undefined>;
  const after = (c: string) => d[c]?.[1];
  if (table === 'account_invites') return `${op === 'insert' ? 'ضاف' : 'شال'} ${(op === 'insert' ? after('role') : d.role?.[0]) === 'courier' ? 'طيار' : 'محل'} بالرقم قبل ما يدخل`;
  if (table === 'signup_requests') return 'قفل طلب انضمام من صفحة الموقع';
  if (table === 'mail_settings') return op === 'delete' ? 'شال ميل الإرسال' : 'غيّر ميل الإرسال';
  if (op === 'delete') return DELETED[table]?.(d) ?? `مسح سطر من ${table}`;
  if (table === 'orders' && d.courier_id && after('status') !== 'cancelled') return d.courier_id[0] ? 'حوّل أوردر لطيار تاني' : 'ادى أوردر لطيار';
  if (table === 'subscriptions' && op === 'insert') return `سجّل اشتراك ${after('with_relay') ? 'مع Relay ' : ''}${formatEgp(Number(after('amount_egp')))}`;
  if (table === 'courier_day_passes' && op === 'insert') return `سجّل رسوم يوم ${formatEgp(Number(after('amount_egp')))}`;
  if (table === 'shop_fees') return d.amount_egp ? `حدد المبلغ الشهري لمحل: ${formatEgp(Number(after('amount_egp')))}` : 'غيّر اشتراك محل';
  if (table === 'profiles' && !d.role) return d.phone ? 'غيّر رقم موبايل حساب' : 'غيّر اسم حساب';
  if (table === 'profiles' && after('role') === 'admin') return 'ضاف أدمن';
  if (table === 'profiles' && d.role?.[0] === 'admin') return 'شال أدمن';
  if (table === 'profiles') return after('role') === 'courier' ? 'غيّر حساب لطيار' : after('role') === 'shop' ? 'غيّر حساب لمحل' : 'غيّر صلاحية حساب';
  if (table === 'app_settings') return `غيّر إعداد من ${String(d.value?.[0] ?? '')} لـ ${String(after('value') ?? '')}`;
  if (table === 'zones') return op === 'insert' ? `ضاف منطقة ${String(after('name') ?? '')}` : 'عدّل منطقة';
  if (table === 'support_tickets') return after('status') === 'closed' ? 'رد على رسالة وقفلها' : 'رد على رسالة';
  if (table === 'shops' && d.sla_minutes && !d.status) return after('sla_minutes') ? `حدد مهلة توصيل محل: ${String(after('sla_minutes'))} دقيقة` : 'رجّع محل للمهلة العادية';
  if (table === 'shops' && !d.status) return 'عدّل بيانات محل';
  if (table === 'couriers' && !d.status) return 'عدّل بيانات طيار';
  return STATUS[table]?.[String(after('status'))] ?? `عدّل ${table}`;
}
