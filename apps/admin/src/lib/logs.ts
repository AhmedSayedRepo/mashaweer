import { likePattern as like, normalizeEgyptPhone, sinceFor, type LogApp, type LogLevel, type LogRange } from '@mashaweer/shared';
import { requireAdmin } from './supabase';

const COLUMNS =
  'id, occurred_at, app, level, event, message, screen, data, user_id, session_id, app_version, device, fingerprint, profiles(full_name, phone, role, shops(name))';

export { eventReport, LOG_RANGES, splitData, whoIs, type LogRange } from '@mashaweer/shared';

/** The same failure grouped into one row, worst and newest first. */
export async function loadProblems(range: LogRange) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('admin_log_problems', { p_since: sinceFor(range) });
  return { problems: data ?? [], error };
}
export type Problem = Awaited<ReturnType<typeof loadProblems>>['problems'][number];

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

const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'Africa/Cairo' });
export const formatLogTime = (iso: string) => timeFmt.format(new Date(iso));

const clockFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Africa/Cairo' });
/** 09:32:11 in Cairo, or nothing when the phone sent no usable time. */
export const formatClock = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? clockFmt.format(new Date(iso)) : '');
