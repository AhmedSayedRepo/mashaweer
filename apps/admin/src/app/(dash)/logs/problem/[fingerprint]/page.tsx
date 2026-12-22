import { LOG_APP_AR, logEventAr } from '@mashaweer/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LogItem } from '@/components/logs';
import { LoadError, PageHeader } from '@/components/ui';
import { asApp, loadEvents, LOG_RANGES, type LogRange } from '@/lib/logs';

type Props = { params: Promise<{ fingerprint: string }>; searchParams: Promise<{ range?: string }> };

/** Every time one problem happened. */
export default async function ProblemPage({ params, searchParams }: Props) {
  const { fingerprint } = await params;
  const wanted = (await searchParams).range;
  const range: LogRange = wanted && wanted in LOG_RANGES ? (wanted as LogRange) : 'month';
  const { events, error } = await loadEvents({ range, fingerprint, limit: 50 });
  const last = events[0];
  if (!last && !error) notFound();
  const title = last ? logEventAr(last.event) : 'مشكلة';
  return (
    <>
      <p className="crumbs">
        <Link href={`/logs?range=${range}`}>السجل</Link> / {title}
      </p>
      <PageHeader title={title} meta={last && `${LOG_APP_AR[asApp(last.app)]} · ${LOG_RANGES[range].label}`} />
      <LoadError show={!!error} />
      <section className="panel">
        <ol className="log-list">
          {events.map((e) => (
            <LogItem key={e.id} row={e} />
          ))}
        </ol>
      </section>
    </>
  );
}
