import { formatEgp, PAYMENT_METHOD_AR, subscriptionPlanAr } from '@mashaweer/shared';
import { Ban, Check, Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { setRestaurant, setShopStatus } from '@/app/actions';
import { SubscriptionForm } from '@/app/forms';
import { InlineDisclosure } from '@/components/disclosure';
import { ConfirmDelete } from '@/components/confirm-delete';
import { EraseForm } from '@/components/erase-form';
import { OrderItem } from '@/components/orders';
import { OwnShopForm } from './own-shop-form';
import { ShopSlaForm } from './sla-form';
import { Badge, LoadError, PageHeader, Phone, SHOP_STATUS, ZoneSign } from '@/components/ui';
import { loadShop } from '@/lib/data';
import { formatDate, subscriptionView } from '@/lib/format';
import { cairoToday } from '@mashaweer/shared';

export default async function ShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { shop: s, subs, orders, customers, staff, slaStandard, own, error } = await loadShop(id);
  if (!s && !error) notFound();
  if (!s) return <LoadError show />;
  const st = SHOP_STATUS[s.status];
  const sub = subscriptionView(subs[0]?.ends_on, cairoToday());
  const delivered = orders.filter((o) => o.status === 'delivered').length;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();

  return (
    <>
      <p className="crumbs">
        <Link href="/shops">المحلات</Link> / {s.name}
      </p>
      <PageHeader title={s.name} meta={`محل من ${formatDate(s.created_at.slice(0, 10))}`}>
        <form className="actions">
          {s.profiles?.phone && (
            <Link className="btn btn-quiet btn-sm" href={`/shops/${s.id}/edit`}>
              <Pencil aria-hidden="true" size={16} />
              عدّل
            </Link>
          )}
          {s.status !== 'active' && (
            <button className="btn btn-primary btn-sm" formAction={setShopStatus.bind(null, s.id, 'active')}>
              <Check aria-hidden="true" size={16} />
              فعّل المحل
            </button>
          )}
          {s.status !== 'suspended' && (
            <button className="btn btn-danger btn-sm" formAction={setShopStatus.bind(null, s.id, 'suspended')}>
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
              </dd>
            </div>
            <div>
              <dt>الموبايل</dt>
              <dd>
                <Phone value={s.profiles?.phone ?? s.phone} />
              </dd>
            </div>
            <div>
              <dt>النوع</dt>
              <dd>{s.category}</dd>
            </div>
            <div>
              <dt>المنطقة</dt>
              <dd>
                <ZoneSign name={s.zones?.name} />
              </dd>
            </div>
            <div>
              <dt>العنوان</dt>
              <dd>{s.address_text || '—'}</dd>
            </div>
            <div>
              <dt>عملاء في الدفتر</dt>
              <dd className="num">{customers}</dd>
            </div>
            <div>
              <dt>اتسلّم (آخر 30 أوردر)</dt>
              <dd className="num">
                <a href="#orders-h">{delivered}</a>
              </dd>
            </div>
          </dl>
        </section>

        <section className="panel" aria-labelledby="subs-h">
          <h2 id="subs-h">
            الاشتراك <Badge tone={sub.tone}>{sub.label}</Badge>
          </h2>
          <InlineDisclosure label="سجّل اشتراك">
            <SubscriptionForm shopId={s.id} shopName={s.name} endsOn={subs[0]?.ends_on} withRelay={subs[0]?.with_relay} />
          </InlineDisclosure>
          {subs.length ? (
            <ul className="ledger">
              {subs.map((x) => (
                <li key={x.id}>
                  <span>
                    {formatDate(x.starts_on)} لحد {formatDate(x.ends_on)}
                  </span>
                  <span className="muted">
                    {subscriptionPlanAr(x.with_relay)} · {PAYMENT_METHOD_AR[x.method] ?? x.method}
                  </span>
                  <strong className="num">{formatEgp(x.amount_egp)}</strong>
                  <ConfirmDelete kind="subscription" id={x.id} what={`اشتراك ${formatDate(x.starts_on)}`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">مفيش اشتراكات متسجّلة.</p>
          )}
        </section>
      </div>

      <section className="panel" aria-labelledby="restaurant-h">
        <h2 id="restaurant-h">
          مطعم <Badge tone={s.is_restaurant ? 'ok' : 'none'}>{s.is_restaurant ? 'أيوه' : 'لأ'}</Badge>
        </h2>
        <div className="security-body">
          <p className="muted">أوردر المطعم بيتوصّل لوحده: الطيار ما ياخدش معاه أوردر تاني. سعره من الإعدادات.</p>
          <form>
            <button className="btn btn-quiet btn-sm" formAction={setRestaurant.bind(null, s.id, !s.is_restaurant)}>
              {s.is_restaurant ? 'مش مطعم' : 'ده مطعم'}
            </button>
          </form>
        </div>
      </section>

      <section className="panel" aria-labelledby="sla-h">
        <h2 id="sla-h">مهلة التوصيل</h2>
        <div className="security-body">
          <p className="muted">الأوردر يبقى متأخر لو ما اتسلّمش في المهلة دي، من وقت ما المحل طلب طيار. سيبها فاضية عشان يمشي على العادية ({slaStandard} دقيقة).</p>
          <ShopSlaForm shop={s.id} own={s.sla_minutes} standard={slaStandard} />
        </div>
      </section>

      {own && (
        <section className="panel" aria-labelledby="own-h">
          <h2 id="own-h">دخولك على المحل</h2>
          <div className="security-body">
            <p className="muted">تطلب طيارين وتشوف الأوردرات والعملاء من تطبيق المحل، زي أي موظف. الفلوس والموظفين لصاحب المحل بس.</p>
            <OwnShopForm shop={s.id} row={own.row} />
          </div>
        </section>
      )}

      {staff.length > 0 && (
        <section className="panel" aria-labelledby="staff-h">
          <h2 id="staff-h">الموظفين</h2>
          <ul className="ledger">
            {staff.map((e) => (
              <li key={e.id}>
                <span>{e.name}</span>
                <Phone value={e.phone} />
                <span className="muted">{e.user_id ? 'بيستخدم التطبيق' : 'لسه مدخلش'}</span>
                <ConfirmDelete kind="staff" id={e.id} what={e.name} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-labelledby="orders-h">
        <h2 id="orders-h">آخر الأوردرات</h2>
        {orders.length ? (
          <ul className="items">
            {orders.map((o) => (
              <OrderItem key={o.id} order={o} now={now} />
            ))}
          </ul>
        ) : (
          <p className="muted">لسه مطلبش أوردرات.</p>
        )}
      </section>
      {s.profiles?.phone && <EraseForm userId={s.owner_id} name={s.name} />}
    </>
  );
}
