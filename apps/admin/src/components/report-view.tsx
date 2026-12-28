import { deliveredRate, fillReportDays, formatEgp, minutesAr, type AdminReport, type ReportRange } from '@mashaweer/shared';
import Link from 'next/link';
import { CountUp } from './motion';

const dayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The reports page body for one range. */
export function ReportView({ report, range }: { report: AdminReport | null; range: ReportRange }) {
  const t = report?.totals;
  const days = report ? fillReportDays(report.days, range.from, range.to) : [];
  const peak = Math.max(1, ...days.map((d) => d.orders));
  const income = report ? Number(report.income.subscriptions) + Number(report.income.day_passes) : 0;
  const rate = t ? deliveredRate(t) : null;
  const orders = (status: string, from = range.from, to = range.to) => `/orders?status=${status}&from=${from}&to=${to}`;
  const paid = (kind?: string) => `/payments?from=${range.from}&to=${range.to}${kind ? `&kind=${kind}` : ''}`;
  return (
    <>
      {t && (
        <dl className="summary">
          <div className="tap">
            <dd>
              <span className="num-plate">
                <CountUp value={t.orders} />
              </span>
            </dd>
            <dt>
              <Link className="tap-link" href={orders('everything')}>
                أوردر
              </Link>
            </dt>
          </div>
          <div className="tap">
            <dd>
              <span className="num-plate">
                <CountUp value={t.delivered} />
              </span>
              {rate != null && <span className="summary-of">{rate}%</span>}
            </dd>
            <dt>
              <Link className="tap-link" href={orders('delivered')}>
                اتسلّم
              </Link>
            </dt>
          </div>
          <div className="tap">
            <dd>
              <span className="num-plate">
                <CountUp value={t.cancelled} />
              </span>
            </dd>
            <dt>
              <Link className="tap-link" href={orders('cancelled')}>
                اتلغى
              </Link>
            </dt>
          </div>
          <div className="tap">
            <dd>
              <span className="num-plate">
                <CountUp value={t.open} />
              </span>
            </dd>
            <dt>
              <Link className="tap-link" href={orders('open')}>
                لسه شغالة
              </Link>
            </dt>
          </div>
          <div className="tap">
            <dd className="summary-text">{minutesAr(t.avg_accept_min)}</dd>
            <dt>
              <Link className="tap-link" href={orders('everything')}>
                متوسط لحد ما طيار يقبل
              </Link>
            </dt>
          </div>
          <div className="tap">
            <dd className="summary-text">{minutesAr(t.avg_delivery_min)}</dd>
            <dt>
              <Link className="tap-link" href={orders('delivered')}>
                متوسط من الطلب للتسليم
              </Link>
            </dt>
          </div>
        </dl>
      )}

      {report && (
        <div className="report-grid">
          <section className="panel" aria-labelledby="income-h">
            <h2 id="income-h">دخل مشاوير</h2>
            <dl className="money">
              <div className="tap">
                <dt>
                  <Link className="tap-link" href={paid('subscription')}>
                    اشتراكات المحلات ({report.income.subscriptions_count})
                  </Link>
                </dt>
                <dd>
                  <CountUp value={Number(report.income.subscriptions)} egp />
                </dd>
              </div>
              <div className="tap">
                <dt>
                  <Link className="tap-link" href={paid('day_pass')}>
                    رسوم الطيارين اليومية ({report.income.day_passes_count})
                  </Link>
                </dt>
                <dd>
                  <CountUp value={Number(report.income.day_passes)} egp />
                </dd>
              </div>
              <div className="money-total tap">
                <dt>
                  <Link className="tap-link" href={paid()}>
                    الإجمالي
                  </Link>
                </dt>
                <dd>
                  <CountUp value={income} egp />
                </dd>
              </div>
            </dl>
            <p className="muted">
              رسوم التوصيل في الفترة دي {formatEgp(t?.delivery_fees)}، ودي بتروح للطيارين كلها. التفاصيل في{' '}
              <Link href={paid()}>المدفوعات</Link>.
            </p>
          </section>

          {days.length > 1 && (
            <section className="panel" aria-labelledby="days-h">
              <h2 id="days-h">الأوردرات كل يوم</h2>
              <div className="bars-scroll">
                <table className="bars">
                  <caption className="sr-only">عدد الأوردرات واللي اتسلّم منها في كل يوم</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">اليوم</th>
                      <th scope="col">الأوردرات</th>
                      <th scope="col">اتسلّم</th>
                    </tr>
                  </thead>
                  {/* A new period is a new body, so its bars grow; a refresh keeps them as they are. */}
                  <tbody key={`${range.from}:${range.to}`}>
                    {days.map((d) => (
                      <tr key={d.day}>
                        <th scope="row">
                          {d.orders > 0 ? (
                            <Link href={orders('everything', d.day, d.day)}>{dayFmt.format(new Date(`${d.day}T00:00:00Z`))}</Link>
                          ) : (
                            dayFmt.format(new Date(`${d.day}T00:00:00Z`))
                          )}
                        </th>
                        <td className="bar-cell">
                          <span className="bar" style={{ inlineSize: `${(d.orders / peak) * 100}%` }}>
                            <span className="bar-done" style={{ inlineSize: d.orders ? `${(d.delivered / d.orders) * 100}%` : 0 }} />
                          </span>
                        </td>
                        <td className="num bar-num">
                          {d.orders}
                          {d.orders > 0 && <span className="muted"> ({d.delivered} اتسلّم)</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {report && (
        <>
          <section className="panel table-panel" aria-labelledby="shops-h">
            <h2 id="shops-h" className="table-title">المحلات</h2>
            {report.shops.length ? (
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">المحل</th>
                    <th scope="col">أوردرات</th>
                    <th scope="col">اتسلّم</th>
                    <th scope="col">اتلغى</th>
                    <th scope="col">متوسط التوصيل</th>
                  </tr>
                </thead>
                <tbody>
                  {report.shops.map((s) => (
                    <tr key={s.id}>
                      <td data-label="المحل">
                        <Link href={`/shops/${s.id}`} className="row-title">
                          {s.name}
                        </Link>
                      </td>
                      <td data-label="أوردرات" className="num">{s.orders}</td>
                      <td data-label="اتسلّم" className="num">{s.delivered}</td>
                      <td data-label="اتلغى" className="num">{s.cancelled}</td>
                      <td data-label="متوسط التوصيل">{minutesAr(s.avg_delivery_min)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="table-empty">مفيش أوردرات في الفترة دي.</p>
            )}
          </section>

          <section className="panel table-panel" aria-labelledby="couriers-h">
            <h2 id="couriers-h" className="table-title">الطيارين</h2>
            {report.couriers.length ? (
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">الطيار</th>
                    <th scope="col">وصّل</th>
                    <th scope="col">رسوم التوصيل</th>
                    <th scope="col">متوسط المشوار</th>
                  </tr>
                </thead>
                <tbody>
                  {report.couriers.map((c) => (
                    <tr key={c.id}>
                      <td data-label="الطيار">
                        <Link href={`/couriers/${c.id}`} className="row-title">
                          {c.name || 'من غير اسم'}
                        </Link>
                        {c.plate && <div className="muted row-sub">لوحة {c.plate}</div>}
                      </td>
                      <td data-label="وصّل" className="num">{c.delivered}</td>
                      <td data-label="رسوم التوصيل">{formatEgp(c.fees)}</td>
                      <td data-label="متوسط المشوار">{minutesAr(c.avg_delivery_min)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="table-empty">محدش وصّل أوردرات في الفترة دي.</p>
            )}
            <p className="muted table-note">متوسط المشوار من استلام الأوردر من المحل لحد التسليم.</p>
          </section>
        </>
      )}
    </>
  );
}
