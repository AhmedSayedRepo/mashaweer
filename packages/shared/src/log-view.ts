import type { Json } from './database.types';
import { tr } from './i18n';

/** How the admin reads the log, on the dashboard and in the admin app. */

export const LOG_RANGES = { day: { label: tr('آخر 24 ساعة'), hours: 24 }, week: { label: tr('آخر 7 أيام'), hours: 24 * 7 }, month: { label: tr('آخر 30 يوم'), hours: 24 * 30 } };
export type LogRange = keyof typeof LOG_RANGES;

export function sinceFor(range: LogRange) {
  return new Date(Date.now() - LOG_RANGES[range].hours * 3_600_000).toISOString();
}

/** Characters that mean something in a LIKE pattern, taken literally. */
export const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/** One app_logs row with the person it belongs to. */
export type LogEventRow = {
  id: number | string;
  occurred_at: string;
  app: string;
  level: string;
  event: string;
  message: string;
  screen: string | null;
  data: Json;
  user_id: string | null;
  session_id: string | null;
  app_version: string | null;
  device: string | null;
  profiles: { full_name: string | null; role: string; shops: { name: string } | { name: string }[] | null } | null;
};

export function whoIs(row: Pick<LogEventRow, 'profiles'>) {
  const p = row.profiles;
  if (!p) return tr('من غير تسجيل دخول');
  const shop = Array.isArray(p.shops) ? p.shops[0] : p.shops;
  return shop?.name || p.full_name || (p.role === 'admin' ? tr('الأدمن') : tr('من غير اسم'));
}

type Step = { at?: string; what?: string };

/** The parts of an event's data that get their own place on the page, and the rest. */
export function splitData(data: Json) {
  const { stack, steps, ...rest } = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
  return {
    stack: typeof stack === 'string' ? stack : null,
    steps: Array.isArray(steps) ? (steps as Step[]).filter((s) => typeof s?.what === 'string') : [],
    rest,
  };
}

/** Plain text of an event, to send to whoever will fix it. */
export function eventReport(row: Omit<LogEventRow, 'profiles'>) {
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
