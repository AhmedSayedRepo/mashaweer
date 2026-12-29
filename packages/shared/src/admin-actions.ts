import type { Json } from './database.types';
import { formatEgp } from './orders';
import { tr } from './i18n';

type Change = [Json, Json];

const STATUS: Record<string, Record<string, string>> = {
  shops: { active: tr('فعّل المحل'), suspended: tr('وقف المحل'), pending: tr('رجّع المحل للانتظار') },
  couriers: { approved: tr('وافق على الطيار'), suspended: tr('وقف الطيار'), pending: tr('رجّع الطيار للانتظار') },
  orders: { cancelled: tr('لغى أوردر'), delivered: tr('سجّل إن أوردر اتسلّم') },
};

const DELETED: Record<string, (d: Record<string, Change | undefined>) => string> = {
  subscriptions: (d) => tr('مسح اشتراك {0}', formatEgp(Number(d.amount_egp?.[0]))),
  courier_day_passes: (d) => tr('مسح رسوم يوم {0}', formatEgp(Number(d.amount_egp?.[0]))),
  zones: (d) => tr('مسح منطقة {0}', String(d.name?.[0] ?? '')),
  shop_fees: () => tr('شال المبلغ الشهري لمحل'),
  shop_staff: (d) => (d.admin_id?.[0] ? tr('شال نفسه من محل') : tr('شال موظف من محل')),
};

/** What an admin did, in words. `details` is {"column": [before, after]} (see log_admin_action). */
export function describeAction(action: string, details: Json): string {
  const [table = '', op] = action.split('.');
  const d = (details ?? {}) as Record<string, Change | undefined>;
  const after = (c: string) => d[c]?.[1];
  if (table === 'account_invites') return tr('{0} {1} بالرقم قبل ما يدخل', op === 'insert' ? tr('ضاف') : tr('شال'), (op === 'insert' ? after('role') : d.role?.[0]) === 'courier' ? tr('طيار') : tr('محل'));
  if (table === 'shop_staff' && op === 'insert') return tr('ضاف نفسه على محل');
  if (table === 'signup_requests') return tr('قفل طلب انضمام من صفحة الموقع');
  if (table === 'mail_settings') return op === 'delete' ? tr('شال ميل الإرسال') : tr('غيّر ميل الإرسال');
  if (table === 'login_codes') return tr('شاف كود دخول لرقم آخره {0}', String(after('number') ?? ''));
  if (table === 'login_emails') return op === 'delete' ? tr('شال إيميل كود الدخول') : tr('غيّر إيميل كود الدخول');
  if (op === 'delete') return DELETED[table]?.(d) ?? tr('مسح سطر من {0}', table);
  if (table === 'orders' && d.courier_id && after('status') !== 'cancelled') return d.courier_id[0] ? tr('حوّل أوردر لطيار تاني') : tr('ادى أوردر لطيار');
  if (table === 'subscriptions' && op === 'insert') return tr('سجّل اشتراك {0}{1}', after('with_relay') ? tr('مع Relay ') : '', formatEgp(Number(after('amount_egp'))));
  if (table === 'courier_day_passes' && op === 'insert') return tr('سجّل رسوم يوم {0}', formatEgp(Number(after('amount_egp'))));
  if (table === 'shop_fees') return d.amount_egp ? tr('حدد المبلغ الشهري لمحل: {0}', formatEgp(Number(after('amount_egp')))) : tr('غيّر اشتراك محل');
  if (table === 'profiles' && !d.role) return d.phone ? tr('غيّر رقم موبايل حساب') : tr('غيّر اسم حساب');
  if (table === 'profiles' && after('role') === 'admin') return tr('ضاف أدمن');
  if (table === 'profiles' && d.role?.[0] === 'admin') return tr('شال أدمن');
  if (table === 'profiles') return after('role') === 'courier' ? tr('غيّر حساب لطيار') : after('role') === 'shop' ? tr('غيّر حساب لمحل') : tr('غيّر صلاحية حساب');
  if (table === 'app_settings' && typeof after('value') === 'boolean') return after('value') ? tr('فعّل حملة الانطلاق') : tr('وقّف حملة الانطلاق');
  if (table === 'app_settings' && typeof after('value') === 'object') return tr('غيّر الخروج التلقائي');
  if (table === 'app_settings') return tr('غيّر إعداد من {0} لـ {1}', String(d.value?.[0] ?? ''), String(after('value') ?? ''));
  if (table === 'zones') return op === 'insert' ? tr('ضاف منطقة {0}', String(after('name') ?? '')) : tr('عدّل منطقة');
  if (table === 'support_tickets') return after('status') === 'closed' ? tr('رد على رسالة وقفلها') : tr('رد على رسالة');
  if (table === 'shops' && d.sla_minutes && !d.status) return after('sla_minutes') ? tr('حدد مهلة توصيل محل: {0} دقيقة', String(after('sla_minutes'))) : tr('رجّع محل للمهلة العادية');
  if (table === 'shops' && !d.status) return tr('عدّل بيانات محل');
  if (table === 'couriers' && !d.status) return tr('عدّل بيانات طيار');
  return STATUS[table]?.[String(after('status'))] ?? tr('عدّل {0}', table);
}
