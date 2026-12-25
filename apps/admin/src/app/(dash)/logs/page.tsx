import { LOG_APP_AR, logEventAr, logMessageAr, minutesAgoAr, type LogApp } from '@mashaweer/shared';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { LevelBadge, LogItem, Raw } from '@/components/logs';
import { LoadError, PageHeader } from '@/components/ui';
import { asApp, loadEvents, loadProblems, LOG_RANGES, type LogRange, type Problem } from '@/lib/logs';

type Params = Promise<{ view?: string; app?: string; range?: string; q?: string }>;
const APPS = Object.keys(LOG_APP_AR) as LogApp[];

export default async function LogsPage({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const range: LogRange = params.range && params.range in LOG_RANGES ? (params.range as LogRange) : 'week';
  const app = APPS.find((a) => a === params.app);
  const q = params.q?.trim() ?? '';
  // Searching for a person or a code is about what happened to them, so it opens the events.
  const view = q || params.view === 'events' ? 'events' : 'problems';

  const href = (patch: Record<string, string | undefined>) => {
    const next = { view, app, range, q, ...patch };
    const qs = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1]));
    return `/logs?${qs}`;
  };

  return (
    <>
      <PageHeader title="السجل" meta="كل اللي بيحصل في التطبيقات، وأسباب أي مشكلة">
        <Link href="/security" className="panel-link">
          الأمان وسجل الإدارة
        </Link>
      </PageHeader>
      <div className="filters">
        <nav className="tabs" aria-label="العرض">
          <Link href={href({ view: 'problems', q: undefined })} aria-current={view === 'problems' ? 'page' : undefined}>
            المشاكل
          </Link>
          <Link href={href({ view: 'events' })} aria-current={view === 'events' ? 'page' : undefined}>
            كل الأحداث
          </Link>
        </nav>
        <nav className="tabs" aria-label="الفترة">
          {(Object.keys(LOG_RANGES) as LogRange[]).map((r) => (
            <Link key={r} href={href({ range: r })} aria-current={range === r ? 'page' : undefined}>
              {LOG_RANGES[r].label}
            </Link>
          ))}
        </nav>
        <form role="search" className="search" action="/logs">
          <input type="hidden" name="range" value={range} />
          {app && <input type="hidden" name="app" value={app} />}
          <Search aria-hidden="true" size={16} />
          <input type="search" name="q" defaultValue={q} placeholder="رقم موبايل، اسم، أو كود المشكلة" aria-label="دوّر برقم موبايل أو اسم أو كود المشكلة" />
        </form>
      </div>
      <nav className="tabs" aria-label="التطبيق">
        <Link href={href({ app: undefined })} aria-current={app ? undefined : 'page'}>
          كل التطبيقات
        </Link>
        {APPS.map((a) => (
          <Link key={a} href={href({ app: a })} aria-current={app === a ? 'page' : undefined}>
            {LOG_APP_AR[a]}
          </Link>
        ))}
      </nav>
      {view === 'problems' ? <Problems range={range} app={app} /> : <Events range={range} app={app} q={q} />}
    </>
  );
}

async function Problems({ range, app }: { range: LogRange; app?: LogApp }) {
  const { problems, error } = await loadProblems(range);
  const rows = app ? problems.filter((p) => p.app === app) : problems;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return (
    <>
      <LoadError show={!!error} />
      <section className="panel">
        {rows.length ? (
          <ul className="items">
            {rows.map((p) => (
              <ProblemItem key={p.fingerprint} p={p} range={range} now={now} />
            ))}
          </ul>
        ) : (
          !error && <p className="table-empty">مفيش مشاكل متسجّلة في الفترة دي.</p>
        )}
      </section>
    </>
  );
}

function ProblemItem({ p, range, now }: { p: Problem; range: LogRange; now: number }) {
  const hint = logMessageAr(p.event, p.message);
  return (
    <li className="log-group">
      <Link href={`/logs/problem/${p.fingerprint}?range=${range}`} className="log-group-link">
        <span className="log-title">
          <LevelBadge level={p.level} />
          <strong>{logEventAr(p.event)}</strong>
          <span className="item-kind">{LOG_APP_AR[asApp(p.app)]}</span>
        </span>
        {hint && <span>{hint}</span>}
        <Raw>{p.message}</Raw>
      </Link>
      <Link href={`/logs/problem/${p.fingerprint}?range=${range}`} className="log-counts">
        <span>
          حصلت <b className="num">{p.times}</b> مرة عند <b className="num">{p.people}</b> شخص
        </span>
        <span className="muted">آخرها {minutesAgoAr(p.last_at, now)}</span>
      </Link>
    </li>
  );
}

async function Events({ range, app, q }: { range: LogRange; app?: LogApp; q: string }) {
  const { events, error } = await loadEvents({ range, app, q });
  return (
    <>
      <LoadError show={!!error} />
      <section className="panel">
        {events.length ? (
          <ol className="log-list">
            {events.map((e) => (
              <LogItem key={e.id} row={e} />
            ))}
          </ol>
        ) : (
          !error && <p className="table-empty">{q ? 'مفيش حاجة متسجّلة بالبحث ده في الفترة دي.' : 'لسه مفيش أحداث متسجّلة.'}</p>
        )}
        {events.length === 200 && <p className="table-note muted">دي أحدث 200 حاجة. دوّر أو قلّل الفترة عشان توصل للأقدم.</p>}
      </section>
    </>
  );
}
