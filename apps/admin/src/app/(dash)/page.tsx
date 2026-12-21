import { Bike, Check, CircleCheckBig, Store } from 'lucide-react';
import { isStaleOrder } from '@mashaweer/shared';
import { AutoRefresh } from '@/components/auto-refresh';
import { OrderItem } from '@/components/orders';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { courierOptions } from '@/lib/couriers';
import { formatWeekday, subscriptionView } from '@/lib/format';
import { Badge, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { InlineDisclosure } from '@/components/disclosure';
import { setCourierStatus, setShopStatus, setUserRole } from '../actions';
import { DayPassForm, SubscriptionForm } from '../forms';

export default async function Today() {
  const net = await getNetwork();
  const assign = courierOptions(net);
  const { shops, couriers, today, latestSub, paidToday, unregistered } = net;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const stale = net.orders.filter((o) => isStaleOrder(o.status, o.requested_at, now));
  const openOrders = net.orders.filter((o) => o.status === 'requested' || o.status === 'accepted' || o.status === 'picked_up').length;

  const pendingShops = shops.filter((s) => s.status === 'pending');
  const pendingCouriers = couriers.filter((c) => c.status === 'pending');
  const subsDue = shops
    .filter((s) => s.status === 'active')
    .map((s) => ({ shop: s, sub: subscriptionView(latestSub.get(s.id), today) }))
    .filter(({ sub }) => sub.tone !== 'ok');
  const approved = couriers.filter((c) => c.status === 'approved');
  const unpaid = approved.filter((c) => !paidToday.has(c.id));

  const activeShops = shops.filter((s) => s.status === 'active').length;
  const available = approved.filter((c) => c.is_available).length;
  const joinCount = pendingShops.length + pendingCouriers.length;
  const nothingToDo = joinCount + subsDue.length + unpaid.length + stale.length + unregistered.length === 0;

  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader title="النهارده" meta={formatWeekday(today)} />
      <LoadError show={!!net.error} />

      <dl className="summary">
        <div>
          <dd>
            <span className="num-plate">{activeShops}</span>
          </dd>
          <dt>محلات مفعّلة</dt>
        </div>
        <div>
          <dd>
            <span className="num-plate">{approved.length}</span>
          </dd>
          <dt>طيارين مفعّلين</dt>
        </div>
        <div>
          <dd>
            <span className="num-plate">{available}</span>
          </dd>
          <dt>متاحين دلوقتي</dt>
        </div>
        <div>
          <dd>
            <span className="num-plate">{openOrders}</span>
          </dd>
          <dt>أوردرات شغالة</dt>
        </div>
        <div>
          <dd>
            <span className="num-plate">{approved.length - unpaid.length}</span>
            <span className="summary-of">من {approved.length}</span>
          </dd>
          <dt>دفعوا رسوم النهارده</dt>
        </div>
      </dl>

      {nothingToDo ? (
        <section className="panel empty">
          <CircleCheckBig aria-hidden="true" size={28} />
          <h2>مفيش حاجة مستنياك دلوقتي</h2>
          <p className="muted">
            أي محل أو طيار يسجّل هيظهر هنا عشان توافق عليه، وكمان الاشتراكات اللي قربت تخلص والطيارين اللي لسه ما دفعوش رسوم النهارده.
          </p>
        </section>
      ) : (
        <div className="attention">
          {stale.length > 0 && (
            <section className="panel" aria-labelledby="stale-h">
              <h2 id="stale-h">
                أوردرات محدش قبلها من 3 دقايق <span className="count">{stale.length}</span>
              </h2>
              <p className="muted">كلّم طيار قريب واديله الأوردر من هنا، أو كلّم المحل.</p>
              <ul className="items">
                {stale.map((o) => (
                  <OrderItem key={o.id} order={o} now={now} assign={assign} />
                ))}
              </ul>
            </section>
          )}

          {joinCount > 0 && (
            <section className="panel" aria-labelledby="join-h">
              <h2 id="join-h">
                طلبات انضمام <span className="count">{joinCount}</span>
              </h2>
              <ul className="items">
                {pendingShops.map((s) => (
                  <li key={s.id} className="item">
                    <div className="item-main">
                      <span className="item-kind">محل</span>
                      <strong>{s.name}</strong>
                      <span className="muted">{s.category}</span>
                    </div>
                    <div className="item-meta">
                      <ZoneSign name={s.zones?.name} />
                      <Phone value={s.profiles?.phone} />
                    </div>
                    <form className="item-action">
                      <button className="btn btn-primary btn-sm" formAction={setShopStatus.bind(null, s.id, 'active')}>
                        <Check aria-hidden="true" size={16} />
                        فعّل المحل
                      </button>
                    </form>
                  </li>
                ))}
                {pendingCouriers.map((c) => (
                  <li key={c.id} className="item">
                    <div className="item-main">
                      <span className="item-kind">طيار</span>
                      <Link href={`/couriers/${c.id}`}>
                        <strong>{c.profiles?.full_name || 'من غير اسم'}</strong>
                      </Link>
                      {c.plate_number && <span className="muted">لوحة {c.plate_number}</span>}
                      {c.national_id_path && c.license_path ? (
                        <Badge tone="ok">الأوراق كاملة</Badge>
                      ) : (
                        <Badge tone="warn">الأوراق ناقصة</Badge>
                      )}
                    </div>
                    <div className="item-meta">
                      <ZoneSign name={c.zones?.name} />
                      <Phone value={c.profiles?.phone} />
                    </div>
                    <form className="item-action">
                      <button className="btn btn-primary btn-sm" formAction={setCourierStatus.bind(null, c.id, 'approved')}>
                        <Check aria-hidden="true" size={16} />
                        وافق على الطيار
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {unregistered.length > 0 && (
            <section className="panel" aria-labelledby="unreg-h">
              <h2 id="unreg-h">
                حسابات دخلت ومسجّلتش <span className="count">{unregistered.length}</span>
              </h2>
              <p className="muted">غالبا حد فتح التطبيق الغلط أول مرة. لو الرقم ده لطيار وداخل كمحل (أو العكس)، غيّر نوع الحساب وهو يسجّل من التطبيق الصح.</p>
              <ul className="items">
                {unregistered.map((p) => (
                  <li key={p.id} className="item">
                    <div className="item-main">
                      <span className="item-kind">{p.role === 'shop' ? 'محل' : 'طيار'}</span>
                      <Phone value={p.phone} />
                    </div>
                    <form className="item-action">
                      {p.role === 'shop' ? (
                        <button className="btn btn-quiet btn-sm" formAction={setUserRole.bind(null, p.id, 'courier')}>
                          <Bike aria-hidden="true" size={16} />
                          خليه طيار
                        </button>
                      ) : (
                        <button className="btn btn-quiet btn-sm" formAction={setUserRole.bind(null, p.id, 'shop')}>
                          <Store aria-hidden="true" size={16} />
                          خليه محل
                        </button>
                      )}
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {subsDue.length > 0 && (
            <section className="panel" aria-labelledby="subs-h">
              <h2 id="subs-h">
                اشتراكات محتاجة تجديد <span className="count">{subsDue.length}</span>
              </h2>
              <ul className="items">
                {subsDue.map(({ shop: s, sub }) => (
                  <li key={s.id} className="item">
                    <div className="item-main">
                      <strong>{s.name}</strong>
                      <Badge tone={sub.tone}>{sub.label}</Badge>
                    </div>
                    <div className="item-meta">
                      <ZoneSign name={s.zones?.name} />
                      <Phone value={s.profiles?.phone} />
                    </div>
                    <InlineDisclosure label="سجّل اشتراك">
                      <SubscriptionForm shopId={s.id} shopName={s.name} />
                    </InlineDisclosure>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {unpaid.length > 0 && (
            <section className="panel" aria-labelledby="pass-h">
              <h2 id="pass-h">
                لسه ما دفعوش رسوم النهارده <span className="count">{unpaid.length}</span>
              </h2>
              <ul className="items">
                {unpaid.map((c) => {
                  const name = c.profiles?.full_name || 'من غير اسم';
                  return (
                    <li key={c.id} className="item">
                      <div className="item-main">
                        <strong>{name}</strong>
                        {c.plate_number && <span className="muted">لوحة {c.plate_number}</span>}
                      </div>
                      <div className="item-meta">
                        <ZoneSign name={c.zones?.name} />
                        <Phone value={c.profiles?.phone} />
                      </div>
                      <InlineDisclosure label="سجّل الرسوم">
                        <DayPassForm courierId={c.id} courierName={name} />
                      </InlineDisclosure>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      <p className="page-foot muted">
        القوايم كاملة في <Link href="/shops">المحلات</Link> و<Link href="/couriers">الطيارين</Link>.
      </p>
    </>
  );
}
