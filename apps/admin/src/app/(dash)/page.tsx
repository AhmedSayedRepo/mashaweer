import {
  Bike,
  Check,
  ChevronLeft,
  CircleCheckBig,
  MessageCircle,
  Store,
} from 'lucide-react';
import { freeUntil, cairoToday, formatEgp, isSilentCourier, isStaleOrder, loginCodeMessageAr, minutesAgoAr, whatsAppLink } from '@mashaweer/shared';
import { CopyButton } from '@/components/copy-button';
import { hasLostCourier, OrderItem, OrderStatus } from '@/components/orders';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { courierOptions } from '@/lib/couriers';
import { formatWeekday, subscriptionView } from '@/lib/format';
import { Badge, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { CourierCash } from '@/components/courier-cash';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Bump, MotionList } from '@/components/motion';
import { InlineDisclosure } from '@/components/disclosure';
import { setCourierStatus, setShopStatus, setUserRole } from '../actions';
import { DayPassForm, SubscriptionForm } from '../forms';

type Kpi = {
  href: string;
  label: string;
  value: number | string;
  sub: string;
  alert?: boolean;
};

function KpiCard({ href, label, value, sub, alert }: Kpi) {
  return (
    <Link href={href} className="kpi">
      <span className="kpi-label">{label}</span>
      <ChevronLeft className="kpi-open" aria-hidden="true" size={16} />
      <span className="kpi-line">
        <span className="kpi-value">
          <Bump value={value} />
        </span>
        <span className={alert ? 'kpi-sub kpi-sub-alert' : 'kpi-sub'}>{sub}</span>
      </span>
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
  // In their first two weeks: nothing to pay, so neither paid nor owing.
  const free = approved.filter((c) => !paidToday.has(c.id) && freeUntil(c.free_until, today, net.campaign)).length;
  const unpaid = approved.filter((c) => !paidToday.has(c.id) && !freeUntil(c.free_until, today, net.campaign));

  const activeShops = shops.filter((s) => s.status === 'active').length;
  const availableList = approved.filter((c) => c.is_available);
  const available = availableList.length;
  const deliveredToday = net.orders.filter(
    (o) => o.status === 'delivered' && o.delivered_at && cairoToday(new Date(o.delivered_at)) === today,
  );
  const feesToday = deliveredToday.reduce((sum, o) => sum + Number(o.delivery_fee_egp), 0);
  const latest = net.orders.slice(0, 6);
  const joinCount = pendingShops.length + pendingCouriers.length;
  // Someone is waiting on these this minute; the rest can be done any time today.
  const urgent = lost.length + stale.length + silent.length + net.logins.length + net.cash.length;
  const follow = net.signups.length + joinCount + unregistered.length + subsDue.length + unpaid.length;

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
              : `${deliveredToday.length} اتسلّمت النهارده، ${formatEgp(feesToday)}`
          }
          alert={stale.length > 0}
        />
        <KpiCard
          href="/map"
          label="طيارين متاحين"
          value={available}
          sub={`من ${approved.length} طيار مفعّل`}
        />
        <KpiCard
          href="/shops?status=active"
          label="محلات مفعّلة"
          value={activeShops}
          sub={
            pendingShops.length
              ? `${pendingShops.length} مستني موافقة`
              : `${subsDue.length} اشتراك محتاج تجديد`
          }
          alert={pendingShops.length + subsDue.length > 0}
        />
        <KpiCard
          href="/payments?range=today&kind=day_pass"
          label="دفعوا رسوم اليوم"
          value={`${approved.length - unpaid.length - free} من ${approved.length - free}`}
          sub={
            [unpaid.length && `${unpaid.length} طيار لسه ما دفعش`, free && `${free} لسه في الأسبوعين المجانيين`].filter(Boolean).join(' · ') ||
            'كل الطيارين دفعوا'
          }
          alert={unpaid.length > 0}
        />
      </div>

      <MotionList className="dash">
        <div className="dash-main">
          {urgent + follow === 0 && (
            <section className="panel empty" data-motion="clear">
              <CircleCheckBig aria-hidden="true" size={28} />
              <h2>مفيش حاجة مستنياك دلوقتي</h2>
              <p className="muted">
                أي محل أو طيار يسجّل هيظهر هنا عشان توافق عليه، وكمان الاشتراكات اللي قربت تخلص والطيارين اللي
                لسه ما دفعوش رسوم النهارده.
              </p>
            </section>
          )}

          {urgent > 0 && (
            <>
              <h2 className="section-title section-title-bad" data-motion="urgent-title">دلوقتي حالًا</h2>
              <div className="attention">
                {lost.length > 0 && (
                  <section className="panel panel-bad" aria-labelledby="lost-h" data-motion="lost">
                    <h2 id="lost-h">
                      أوردرات طيارها مختفي من 5 دقايق <Bump className="count" value={lost.length} />
                    </h2>
                    <p className="muted">كلّمه الأول: موبايله فصل، أو من غير نت.</p>
                    <ul className="items">
                      {lost.map((o) => (
                        <OrderItem key={o.id} motion={`lost-${o.id}`} order={o} now={now} assign={assign} />
                      ))}
                    </ul>
                  </section>
                )}

                {stale.length > 0 && (
                  <section className="panel panel-bad" aria-labelledby="stale-h" data-motion="stale">
                    <h2 id="stale-h">
                      أوردرات محدش قبلها من 3 دقايق <Bump className="count" value={stale.length} />
                    </h2>
                    <p className="muted">كلّم طيار قريب واديله الأوردر من هنا، أو كلّم المحل.</p>
                    <ul className="items">
                      {stale.map((o) => (
                        <OrderItem key={o.id} motion={`stale-${o.id}`} order={o} now={now} assign={assign} />
                      ))}
                    </ul>
                  </section>
                )}

                {silent.length > 0 && (
                  <section className="panel panel-bad" aria-labelledby="silent-h" data-motion="silent">
                    <h2 id="silent-h">
                      طيارين في الوردية ومكانهم مش واصل <Bump className="count" value={silent.length} />
                    </h2>
                    <p className="muted">كلّمه يفتح التطبيق، ويتأكد من النت وإذن الموقع.</p>
                    <ul className="items">
                      {silent.map((c) => (
                        <li key={c.id} className="item" data-motion={`silent-${c.id}`} data-done="">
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
                  <section className="panel" id="logins" aria-labelledby="logins-h" data-motion="logins">
                    <h2 id="logins-h">
                      مستنيين كود الدخول <Bump className="count" value={net.logins.length} />
                    </h2>
                    <p className="muted">ابعت الكود للرقم ده بس. أي رقم تاني يطلبه، متديهوش.</p>
                    <ul className="items">
                      {net.logins.map((l) => (
                        <li key={l.phone} className="item" data-motion={`login-${l.phone}`}>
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
                          <div className="item-action item-action-pair">
                            <CopyButton text={l.code} label="انسخ الكود" />
                            <a className="btn btn-primary btn-sm" href={whatsAppLink(l.phone, loginCodeMessageAr(l.code, l.name))} target="_blank" rel="noreferrer">
                              <MessageCircle aria-hidden="true" size={16} />
                              ابعته واتساب
                            </a>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <CourierCash rows={net.cash} now={now} onShift={new Set(availableList.map((c) => c.id))} />
              </div>
            </>
          )}

          {follow > 0 && (
            <>
              <h2 className="section-title" data-motion="follow-title">متابعة على مهلك</h2>
              <section className="panel follow" aria-label="متابعة على مهلك" data-motion="follow">
                <div className="follow-head" aria-hidden="true">
                  <span>المطلوب</span>
                  <span>مين</span>
                </div>

                {net.signups.length > 0 && (
                  <ul className="items" id="signups">
                    {net.signups.map((r) => (
                      <li key={r.id} className="item" data-motion={`signup-${r.id}`} data-done="">
                        <span className="follow-what">{r.role === 'shop' ? 'طلب محل من الموقع' : 'طلب طيار من الموقع'}</span>
                        <div className="item-main">
                          <strong>{r.name}</strong>
                          {r.area && <span className="muted">{r.area}</span>}
                          {r.plate_number && <span className="muted">موتوسيكل {r.plate_number}</span>}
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
                )}

                {joinCount > 0 && (
                  <ul className="items">
                    {pendingShops.map((s) => (
                      <li key={s.id} className="item" data-motion={`join-${s.id}`} data-done="">
                        <span className="follow-what">موافقة على محل</span>
                        <div className="item-main">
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
                      <li key={c.id} className="item" data-motion={`join-${c.id}`} data-done="">
                        <span className="follow-what">موافقة على طيار</span>
                        <div className="item-main">
                          <Link href={`/couriers/${c.id}`}>
                            <strong>{c.profiles?.full_name || 'من غير اسم'}</strong>
                          </Link>
                          {c.plate_number && <span className="muted">لوحة {c.plate_number}</span>}
                          {c.national_id_path ? <Badge tone="ok">الأوراق كاملة</Badge> : <Badge tone="warn">الأوراق ناقصة</Badge>}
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
                )}

                {subsDue.length > 0 && (
                  <ul className="items">
                    {subsDue.map(({ shop: s, sub }) => (
                      <li key={s.id} className="item" data-motion={`sub-${s.id}`} data-done="">
                        <span className="follow-what">تجديد اشتراك</span>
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
                )}

                {unpaid.length > 0 && (
                  <ul className="items">
                    {unpaid.map((c) => {
                      const name = c.profiles?.full_name || 'من غير اسم';
                      return (
                        <li key={c.id} className="item" data-motion={`fee-${c.id}`} data-done="">
                          <span className="follow-what">رسوم النهارده</span>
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
                )}

                {unregistered.length > 0 && (
                  <ul className="items">
                    {unregistered.map((p) => (
                      <li key={p.id} className="item" data-motion={`new-${p.id}`} data-done="">
                        <span className="follow-what">دخل ومسجّلش</span>
                        <div className="item-main">
                          <span className="item-kind">{p.role === 'shop' ? 'محل' : 'طيار'}</span>
                          <Phone value={p.phone} />
                        </div>
                        <div className="item-meta">
                          <span className="muted">غالبًا فتح التطبيق الغلط.</span>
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
                )}
              </section>
            </>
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
                  <li key={o.id} data-motion={`latest-${o.id}`}>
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

          {net.late.length > 0 && (
            <section className="panel" aria-labelledby="late-h" data-testid="late-orders">
              <div className="panel-head">
                <h2 id="late-h">تأخيرات المطاعم (آخر 30 يوم)</h2>
              </div>
              <ul className="mini-list">
                {net.late.map((l) => (
                  <li key={l.order_id}>
                    <div className="mini-main">
                      <Link href={`/couriers/${l.courier_id}`}>
                        <strong>{l.courier_name || 'من غير اسم'}</strong>
                      </Link>
                      <span className="muted">
                        {l.shop_name} · {l.minutes} دقيقة{l.arrival_known ? '' : ' (وصوله للمطعم مش متسجّل)'}
                      </span>
                    </div>
                    <div className="mini-end">
                      <Badge tone={l.warning ? 'warn' : 'bad'}>{l.warning ? 'تحذير' : `خصم ${formatEgp(l.amount_egp)}`}</Badge>
                      <span className="muted">{minutesAgoAr(l.delivered_at, now)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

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
      </MotionList>
    </>
  );
}
