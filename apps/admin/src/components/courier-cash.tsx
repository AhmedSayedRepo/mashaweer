import { cashLineAr, formatEgp, groupCash } from '@mashaweer/shared';
import Link from 'next/link';
import { Badge, Phone } from '@/components/ui';
import type { HeldCash } from '@/lib/data';

/** The couriers who still hold shops' money, the longest wait first. Nothing when nobody does. */
export function CourierCash({ rows, now, onShift }: { rows: HeldCash[]; now: number; onShift: Set<string> }) {
  const couriers = groupCash(rows, (r) => r.courier_id);
  if (!couriers.length) return null;
  return (
    <section className="panel panel-warn" id="cash" aria-labelledby="cash-h">
      <h2 id="cash-h">
        طيارين معاهم فلوس لسه ما اتسلمتش <span className="count">{couriers.length}</span>
      </h2>
      <p className="muted">
        المجموع {formatEgp(couriers.reduce((n, g) => n + g.total, 0))}. بتتشال أول ما المحل يدوس «استلمت الفلوس».
      </p>
      <ul className="items">
        {couriers.map((g) => (
          <li key={g.key} className="item">
            <div className="item-main">
              <Link href={`/couriers/${g.key}`}>
                <strong>{g.rows[0]!.courier_name || 'من غير اسم'}</strong>
              </Link>
              <Badge tone="warn">{formatEgp(g.total)}</Badge>
              {!onShift.has(g.key) && <span className="muted">خارج الوردية</span>}
            </div>
            <div className="item-meta">
              <CashByShop rows={g.rows} now={now} />
            </div>
            <div className="item-action">
              <Phone value={g.rows[0]!.courier_phone} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One line for each shop: how much, of how many orders, and since when. */
export function CashByShop({ rows, now }: { rows: HeldCash[]; now: number }) {
  return (
    <div>
      {groupCash(rows, (r) => r.shop_id).map((s) => (
        <div key={s.key}>
          <Link href={`/shops/${s.key}`}>{cashLineAr(s, now)}</Link>
        </div>
      ))}
    </div>
  );
}
