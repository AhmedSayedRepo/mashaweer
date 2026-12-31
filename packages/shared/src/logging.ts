import { ERROR_MESSAGES_AR } from './errors';

/**
 * What the apps have in common for logging. Events go to public.log_events and admins read them
 * on the dashboard's "السجل" page. Never put a customer's name, phone or address in an event:
 * log ids, and pass free text through redact().
 */
export type LogLevel = 'info' | 'warn' | 'error' | 'fatal';
export type LogApp = 'shop' | 'courier' | 'admin_mobile' | 'admin_web' | 'server';
export type LogData = Record<string, unknown>;

export type LogEvent = {
  at: string;
  level: LogLevel;
  event: string;
  message?: string;
  screen?: string;
  data?: LogData;
  /** Set when the event belongs to an earlier run of the app (a crash found on the next launch). */
  session?: string;
};

/** Removes phone numbers, emails, sign-in tokens and map coordinates from text. */
export function redact(text: string): string {
  return text
    // Postgres cannot store this character, and it would make it refuse the whole batch.
    .replaceAll('\u0000', '')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '<token>')
    .replace(/[^\s"'<>@=]+@[^\s"'<>@]+\.[a-z]{2,}/gi, '<email>')
    .replace(/(?<![\w.-])(?:\+|00)?(?:20)?0?1[0125]\d{8}(?![\w-])/g, '<phone>')
    .replace(/-?\d{1,3}\.\d{4,}/g, '<coord>');
}

/** redact() for every string inside a value, with long strings and deep objects cut short. */
export function redactData(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redact(value).slice(0, 4000);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= 4) return '…';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactData(v, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactData(v, depth + 1)]));
}

export function describeError(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error || (typeof error === 'object' && error !== null && 'message' in error)) {
    const e = error as { name?: string; message?: unknown; stack?: unknown };
    const name = e.name && e.name !== 'Error' ? `${e.name}: ` : '';
    return { message: `${name}${String(e.message)}`, ...(typeof e.stack === 'string' ? { stack: e.stack } : {}) };
  }
  if (typeof error === 'string') return { message: error };
  try {
    return { message: JSON.stringify(error) ?? String(error) };
  } catch {
    return { message: String(error) };
  }
}

/** One finished call to Supabase, ready to log. */
export type RequestLog = {
  level: LogLevel;
  /** e.g. api.accept_order, db.orders, auth.otp, storage.courier-docs */
  event: string;
  message: string;
  data: LogData;
  /** True for a plain successful read: worth keeping as context for a later error, not as an event. */
  routine: boolean;
};

const SLOW_MS = 5000;
/** Functions that only read, called again and again to keep a screen fresh. */
const READ_FUNCTIONS = /^(is_admin$|admin_action_log$|my_|admin_map_|admin_report$|admin_log_|shop_order_map$|shop_order_share$|shop_month_summary$|admin_zones$|admin_courier_ratings$|admin_customer_ratings$|shop_courier_ratings$|admin_shop_customer_count$)|_board$/;
/** The courier's position, sent every 15 seconds. */
const FREQUENT_WRITES = /^(update|save)_my_locations?$/;

/** /rest/v1/rpc/accept_order -> api.accept_order. Null for calls we must not log (the log call itself). */
export function requestName(url: string): { event: string; rpc?: string } | null {
  const path = url.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0] ?? '';
  const rpc = /^\/rest\/v1\/rpc\/([\w-]+)/.exec(path)?.[1];
  if (rpc === 'log_events') return null;
  if (rpc) return { event: `api.${rpc}`, rpc };
  const rest = /^\/rest\/v1\/([\w-]+)/.exec(path)?.[1];
  if (rest) return { event: `db.${rest}` };
  const auth = /^\/auth\/v1\/([\w-]+)/.exec(path)?.[1];
  if (auth) return { event: `auth.${auth}` };
  // The object path holds the user's folder; the bucket name is enough.
  const bucket = /^\/storage\/v1\/object\/(?:sign\/|public\/|authenticated\/)?([\w-]+)/.exec(path)?.[1];
  if (bucket) return { event: `storage.${bucket}` };
  return { event: 'http.other' };
}

export type RequestResult = {
  url: string;
  method: string;
  ms: number;
  /** Null when no answer arrived (no network, timeout). */
  status: number | null;
  /** The error body's code and message, or the network error's text. */
  code?: string;
  message?: string;
};

export function describeRequest(r: RequestResult): RequestLog | null {
  const name = requestName(r.url);
  if (!name) return null;
  const data: LogData = { method: r.method, ms: Math.round(r.ms), ...(r.status === null ? {} : { status: r.status }) };
  if (r.code) data.code = r.code;
  const message = redact(r.message ?? '');

  if (r.status === null) return { level: 'warn', event: name.event, message: `network: ${message || 'no answer'}`, data, routine: false };
  if (r.status >= 400) {
    // Our own rules saying no (e.g. order_already_taken), a wrong code or a rate limit are
    // expected in normal use; anything else means something is broken.
    const expected = message.trim() in ERROR_MESSAGES_AR || r.status === 429 || (name.event.startsWith('auth.') && r.status < 500);
    return { level: expected ? 'warn' : 'error', event: name.event, message: message || `HTTP ${r.status}`, data, routine: false };
  }
  if (r.ms >= SLOW_MS) return { level: 'warn', event: name.event, message: 'slow', data, routine: false };
  const read = name.rpc ? READ_FUNCTIONS.test(name.rpc) || FREQUENT_WRITES.test(name.rpc) : r.method === 'GET' || r.method === 'HEAD';
  return { level: 'info', event: name.event, message: 'ok', data, routine: read };
}

type FetchLike = typeof fetch;

/** Wraps fetch so every call is reported to `onDone`. The response and errors pass through untouched. */
export function loggedFetch(base: FetchLike, onDone: (log: RequestLog, init: RequestInit | undefined) => void): FetchLike {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
    const started = Date.now();
    const done = (rest: Pick<RequestResult, 'status' | 'code' | 'message'>) => {
      try {
        const log = describeRequest({ url, method, ms: Date.now() - started, ...rest });
        if (log) onDone(log, init);
      } catch {
        // Logging never gets in the way of the call itself.
      }
    };
    let res: Response;
    try {
      res = await base(input, init);
    } catch (e) {
      // A call the app itself cancelled is not a problem.
      if (!init?.signal?.aborted) done({ status: null, message: describeError(e).message });
      throw e;
    }
    if (res.ok) {
      done({ status: res.status });
      return res;
    }
    try {
      // Not awaited: the caller gets its response right away.
      res
        .clone()
        .json()
        .then((body: Record<string, unknown> | null) =>
          // `details` is left out on purpose: Postgres puts row values in it.
          done({
            status: res.status,
            code: String(body?.code ?? body?.error_code ?? '') || undefined,
            message: String(body?.message ?? body?.msg ?? body?.error_description ?? body?.error ?? '') || undefined,
          }),
        )
        .catch(() => done({ status: res.status }));
    } catch {
      done({ status: res.status });
    }
    return res;
  };
}

/** The short code a user can read out from the error screen: the start of the session id. */
export function supportCode(session: string): string {
  return session.replace(/-/g, '').slice(0, 6).toUpperCase();
}

export const LOG_APP_AR: Record<LogApp, string> = {
  shop: 'تطبيق المحل',
  courier: 'تطبيق الطيار',
  admin_mobile: 'أدمن الموبايل',
  admin_web: 'لوحة الإدارة',
  server: 'السيرفر',
};

export const LOG_LEVEL_AR: Record<LogLevel, string> = { info: 'خطوة', warn: 'تنبيه', error: 'خطأ', fatal: 'قفلة' };

const EVENT_AR: Record<string, string> = {
  'app.start': 'فتح التطبيق من الأول',
  'app.open': 'رجع للتطبيق',
  'app.background': 'خرج من التطبيق',
  screen: 'فتح شاشة',
  tap: 'داس على',
  shown_error: 'ظهرله رسالة خطأ',
  open_dialer: 'اتصل بالتليفون',
  open_maps: 'فتح الخرايط',
  'crash.js': 'خطأ في كود التطبيق',
  'crash.screen': 'شاشة وقعت',
  'crash.native': 'التطبيق قفل فجأة',
  'crash.unknown': 'التطبيق قفل فجأة',
  'crash.not_responding': 'التطبيق علّق',
  'crash.server': 'صفحة وقعت في لوحة الإدارة',
  'crash.browser': 'خطأ في متصفح الأدمن',
  'exit.low_memory': 'أندرويد قفل التطبيق (الذاكرة خلصت)',
  'exit.resources': 'أندرويد قفل التطبيق (استهلاك عالي)',
  'error.promise': 'خطأ محدش مسكه',
  'error.load': 'بيانات ما اتحمّلتش',
  'error.read_file': 'ملف ما اتقراش',
  'error.open_dialer': 'الاتصال ما فتحش',
  'error.open_maps': 'الخرايط ما فتحتش',
  'error.receipt_fill': 'الريسيت ما اتكتبش في الأوردر',
  'live.disconnected': 'التحديث اللحظي فصل',
  'push.ready': 'الإشعارات اشتغلت',
  'push.denied': 'رفض إذن الإشعارات',
  'push.tap': 'داس على إشعار',
  'share.failed': 'رسالة العميل ما اتفتحتش',
  'push.failed': 'الإشعارات ما اشتغلتش',
  'location.started': 'التتبع بدأ',
  'location.denied': 'رفض إذن الموقع',
  'location.no_background': 'من غير إذن الموقع في الخلفية',
  'location.rate_failed': 'سرعة التتبع ما اتغيرتش',
  'error.open_battery': 'إعدادات البطارية ما فتحتش',
  'location.failed': 'الموقع ما اتحددش',
  'location.background_failed': 'التتبع في الخلفية ما اشتغلش',
  'location.not_sent': 'الموقع ما اتبعتش',
  'whatsapp.failed': 'رسالة واتساب ما اتبعتتش',
  'auth.signed_out': 'خرج من الحساب',
  'auth.factors': 'كود الدخول بخطوتين',
  'auth.otp': 'طلب كود الدخول',
  'auth.verify': 'تأكيد كود الدخول',
  'auth.token': 'دخول / تجديد الدخول',
  'auth.user': 'مراجعة الحساب',
  'auth.logout': 'خروج',
  'api.request_courier': 'طلب طيار',
  'api.accept_order': 'قبول أوردر',
  'api.advance_order': 'تغيير حالة أوردر',
  'api.cancel_order': 'إلغاء أوردر',
  'api.deliver_order': 'تسليم أوردر بالكود',
  'api.rate_courier': 'تقييم طيار',
  'api.courier_read_receipt': 'قراءة ريسيت الطيار',
  'api.courier_fill_from_receipt': 'بيانات الريسيت في الأوردر',
  'api.admin_save_delivery_rules': 'تغيير رسوم التوصيل والطلعة',
  'api.admin_set_restaurant': 'تحديد محل كمطعم',
  'api.accept_courier_terms': 'الموافقة على شروط الطيار',
  'api.shop_receive_late_cuts': 'استلام خصم التأخير',
  'api.add_shop_staff': 'إضافة موظف للمحل',
  'api.accept_shop_invite': 'موظف دخل المحل',
  'api.remove_shop_staff': 'شيل موظف من المحل',
  'api.open_ticket': 'رسالة للإدارة',
  'api.admin_answer_ticket': 'رد على رسالة',
  'api.admin_save_settings': 'تغيير إعدادات التوزيع',
  'api.admin_save_zone': 'حفظ منطقة',
  'api.admin_erase_user': 'مسح حساب',
  'api.set_courier_availability': 'بدء / إنهاء الوردية',
  'api.note_unpaid_start': 'طيار عايز يبدأ من غير رسوم',
  'api.update_my_location': 'إرسال مكان الطيار',
  'api.courier_board': 'تحميل أوردرات الطيار',
  'api.shop_board': 'تحميل أوردرات المحل',
  'api.shop_order_map': 'تحميل خريطة الأوردر',
  'api.shop_order_share': 'لينك متابعة العميل',
  'api.my_shop_location': 'تحميل مكان المحل',
  'api.register_shop': 'تسجيل محل',
  'api.register_courier': 'تسجيل طيار',
  'api.register_push_token': 'تسجيل الإشعارات',
  'api.import_shop_customers': 'استيراد عملاء',
  'api.delete_shop_customer': 'مسح عميل',
  'api.set_my_courier_doc': 'حفظ ورق الطيار',
  'api.admin_assign_order': 'إسناد أوردر لطيار',
  'api.admin_reassign_order': 'تحويل أوردر لطيار تاني',
  'api.admin_complete_order': 'تسجيل أوردر إنه اتسلّم',
  'api.save_my_locations': 'إرسال أماكن اتحفظت من غير نت',
  'api.unregister_push_token': 'وقف الإشعارات على الموبايل',
  'api.admin_set_shop_status': 'تغيير حالة محل',
  'api.admin_courier_cash': 'تحميل الفلوس اللي مع الطيارين',
  'api.admin_end_shift': 'إنهاء وردية طيار',
  'api.admin_set_courier_status': 'تغيير حالة طيار',
  'api.admin_set_user_role': 'تغيير نوع حساب',
  'api.record_subscription_payment': 'تسجيل اشتراك',
  'api.record_day_pass': 'تسجيل رسوم يوم',
  'api.courier_send_fee': 'طيار بعت تحويل الرسوم',
  'api.shop_send_fee': 'محل بعت تحويل الاشتراك',
  'api.admin_confirm_fee_transfer': 'قبول تحويل رسوم',
  'api.admin_refuse_fee_transfer': 'رفض تحويل رسوم',
  'api.admin_set_shop_fee': 'تحديد مبلغ محل',
  'storage.courier-docs': 'صور ورق الطيار',
};

/** What an event means, in words the admin uses. Unknown events show their own name. */
export function logEventAr(event: string): string {
  return EVENT_AR[event] ?? event;
}

/** The likely reason behind common failures, or null when the message has to speak for itself. */
export function logMessageAr(event: string, message: string): string | null {
  const known = ERROR_MESSAGES_AR[message.trim()];
  if (known) return known;
  if (message.startsWith('network:')) return 'مفيش نت أو السيرفر ما ردّش.';
  if (message === 'slow') return 'السيرفر ردّ بس بعد أكتر من 5 ثواني.';
  if (/api key not found/i.test(message)) return 'نسخة التطبيق دي ناقصها مفتاح خرايط جوجل.';
  if (/OutOfMemoryError/.test(message)) return 'ذاكرة الموبايل خلصت.';
  if (event.startsWith('auth.') && /expired|invalid/i.test(message)) return 'الكود أو بيانات الدخول غلط أو انتهت.';
  if (/JWT expired/i.test(message)) return 'الدخول انتهى ومحتاج يتجدّد.';
  return null;
}
