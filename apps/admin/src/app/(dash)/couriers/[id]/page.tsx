import { freeUntil, cairoToday, formatEgp, isSilentCourier, minutesAgoAr, PAYMENT_METHOD_AR, ratingAr } from '@mashaweer/shared';
import { Ban, Check, FileWarning, Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { setCourierStatus } from '@/app/actions';
import { DayPassForm } from '@/app/forms';
import { ConfirmDelete } from '@/components/confirm-delete';
import { CashByShop } from '@/components/courier-cash';
import { EndShift } from '@/components/end-shift';
import { EraseForm } from '@/components/erase-form';
import { OrderItem } from '@/components/orders';
import { Badge, COURIER_STATUS, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { loadCourier } from '@/lib/data';
import { formatDate } from '@/lib/format';

export default async function CourierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { courier: c, docs, passes, orders, ratings, customerAverage, cash, customerRatings, campaign, error } = await loadCourier(id);
  if (!c && !error) notFound();
  if (!c) return <LoadError show />;
  const name = c.profiles?.full_name || 'من غير اسم';
  const st = COURIER_STATUS[c.status];
  const paidToday = passes.some((p) => p.pass_date === cairoToday());
  const free = c.status === 'approved' && !paidToday ? freeUntil(c.free_until, cairoToday(), campaign) : null;
  const delivered = orders.filter((o) => o.status === 'delivered').length;
  const missingDocs = !c.national_id_path || !c.license_path;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const seen = c.courier_locations?.updated_at;

  return (
    <>
      <p className="crumbs">
        <Link href="/couriers">الطيارين</Link> / {name}
      </p>
      <PageHeader title={name} meta={`طيار من ${formatDate(c.created_at.slice(0, 10))}`}>
        <form className="actions">
          {c.profiles?.phone && (
            <Link className="btn btn-quiet btn-sm" href={`/couriers/${c.id}/edit`}>
              <Pencil aria-hidden="true" size={16} />
              عدّل
            </Link>
          )}
          {c.status !== 'approved' && (
            <button className="btn btn-primary btn-sm" formAction={setCourierStatus.bind(null, c.id, 'approved')}>
              <Check aria-hidden="true" size={16} />
              وافق على الطيار
            </button>
          )}
          {c.status !== 'suspended' && (
            <button className="btn btn-danger btn-sm" formAction={setCourierStatus.bind(null, c.id, 'suspended')}>
              <Ban aria-hidden="true" size={16} />
              أوقف
            </button>
          )}
        </form>
      </PageHeader>
      <LoadError show={!!error} />

      <div className="detail-grid">
        <section className="panel" aria-labelledby="info-h">
          <h2 id="info-h">البيانات</h2>
          <dl className="facts">
            <div>
              <dt>الحالة</dt>
              <dd>
                <Badge tone={st.tone}>{st.label}</Badge>
                {c.status === 'approved' && <span className={c.is_available ? 'avail avail-on' : 'avail'}>{c.is_available ? 'متاح' : 'مش متاح'}</span>}
              </dd>
            </div>
            <div>
              <dt>الموبايل</dt>
              <dd>
                <Phone value={c.profiles?.phone} />
              </dd>
            </div>
            <div>
              <dt>اللوحة</dt>
              <dd>{c.plate_number ? <bdi className="plate">{c.plate_number}</bdi> : '—'}</dd>
            </div>
            <div>
              <dt>المنطقة</dt>
              <dd>
                <ZoneSign name={c.zones?.name} />
              </dd>
            </div>
            {c.status === 'approved' && (
              <div>
                <dt>آخر مكان</dt>
                <dd>
                  {seen ? minutesAgoAr(seen, now) : 'لسه مبعتش مكانه'}
                  {isSilentCourier(c, seen, now) && <Badge tone="bad">مكانه مش واصل</Badge>}
                  {seen && <Link href={`/map?courier=${c.id}`}>شوفه على الخريطة</Link>}
                </dd>
              </div>
            )}
            <div>
              <dt>رسوم النهارده</dt>
              <dd>
                {paidToday ? (
                  <Badge tone="ok">مدفوعة</Badge>
                ) : free ? (
                  <Badge tone="ok">من غير رسوم لحد {formatDate(free)}</Badge>
                ) : (
                  <Badge tone="warn">لسه</Badge>
                )}
              </dd>
            </div>
            <div>
              <dt>وصّل (آخر 30 أوردر)</dt>
              <dd className="num">
                <a href="#orders-h">{delivered}</a>
              </dd>
            </div>
            <div>
              <dt>تقييم العملاء</dt>
              <dd className="num">
                {customerRatings.length ? (
                  <a href="#customer-ratings-h">{ratingAr(customerAverage?.average ?? null, customerAverage?.ratings ?? 0)}</a>
                ) : (
                  ratingAr(customerAverage?.average ?? null, customerAverage?.ratings ?? 0)
                )}
              </dd>
            </div>
            <div>
              <dt>تقييم المحلات (آخر 20)</dt>
              <dd className="num">
                {ratings.length ? <a href="#ratings-h">{`${(ratings.reduce((n, r) => n + r.stars, 0) / ratings.length).toFixed(1)} من 5`}</a> : '—'}
              </dd>
            </div>
            {cash.length > 0 && (
              <div>
                <dt>فلوس لسه ما اتسلمتش</dt>
                <dd>
                  <CashByShop rows={cash} now={now} />
                </dd>
              </div>
            )}
          </dl>
          {c.status === 'approved' && c.is_available && <EndShift courierId={c.id} />}
          {c.status === 'approved' && !paidToday && !free && <DayPassForm courierId={c.id} courierName={name} />}
        </section>

        <section className="panel" aria-labelledby="docs-h">
          <h2 id="docs-h">الأوراق</h2>
          {missingDocs && (
            <p className="banner banner-warn">
              <FileWarning aria-hidden="true" size={18} />
              {c.national_id_path || c.license_path ? 'ناقص صورة.' : 'لسه مرفعش صور.'} الطيار بيرفعها من التطبيق وهو مستني الموافقة.
            </p>
          )}
          <div className="docs">
            <DocImage title="البطاقة" url={docs.national_id} />
            <DocImage title="رخصة الموتوسيكل" url={docs.license} />
          </div>
        </section>
      </div>

      <div className="detail-grid">
        <section className="panel" aria-labelledby="orders-h">
          <h2 id="orders-h">آخر الأوردرات</h2>
          {orders.length ? (
            <ul className="items">
              {orders.map((o) => (
                <OrderItem key={o.id} order={o} now={now} />
              ))}
            </ul>
          ) : (
            <p className="muted">لسه موصّلش أوردرات.</p>
          )}
        </section>
        <section className="panel" aria-labelledby="passes-h">
          <h2 id="passes-h">الرسوم اليومية</h2>
          {passes.length ? (
            <ul className="ledger">
              {passes.map((p) => (
                <li key={p.id}>
                  <span>{formatDate(p.pass_date)}</span>
                  <span className="muted">{PAYMENT_METHOD_AR[p.method] ?? p.method}</span>
                  <strong className="num">{formatEgp(p.amount_egp)}</strong>
                  <ConfirmDelete kind="day_pass" id={p.id} what={`رسوم ${formatDate(p.pass_date)}`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">مفيش رسوم متسجّلة.</p>
          )}
        </section>
      </div>

      {customerRatings.length > 0 && (
        <section className="panel" aria-labelledby="customer-ratings-h">
          <h2 id="customer-ratings-h">تقييمات العملاء</h2>
          <ul className="ledger">
            {customerRatings.map((r) => (
              <li key={r.order_id}>
                <span>أوردر من {r.orders?.shops?.name}</span>
                <span className="muted">{formatDate(r.created_at.slice(0, 10))}</span>
                <strong className="num">{r.stars} من 5</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ratings.length > 0 && (
        <section className="panel" aria-labelledby="ratings-h">
          <h2 id="ratings-h">تقييمات المحلات</h2>
          <ul className="ledger">
            {ratings.map((r) => (
              <li key={r.order_id}>
                <span>{r.shops?.name}</span>
                <span className="muted">{formatDate(r.created_at.slice(0, 10))}</span>
                <strong className="num">{r.stars} من 5</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {c.profiles?.phone && <EraseForm userId={c.id} name={name} />}
    </>
  );
}

function DocImage({ title, url }: { title: string; url: string | null }) {
  return (
    <figure className="doc">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived Supabase URL */}
          <img src={url} alt={title} />
        </a>
      ) : (
        <div className="doc-empty">مفيش صورة</div>
      )}
      <figcaption>{title}</figcaption>
    </figure>
  );
}
