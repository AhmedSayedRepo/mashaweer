import { LOG_APP_AR, supportCode } from '@mashaweer/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LogItem } from '@/components/logs';
import { LoadError, PageHeader, Phone } from '@/components/ui';
import { asApp, loadSession, whoIs } from '@/lib/logs';

/** One run of an app from start to end: what the person did, step by step. */
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const { events, error } = await loadSession(id);
  if (!events.length && !error) notFound();
  // Sign-in can happen partway through, so take the first event that has a person.
  const known = events.find((e) => e.profiles) ?? events[0];
  const device = events.find((e) => e.device);
  return (
    <>
      <p className="crumbs">
        <Link href="/logs">السجل</Link> / خطوات الجلسة
      </p>
      <PageHeader title={known ? whoIs(known) : 'جلسة'} meta={known && LOG_APP_AR[asApp(known.app)]} />
      <LoadError show={!!error} />
      <section className="panel">
        <dl className="facts">
          {known?.profiles?.phone && (
            <div>
              <dt>الموبايل</dt>
              <dd>
                <Phone value={known.profiles.phone} />
              </dd>
            </div>
          )}
          <div>
            <dt>الجهاز والنسخة</dt>
            <dd>
              <bdi dir="ltr">{device?.device ?? '—'}</bdi>
              {device?.app_version && <bdi dir="ltr">v{device.app_version}</bdi>}
            </dd>
          </div>
          <div>
            <dt>كود المشكلة</dt>
            <dd>
              <bdi dir="ltr">{supportCode(id)}</bdi>
            </dd>
          </div>
        </dl>
      </section>
      <section className="panel" aria-labelledby="steps-h">
        <h2 id="steps-h">الخطوات بالترتيب</h2>
        <ol className="log-list">
          {events.map((e) => (
            <LogItem key={e.id} row={e} inSession />
          ))}
        </ol>
      </section>
    </>
  );
}
