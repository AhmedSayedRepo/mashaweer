import { Ban, Check } from 'lucide-react';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { Badge, COURIER_STATUS, LoadError, PageHeader, Phone, ZoneSign } from '@/components/ui';
import { ExpandableRow } from '@/components/disclosure';
import { ListFilters, matches } from '@/components/filters';
import { toLocalEgyptPhone } from '@mashaweer/shared';
import { setCourierStatus } from '../../actions';
import { DayPassForm } from '../../forms';

type Params = Promise<{ status?: string; q?: string }>;

export default async function CouriersPage({ searchParams }: { searchParams: Params }) {
  const { status = 'all', q = '' } = await searchParams;
  const net = await getNetwork();
  const all = net.couriers;
  const count = (s: string) => all.filter((x) => x.status === s).length;
  const rows = all.filter(
    (c) =>
      (status === 'all' || c.status === status) &&
      matches(q, c.profiles?.full_name, c.plate_number, c.profiles?.phone && toLocalEgyptPhone(c.profiles.phone)),
  );

  return (
    <>
      <PageHeader title="الطيارين" meta={`${all.length} طيار مسجّل`} />
      <LoadError show={!!net.error} />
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
              const canPay = c.status === 'approved' && !paid;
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
                          {net.ratings.get(c.id) && <span> · {net.ratings.get(c.id)!.average} من 5</span>}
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
                      {c.status !== 'suspended' && (
                        <button className="btn btn-danger btn-sm" formAction={setCourierStatus.bind(null, c.id, 'suspended')}>
                          <Ban aria-hidden="true" size={16} />
                          أوقف
                        </button>
                      )}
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
              ? 'لسه مفيش طيارين. أول ما طيار يسجّل من تطبيق الطيار هيظهر هنا.'
              : 'مفيش طيارين بالفلتر ده. جرّب "الكل" أو امسح البحث.'}
          </p>
        )}
      </div>
    </>
  );
}
