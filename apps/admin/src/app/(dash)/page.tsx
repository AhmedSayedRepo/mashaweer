import {
  Bike,
  Check,
  ChevronLeft,
  CircleCheckBig,
  MessageCircle,
  Package,
  Store,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cairoToday, formatEgp, isSilentCourier, isStaleOrder, loginCodeMessageAr, minutesAgoAr, whatsAppLink } from '@mashaweer/shared';
import { hasLostCourier, OrderItem, OrderStatus } from '@/components/orders';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { courierOptions } from '@/lib/couriers';
import { formatWeekday, subscriptionView } from '@/lib/format';
import { Badge, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { CourierCash } from '@/components/courier-cash';
import { ConfirmDelete } from '@/components/confirm-delete';
import { InlineDisclosure } from '@/components/disclosure';
import { setCourierStatus, setShopStatus, setUserRole } from '../actions';
import { DayPassForm, SubscriptionForm } from '../forms';

type Kpi = {
  href: string;
  label: string;
  value: number | string;
  sub: string;
  Icon: LucideIcon;
  alert?: boolean;
};

function KpiCard({ href, label, value, sub, Icon, alert }: Kpi) {
  return (
    <Link href={href} className="kpi">
      <span className="kpi-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={2} />
      </span>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className={alert ? 'kpi-sub kpi-sub-alert' : 'kpi-sub'}>{sub}</span>
    </Link>
  );
}

export default async function Dashboard() {
  const net = await getNetwork();
  const assign = courierOptions(net);
  const { shops, couriers, today, latestSub, paidToday, unregistered } = net;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const stale = net.orders.filter((o) => isStaleOrder(o.status, o.requested_at, now));
  const lost = net.orders.filter((o) => hasLostCourier(o, now));
  // Those with an order are already in `lost`.
  const silent = couriers.filter(
    (c) => isSilentCourier(c, c.courier_locations?.updated_at, now) && !lost.some((o) => o.courier_id === c.id),
  );
  const openOrders = net.orders.filter(
    (o) => o.status === 'requested' || o.status === 'accepted' || o.status === 'picked_up',
  ).length;

  const pendingShops = shops.filter((s) => s.status === 'pending');
  const pendingCouriers = couriers.filter((c) => c.status === 'pending');
  const subsDue = shops
    .filter((s) => s.status === 'active')
    .map((s) => ({ shop: s, sub: subscriptionView(latestSub.get(s.id), today) }))
    .filter(({ sub }) => sub.tone !== 'ok');
  const approved = couriers.filter((c) => c.status === 'approved');
  const unpaid = approved.filter((c) => !paidToday.has(c.id));

  const activeShops = shops.filter((s) => s.status === 'active').length;
  const availableList = approved.filter((c) => c.is_available);
  const available = availableList.length;
  const deliveredToday = net.orders.filter(
    (o) => o.status === 'delivered' && o.delivered_at && cairoToday(new Date(o.delivered_at)) === today,
  );
  const feesToday = deliveredToday.reduce((sum, o) => sum + Number(o.delivery_fee_egp), 0);
  const latest = net.orders.slice(0, 6);
  const joinCount = pendingShops.length + pendingCouriers.length;
  const todo = joinCount + subsDue.length + unpaid.length + stale.length + lost.length + silent.length + unregistered.length + net.signups.length + net.logins.length;
  const nothingToDo = todo === 0;

  return (
    <>
      <PageHeader title="الرئيسية" meta={`${formatWeekday(today)} · بتتحدّث لوحدها كل 10 ثواني`} />
      <LoadError show={!!net.error} />

      <div className="kpis">
        <KpiCard
          href="/orders"
          label="أوردرات شغالة"
          value={openOrders}
          sub={
            stale.length
              ? `${stale.length} محدش قبلها`
              : `${deliveredToday.length} اتسلّمت النهارده · ${formatEgp(feesToday)}`
          }
          alert={stale.length > 0}
          Icon={Package}
        />
        <KpiCard
          href="/map"
          label="طيارين متاحين"
          value={available}
          sub={`من ${approved.length} طيار مفعّل`}
          Icon={Bike}
        />
        <KpiCard
          href="/shops"
          label="محلات مفعّلة"
          value={activeShops}
          sub={
            pendingShops.length
              ? `${pendingShops.length} مستني موافقة`
              : `${subsDue.length} اشتراك محتاج تجديد`
          }
          alert={pendingShops.length + subsDue.length > 0}
          Icon={Store}
        />
        <KpiCard
          href="/payments"
          label="دفعوا رسوم اليوم"
          value={`${approved.length - unpaid.length} من ${approved.length}`}
          sub={unpaid.length ? `${unpaid.length} طيار لسه ما دفعش` : 'كل الطيارين دفعوا'}
          alert={unpaid.length > 0}
          Icon={Wallet}
        />
      </div>

      <div className="dash">
        <div className="dash-main">
          <CourierCash rows={net.cash} now={now} onShift={new Set(availableList.map((c) => c.id))} />
          <h2 className="section-title">
            محتاج تتصرف {!nothingToDo && <span className="count">{todo}</span>}
          </h2>
          {nothingToDo ? (
            <section className="panel empty">
              <CircleCheckBig aria-hidden="true" size={28} />
              <h2>مفيش حاجة مستنياك دلوقتي</h2>
              <p className="muted">
                أي محل أو طيار يسجّل هيظهر هنا عشان توافق عليه، وكمان الاشتراكات اللي قربت تخلص والطيارين اللي
                لسه ما دفعوش رسوم النهارده.
              </p>
            </section>
          ) : (
            <div className="attention">
              {lost.length > 0 && (
                <section className="panel" aria-labelledby="lost-h">
                  <h2 id="lost-h">
                    أوردرات طيارها مختفي من 5 دقايق <span className="count">{lost.length}</span>
                  </h2>
                  <p className="muted">موبايله مش بيبعت مكانه: ممكن يكون فصل، أو من غير نت. كلّمه الأول.</p>
                  <ul className="items">
                    {lost.map((o) => (
                      <OrderItem key={o.id} order={o} now={now} assign={assign} />
                    ))}
                  </ul>
                </section>
              )}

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

              {silent.length > 0 && (
                <section className="panel" aria-labelledby="silent-h">
                  <h2 id="silent-h">
                    طيارين في الوردية ومكانهم مش واصل <span className="count">{silent.length}</span>
                  </h2>
                  <p className="muted">ممكن النت أو الموبايل فاصل، أو إذن الموقع مقفول. كلّمه يفتح التطبيق.</p>
                  <ul className="items">
                    {silent.map((c) => (
                      <li key={c.id} className="item">
                        <div className="item-main">
                          <Link href={`/couriers/${c.id}`}>
                            <strong>{c.profiles?.full_name || 'من غير اسم'}</strong>
                          </Link>
                          <Badge tone="bad">مكانه مش واصل</Badge>
                        </div>
                        <div className="item-meta">
                          <Phone value={c.profiles?.phone} />
                          <span>{c.courier_locations ? `آخر مكان وصل ${minutesAgoAr(c.courier_locations.updated_at, now)}` : 'مكانه ما وصلش خالص'}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {net.logins.length > 0 && (
                <section className="panel" id="logins" aria-labelledby="logins-h">
                  <h2 id="logins-h">
                    مستنيين كود الدخول <span className="count">{net.logins.length}</span>
                  </h2>
                  <p className="muted">ابعت الكود للرقم نفسه بس. لو حد كلّمك من رقم تاني وطلب الكود، متديهوش له.</p>
                  <ul className="items">
                    {net.logins.map((l) => (
                      <li key={l.phone} className="item">
                        <div className="item-main">
                          <span className="item-kind">{l.role === 'shop' ? 'محل' : l.role === 'courier' ? 'طيار' : 'جديد'}</span>
                          <strong>{l.name || 'رقم جديد'}</strong>
                          <span className="muted">{minutesAgoAr(l.created_at, now)}</span>
                        </div>
                        <div className="item-meta">
                          <Phone value={l.phone} />
                          <span>
                            الكود <bdi dir="ltr" className="num">{l.code}</bdi>
                          </span>
                        </div>
                        <div className="item-action">
                          <a className="btn btn-primary btn-sm" href={whatsAppLink(l.phone, loginCodeMessageAr(l.code))} target="_blank" rel="noreferrer">
                            <MessageCircle aria-hidden="true" size={16} />
                            ابعته واتساب
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {net.signups.length > 0 && (
                <section className="panel" id="signups" aria-labelledby="signups-h">
                  <h2 id="signups-h">
                    طلبات من صفحة الموقع <span className="count">{net.signups.length}</span>
                  </h2>
                  <p className="muted">كلّمهم الأول. لما تقبل، بتضيف حسابهم وهم بينزّلوا التطبيق ويدخلوا بنفس الرقم.</p>
                  <ul className="items">
                    {net.signups.map((r) => (
                      <li key={r.id} className="item">
                        <div className="item-main">
                          <span className="item-kind">{r.role === 'shop' ? 'محل' : 'طيار'}</span>
                          <strong>{r.name}</strong>
                          {r.area && <span className="muted">{r.area}</span>}
                        </div>
                        <div className="item-meta">
                          <Phone value={r.phone} />
                          <a className="muted" href={`https://wa.me/${r.phone}`} target="_blank" rel="noreferrer">
                            واتساب
                          </a>
                        </div>
                        <div className="item-action">
                          <Link className="btn btn-primary btn-sm" href={`/${r.role}s/new?request=${r.id}`}>
                            <Check aria-hidden="true" size={16} />
                            اقبل
                          </Link>
                          <ConfirmDelete kind="signup" id={r.id} what={`طلب ${r.name}`} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {joinCount > 0 && (
                <section className="panel" aria-labelledby="join-h">
                  <h2 id="join-h">
                    مستنيين موافقتك <span className="count">{joinCount}</span>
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
                          <button
                            className="btn btn-primary btn-sm"
                            formAction={setShopStatus.bind(null, s.id, 'active')}
                          >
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
                          <button
                            className="btn btn-primary btn-sm"
                            formAction={setCourierStatus.bind(null, c.id, 'approved')}
                          >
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
                  <p className="muted">
                    غالبا حد فتح التطبيق الغلط أول مرة. لو الرقم ده لطيار وداخل كمحل (أو العكس)، غيّر نوع
                    الحساب وهو يسجّل من التطبيق الصح.
                  </p>
                  <ul className="items">
                    {unregistered.map((p) => (
                      <li key={p.id} className="item">
                        <div className="item-main">
                          <span className="item-kind">{p.role === 'shop' ? 'محل' : 'طيار'}</span>
                          <Phone value={p.phone} />
                        </div>
                        <form className="item-action">
                          {p.role === 'shop' ? (
                            <button
                              className="btn btn-quiet btn-sm"
                              formAction={setUserRole.bind(null, p.id, 'courier')}
                            >
                              <Bike aria-hidden="true" size={16} />
                              خليه طيار
                            </button>
                          ) : (
                            <button
                              className="btn btn-quiet btn-sm"
                              formAction={setUserRole.bind(null, p.id, 'shop')}
                            >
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
                          <SubscriptionForm shopId={s.id} shopName={s.name} endsOn={net.latestSub.get(s.id)} withRelay={net.relayPlan.has(s.id)} />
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
        </div>

        <aside className="dash-side">
          <section className="panel" aria-labelledby="latest-h">
            <div className="panel-head">
              <h2 id="latest-h">آخر الأوردرات</h2>
              <Link href="/orders?status=everything" className="panel-link">
                الكل
                <ChevronLeft aria-hidden="true" size={16} />
              </Link>
            </div>
            {latest.length ? (
              <ul className="mini-list">
                {latest.map((o) => (
                  <li key={o.id}>
                    <div className="mini-main">
                      <strong>{o.shops?.name ?? 'محل'}</strong>
                      <span className="muted">{o.dropoff_address}</span>
                    </div>
                    <div className="mini-end">
                      <OrderStatus order={o} now={now} />
                      <span className="muted">{minutesAgoAr(o.requested_at, now)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="table-empty">لسه مفيش أوردرات.</p>
            )}
          </section>

          <section className="panel" aria-labelledby="avail-h">
            <div className="panel-head">
              <h2 id="avail-h">متاحين دلوقتي</h2>
              <Link href="/map" className="panel-link">
                الخريطة
                <ChevronLeft aria-hidden="true" size={16} />
              </Link>
            </div>
            {availableList.length ? (
              <ul className="mini-list">
                {availableList.map((c) => (
                  <li key={c.id}>
                    <div className="mini-main">
                      <Link href={`/couriers/${c.id}`}>
                        <strong>{c.profiles?.full_name || 'من غير اسم'}</strong>
                      </Link>
                      {c.plate_number && <span className="muted">لوحة {c.plate_number}</span>}
                    </div>
                    <div className="mini-end">
                      <Phone value={c.profiles?.phone} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="table-empty">مفيش طيار فاتح دلوقتي.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
