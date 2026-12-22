import { normalizeEgyptPhone, type LogApp, type LogLevel } from '@mashaweer/shared';
import { requireAdmin } from './supabase';

const COLUMNS =
  'id, occurred_at, app, level, event, message, screen, data, user_id, session_id, app_version, device, fingerprint, profiles(full_name, phone, role, shops(name))';

export const LOG_RANGES = { day: { label: 'آخر 24 ساعة', hours: 24 }, week: { label: 'آخر 7 أيام', hours: 24 * 7 }, month: { label: 'آخر 30 يوم', hours: 24 * 30 } };
export type LogRange = keyof typeof LOG_RANGES;

export function sinceFor(range: LogRange) {
  return new Date(Date.now() - LOG_RANGES[range].hours * 3_600_000).toISOString();
}

/** The same failure grouped into one row, worst and newest first. */
export async function loadProblems(range: LogRange) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('admin_log_problems', { p_since: sinceFor(range) });
  return { problems: data ?? [], error };
}
export type Problem = Awaited<ReturnType<typeof loadProblems>>['problems'][number];

/** Characters that mean something in a LIKE pattern, taken literally. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/** Single events, newest first. `q` can be a phone, a problem code, a shop's or person's name, or words from the message. */
export async function loadEvents(f: { range: LogRange; app?: LogApp; q?: string; fingerprint?: string; limit?: number }) {
  const { supabase } = await requireAdmin();
  let query = supabase.from('app_logs').select(COLUMNS).gte('occurred_at', sinceFor(f.range)).order('occurred_at', { ascending: false }).limit(f.limit ?? 200);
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
            supabase.from('profiles').select('id').ilike('full_name', like(q)).limit(50),
            supabase.from('shops').select('owner_id').ilike('name', like(q)).limit(50),
          ]);
      const ids = [...(people.data ?? []).map((p) => p.id), ...(shops?.data ?? []).map((s) => s.owner_id)];
      if (ids.length || phone) query = query.in('user_id', ids);
      else query = query.ilike('message', like(q));
    }
  }
  const { data, error } = await query;
  return { events: data ?? [], error };
}
export type LogRow = Awaited<ReturnType<typeof loadEvents>>['events'][number];

/** Everything that happened in one run of an app, in order. */
export async function loadSession(id: string) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from('app_logs')
    .select(COLUMNS)
    .eq('session_id', id)
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(500);
  return { events: (data ?? []).reverse(), error };
}

export const LEVEL_TONE = { info: 'none', warn: 'warn', error: 'bad', fatal: 'bad' } as const;
export const asLevel = (v: string) => v as LogLevel;
export const asApp = (v: string) => v as LogApp;

export function whoIs(row: LogRow) {
  const p = row.profiles;
  if (!p) return 'من غير تسجيل دخول';
  return p.shops?.name || p.full_name || (p.role === 'admin' ? 'الأدمن' : 'من غير اسم');
}

const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'Africa/Cairo' });
export const formatLogTime = (iso: string) => timeFmt.format(new Date(iso));

const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Africa/Cairo' });
/** 09:32:11 in Cairo, or nothing when the phone sent no usable time. */
export const formatClock = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? clockFmt.format(new Date(iso)) : '');

type Step = { at?: string; what?: string };

/** The parts of an event's data that get their own place on the page, and the rest. */
export function splitData(data: LogRow['data']) {
  const { stack, steps, ...rest } = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
  return {
    stack: typeof stack === 'string' ? stack : null,
    steps: Array.isArray(steps) ? (steps as Step[]).filter((s) => typeof s?.what === 'string') : [],
    rest,
  };
}

/** Plain text of an event, to paste to whoever will fix it. */
export function eventReport(row: LogRow) {
  const { stack, steps, rest } = splitData(row.data);
  return [
    `${row.level.toUpperCase()} ${row.event}: ${row.message}`,
    `time: ${row.occurred_at} | app: ${row.app} ${row.app_version ?? ''} | screen: ${row.screen ?? '-'} | device: ${row.device ?? '-'}`,
    `log id: ${row.id} | session: ${row.session_id ?? '-'} | user id: ${row.user_id ?? '-'}`,
    Object.keys(rest).length ? `data: ${JSON.stringify(rest)}` : '',
    steps.length ? `steps before it:\n${steps.map((s) => `  ${s.at ?? ''} ${s.what}`).join('\n')}` : '',
    stack ? `stack:\n${stack}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
