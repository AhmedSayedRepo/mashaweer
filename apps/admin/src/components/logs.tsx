import { LOG_APP_AR, LOG_LEVEL_AR, logEventAr, logMessageAr } from '@mashaweer/shared';
import Link from 'next/link';
import { asApp, asLevel, eventReport, formatClock, formatLogTime, LEVEL_TONE, splitData, whoIs, type LogRow } from '@/lib/logs';
import { CopyButton } from './copy-button';
import { Badge } from './ui';

export function LevelBadge({ level }: { level: string }) {
  return <Badge tone={LEVEL_TONE[asLevel(level)]}>{LOG_LEVEL_AR[asLevel(level)]}</Badge>;
}

/** Technical text stays left to right and exactly as recorded. */
export function Raw({ children }: { children: string }) {
  if (!children || children === 'ok') return null;
  return (
    <bdi dir="auto" className="log-raw">
      {children}
    </bdi>
  );
}

/** One event: what happened, to whom and where, with the technical details folded away. */
export function LogItem({ row, inSession }: { row: LogRow; inSession?: boolean }) {
  const { stack, steps, rest } = splitData(row.data);
  const hint = logMessageAr(row.event, row.message);
  const problem = row.level !== 'info';
  const hasDetails = problem || Object.keys(rest).length > 0;
  return (
    <li className={problem ? 'log-item log-problem' : 'log-item'}>
      <time className="log-time num" dateTime={row.occurred_at}>
        {formatLogTime(row.occurred_at)}
      </time>
      <div className="log-body">
        <p className="log-title">
          {problem && <LevelBadge level={row.level} />}
          <strong>{logEventAr(row.event)}</strong>
          {hint ? <span>{hint}</span> : <Raw>{row.message}</Raw>}
        </p>
        {!inSession && (
          <p className="log-meta">
            <span>{LOG_APP_AR[asApp(row.app)]}</span>
            <span>{whoIs(row)}</span>
            {row.screen && <bdi dir="ltr">{row.screen}</bdi>}
            {row.session_id && <Link href={`/logs/session/${encodeURIComponent(row.session_id)}#e${row.id}`}>شوف عمل إيه قبلها</Link>}
          </p>
        )}
        {hasDetails && (
          <details className="log-details" open={inSession ? undefined : row.level === 'fatal'}>
            <summary>التفاصيل</summary>
            {hint && <Raw>{row.message}</Raw>}
            {steps.length > 0 && (
              <>
                <p className="log-sub">آخر خطوات قبلها</p>
                <ol className="log-steps" dir="ltr">
                  {steps.map((s, i) => (
                    <li key={i}>
                      <span className="num">{formatClock(s.at)}</span> <bdi>{s.what}</bdi>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {Object.keys(rest).length > 0 && <pre dir="ltr">{JSON.stringify(rest, null, 1)}</pre>}
            {stack && <pre dir="ltr">{stack}</pre>}
            <p className="log-meta">
              {row.device && <bdi dir="ltr">{row.device}</bdi>}
              {row.app_version && <bdi dir="ltr">v{row.app_version}</bdi>}
            </p>
            {problem && <CopyButton text={eventReport(row)} label="انسخ التفاصيل" />}
          </details>
        )}
      </div>
    </li>
  );
}
