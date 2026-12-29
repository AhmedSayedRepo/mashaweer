import { Check, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { Badge, COURIER_STATUS, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { CourierCash } from '@/components/courier-cash';
import { Invites } from '@/components/invites';
import { ExpandableRow } from '@/components/disclosure';
import { ListFilters, matches } from '@/components/filters';
import { freeUntil, toLocalEgyptPhone } from '@mashaweer/shared';
import { setCourierStatus } from '../../actions';
import { DayPassForm } from '../../forms';

type Params = Promise<{ status?: string; q?: string }>;

export default async function CouriersPage({ searchParams }: { searchParams: Params }) {
  const { status = 'all', q = '' } = await searchParams;
  const net = await getNetwork();
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const all = net.couriers;
  const count = (s: string) => all.filter((x) => x.status === s).length;
  const rows = all.filter(
    (c) =>
      (status === 'all' || c.status === status) &&
      matches(q, c.profiles?.full_name, c.plate_number, c.profiles?.phone && toLocalEgyptPhone(c.profiles.phone)),
  );

  return (
    <>
      <PageHeader title="الطيارين" meta={`${all.length} طيار مسجّل`}>
        <Link className="btn btn-primary" href="/couriers/new">
          <Plus aria-hidden="true" size={18} />
          ضيف طيار
        </Link>
      </PageHeader>
      <LoadError show={!!net.error} />
      <CourierCash rows={net.cash} now={now} onShift={new Set(all.filter((c) => c.is_available).map((c) => c.id))} />
      <ListFilters
        base="/couriers"
        status={status}
        q={q}
        searchLabel="دوّر بالاسم أو الرقم أو اللوحة"
        tabs={[
          { value: 'all', label: 'الكل', count: all.length },
          { value: 'pending', label: 'مستني موافقة', count: count('pending') },
          { value: 'approved', label: 'مفعّل', count: count('approved') },
          { value: 'suspended', label: 'موقوف', count: count('suspended') },
        ]}
      />
      <div className="panel table-panel">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">الطيار</th>
              <th scope="col">اللوحة</th>
              <th scope="col">المنطقة</th>
              <th scope="col">الحالة</th>
              <th scope="col">رسوم النهارده</th>
              <th scope="col">
                <span className="sr-only">إجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const st = COURIER_STATUS[c.status];
              const paid = net.paidToday.has(c.id);
              const name = c.profiles?.full_name || 'من غير اسم';
              const free = c.status === 'approved' && !paid ? freeUntil(c.free_until, net.today, net.campaign) : null;
              const canPay = c.status === 'approved' && !paid && !free;
              return (
                <ExpandableRow
                  key={c.id}
                  colSpan={6}
                  label={canPay ? 'سجّل الرسوم' : undefined}
                  panel={canPay ? <DayPassForm courierId={c.id} courierName={name} /> : undefined}
                  cells={
                    <>
                      <td data-label="الطيار">
                        <Link href={`/couriers/${c.id}`} className={c.profiles?.full_name ? 'row-title' : 'row-title muted'}>
                          {name}
                        </Link>
                        <div className="row-sub">
                          <Phone value={c.profiles?.phone} />
                          {net.customerRatings.get(c.id) && <span> · العملاء {net.customerRatings.get(c.id)!.average} من 5</span>}
                          {net.ratings.get(c.id) && <span> · المحلات {net.ratings.get(c.id)!.average} من 5</span>}
                        </div>
                      </td>
                      <td data-label="اللوحة">{c.plate_number ? <bdi className="plate">{c.plate_number}</bdi> : <span className="muted">—</span>}</td>
                      <td data-label="المنطقة">
                        <ZoneSign name={c.zones?.name} />
                      </td>
                      <td data-label="الحالة">
                        <span className="status-stack">
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {c.status === 'pending' && (!c.national_id_path || !c.license_path) && <Badge tone="warn">الأوراق ناقصة</Badge>}
                          {c.status === 'approved' && (
                            <span className={c.is_available ? 'avail avail-on' : 'avail'}>{c.is_available ? 'متاح' : 'مش متاح'}</span>
                          )}
                        </span>
                      </td>
                      <td data-label="رسوم النهارده">
                        {paid ? (
                          <Badge tone="ok">مدفوعة</Badge>
                        ) : free ? (
                          <Badge tone="ok">من غير رسوم لحد {formatDate(free)}</Badge>
                        ) : c.status === 'approved' ? (
                          <Badge tone="warn">لسه</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </>
                  }
                  actions={
                    <form className="actions">
                      {c.status !== 'approved' && (
                        <button className="btn btn-primary btn-sm" formAction={setCourierStatus.bind(null, c.id, 'approved')}>
                          <Check aria-hidden="true" size={16} />
                          وافق
                        </button>
                      )}
                      <Link className="btn btn-quiet btn-sm" href={`/couriers/${c.id}/edit`}>
                        <Pencil aria-hidden="true" size={16} />
                        عدّل
                      </Link>
                    </form>
                  }
                />
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="table-empty">
            {all.length === 0
              ? 'لسه مفيش طيارين. ضيف واحد، أو استنى لما طيار يسجّل من التطبيق.'
              : 'مفيش طيارين بالفلتر ده. جرّب "الكل" أو امسح البحث.'}
          </p>
        )}
      </div>
      <Invites invites={net.invites.filter((i) => i.role === 'courier')} note="لما يدخلوا تطبيق الطيار بالرقم ده هيظهروا في القايمة اللي فوق." />
    </>
  );
}
