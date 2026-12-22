import { minutesAgoAr, TICKET_KIND_AR, type TicketKind } from '@mashaweer/shared';
import Link from 'next/link';
import { Badge, LoadError, PageHeader, Phone } from '@/components/ui';
import { EraseForm } from '@/components/erase-form';
import { getNetwork, loadTickets } from '@/lib/data';
import { AnswerForm } from './forms';

/** What shops and couriers wrote to Mashaweer: open ones first, oldest on top. */
export default async function SupportPage() {
  const [{ tickets, error }, net] = await Promise.all([loadTickets(), getNetwork()]);
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const open = tickets.filter((t) => t.status === 'open').reverse();
  const closed = tickets.filter((t) => t.status !== 'open');

  const who = (t: (typeof tickets)[number]) => {
    const shop = net.shops.find((s) => s.owner_id === t.user_id || s.id === net.employees.get(t.user_id));
    if (shop) return { name: shop.owner_id === t.user_id ? shop.name : `موظف في ${shop.name}`, href: `/shops/${shop.id}` };
    const name = t.profiles?.full_name || 'من غير اسم';
    return { name, href: net.couriers.some((c) => c.id === t.user_id) ? `/couriers/${t.user_id}` : undefined };
  };

  const item = (t: (typeof tickets)[number]) => {
    const { name, href } = who(t);
    return (
      <li key={t.id} className="ticket">
        <div className="item-main">
          <Badge tone={t.kind === 'complaint' || t.kind === 'delete_account' ? 'warn' : 'info'}>{TICKET_KIND_AR[t.kind as TicketKind] ?? t.kind}</Badge>
          <strong>{href ? <Link href={href}>{name}</Link> : name}</strong>
          <Phone value={t.profiles?.phone} />
          <span className="muted">{minutesAgoAr(t.created_at, now)}</span>
        </div>
        <p className="ticket-body">{t.body}</p>
        {t.orders && (
          <p className="muted">
            بخصوص أوردر {t.orders.shops?.name} لـ {t.orders.dropoff_address}
            {t.orders.couriers?.profiles?.full_name ? `، مع الطيار ${t.orders.couriers.profiles.full_name}` : ''}
          </p>
        )}
        {t.reply && <p className="ticket-reply">ردّك: {t.reply}</p>}
        {t.status === 'open' && <AnswerForm id={t.id} />}
        {t.status === 'open' && t.kind === 'delete_account' && <EraseForm userId={t.user_id} name={name} />}
      </li>
    );
  };

  return (
    <>
      <PageHeader title="الشكاوى والدعم" meta={open.length ? `${open.length} مستنيين رد` : 'مفيش حاجة مستنية رد'} />
      <LoadError show={!!error} />
      <section className="panel" aria-labelledby="open-h">
        <h2 id="open-h">مفتوحة</h2>
        {open.length ? <ul className="items">{open.map(item)}</ul> : <p className="table-empty">لما محل أو طيار يبعت شكوى أو سؤال من التطبيق هيظهر هنا.</p>}
      </section>
      {closed.length > 0 && (
        <section className="panel" aria-labelledby="closed-h">
          <h2 id="closed-h">اتقفلت</h2>
          <ul className="items">{closed.map(item)}</ul>
        </section>
      )}
    </>
  );
}
