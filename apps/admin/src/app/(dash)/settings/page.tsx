import Link from 'next/link';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Badge, LoadError, PageHeader } from '@/components/ui';
import { loadSettings } from '@/lib/data';
import { SettingsForm } from './forms';
import { ZoneEditor } from './zone-editor';

/** The numbers dispatch works with, the delivery code, and the zones. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ zone?: string }> }) {
  const { zone } = await searchParams;
  const { settings, zones, error } = await loadSettings();
  const editing = zone === 'new' ? null : zones.find((z) => z.id === zone);
  return (
    <>
      <PageHeader title="الإعدادات" meta="توزيع الأوردرات، كود التسليم، والمناطق" />
      <LoadError show={!!error} />

      {!error && (
        <section className="panel" aria-labelledby="dispatch-h">
          <h2 id="dispatch-h">توزيع الأوردرات</h2>
          <div className="security-body">
            <p className="muted">
              الأوردر بيروح الأول للطيارين القريبين من المحل. لو محدش قبله في المدة اللي هنا، بيوصل للأبعد. طيار من غير GPS شغال بيشوف كل أوردرات منطقته.
            </p>
            <SettingsForm settings={settings} />
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="zones-h">
        <h2 id="zones-h">المناطق</h2>
        <ul className="items">
          {zones.map((z) => (
            <li key={z.id} className="item">
              <div className="item-main">
                <strong>{z.name}</strong>
                <span className="muted">
                  {z.shops} محل · {z.couriers} طيار
                </span>
              </div>
              <div className="item-meta">
                <Badge tone={z.is_active ? 'ok' : 'none'}>{z.is_active ? 'مفتوحة للتسجيل' : 'مقفولة للتسجيل'}</Badge>
                {!z.boundary && <Badge tone="warn">من غير حدود</Badge>}
                {z.shops_outside > 0 && <Badge tone="warn">{z.shops_outside} محل برا الحدود</Badge>}
              </div>
              <div className="item-action">
                <Link className="btn btn-quiet btn-sm" href={`/settings?zone=${z.id}#zone-h`}>
                  عدّل
                </Link>
                {z.shops + z.couriers === 0 && <ConfirmDelete kind="zone" id={z.id} what={z.name} />}
              </div>
            </li>
          ))}
        </ul>
        {!zone && (
          <div className="security-body">
            <Link className="btn btn-primary" href="/settings?zone=new#zone-h">
              ضيف منطقة
            </Link>
          </div>
        )}
      </section>

      {editing !== undefined && (
        <section className="panel" aria-labelledby="zone-h">
          <h2 id="zone-h">{editing ? `تعديل ${editing.name}` : 'منطقة جديدة'}</h2>
          <ZoneEditor key={zone} zone={editing} />
        </section>
      )}
    </>
  );
}
