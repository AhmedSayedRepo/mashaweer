import { describeError, loggedFetch, redact, redactData, type LogData, type LogEvent, type LogLevel } from '@mashaweer/shared';
import { after } from 'next/server';

/**
 * The dashboard's side of the app log (see packages/shared/src/logging.ts): actions the admin
 * takes, failed calls and errors go to the same place as the apps' events.
 */
async function send(events: LogEvent[], authorization?: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/rpc/log_events`, {
      method: 'POST',
      cache: 'no-store',
      headers: { apikey: key, 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
      body: JSON.stringify({
        p_context: { app: 'admin_web', version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? 'dev' },
        p_events: events,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // The dashboard works the same without its log.
  }
}

function event(level: LogLevel, name: string, message: string, data?: LogData, screen?: string): LogEvent {
  return { at: new Date().toISOString(), level, event: name, message: redact(message), screen, data: data && (redactData(data) as LogData) };
}

/** For Supabase clients: logs actions and failures once the response has gone out. Plain reads are skipped. */
export const supabaseFetch = loggedFetch(fetch, (r, init) => {
  if (r.routine) return;
  // Sent as the same admin who made the call, so the log says who did it.
  const authorization = new Headers(init?.headers).get('authorization');
  after(() => send([event(r.level, r.event, r.message, r.data)], authorization));
});

export async function logWebError(name: string, error: unknown, screen?: string, data?: LogData, authorization?: string | null) {
  const { message, stack } = describeError(error);
  await send([event('error', name, message, { ...data, ...(stack ? { stack } : {}) }, screen)], authorization);
}
