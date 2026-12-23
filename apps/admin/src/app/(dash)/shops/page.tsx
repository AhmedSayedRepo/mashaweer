import { Check, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { getNetwork } from '@/lib/data';
import { subscriptionView } from '@/lib/format';
import { Badge, LoadError, PageHeader, Phone, SHOP_STATUS, ZoneSign } from '@/components/ui';
import { Invites } from '@/components/invites';
import { ExpandableRow } from '@/components/disclosure';
import { ListFilters, matches } from '@/components/filters';
import { toLocalEgyptPhone } from '@mashaweer/shared';
import { setShopStatus } from '../../actions';
import { SubscriptionForm } from '../../forms';

type Params = Promise<{ status?: string; q?: string }>;

export default async function ShopsPage({ searchParams }: { searchParams: Params }) {
  const { status = 'all', q = '' } = await searchParams;
  const net = await getNetwork();
  const all = net.shops;
  const count = (s: string) => all.filter((x) => x.status === s).length;
  const rows = all.filter(
    (s) =>
      (status === 'all' || s.status === status) &&
      matches(q, s.name, s.category, s.address_text, s.profiles?.phone && toLocalEgyptPhone(s.profiles.phone)),
  );

  return (
    <>
      <PageHeader title="المحلات" meta={`${all.length} محل مسجّل`}>
        <Link className="btn btn-primary" href="/shops/new">
          <Plus aria-hidden="true" size={18} />
          ضيف محل
        </Link>
      </PageHeader>
      <LoadError show={!!net.error} />
      <ListFilters
        base="/shops"
        status={status}
        q={q}
        searchLabel="دوّر باسم المحل أو رقمه"
        tabs={[
          { value: 'all', label: 'الكل', count: all.length },
          { value: 'pending', label: 'مستني موافقة', count: count('pending') },
          { value: 'active', label: 'مفعّل', count: count('active') },
          { value: 'suspended', label: 'موقوف', count: count('suspended') },
        ]}
      />
      <div className="panel table-panel">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">المحل</th>
              <th scope="col">المنطقة</th>
              <th scope="col">الموبايل</th>
              <th scope="col">الحالة</th>
              <th scope="col">الاشتراك</th>
              <th scope="col">
                <span className="sr-only">إجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const st = SHOP_STATUS[s.status];
              const sub = subscriptionView(net.latestSub.get(s.id), net.today);
              return (
                <ExpandableRow
                  key={s.id}
                  colSpan={6}
                  label="سجّل اشتراك"
                  panel={<SubscriptionForm shopId={s.id} shopName={s.name} endsOn={net.latestSub.get(s.id)} withRelay={net.relayPlan.has(s.id)} />}
                  cells={
                    <>
                      <td data-label="المحل">
                        <Link href={`/shops/${s.id}`} className="row-title">
                          {s.name}
                        </Link>
                        <div className="muted row-sub">
                          {[s.category, s.address_text].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td data-label="المنطقة">
                        <ZoneSign name={s.zones?.name} />
                      </td>
                      <td data-label="الموبايل">
                        <Phone value={s.profiles?.phone} />
                      </td>
                      <td data-label="الحالة">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td data-label="الاشتراك">
                        <Badge tone={sub.tone}>{sub.label}</Badge>
                        {net.relayPlan.has(s.id) && <div className="muted row-sub">مع Relay</div>}
                      </td>
                    </>
                  }
                  actions={
                    <form className="actions">
                      {s.status !== 'active' && (
                        <button className="btn btn-primary btn-sm" formAction={setShopStatus.bind(null, s.id, 'active')}>
                          <Check aria-hidden="true" size={16} />
                          فعّل
                        </button>
                      )}
                      <Link className="btn btn-quiet btn-sm" href={`/shops/${s.id}/edit`}>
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
              ? 'لسه مفيش محلات. ضيف واحد، أو استنى لما محل يسجّل من التطبيق.'
              : 'مفيش محلات بالفلتر ده. جرّب "الكل" أو امسح البحث.'}
          </p>
        )}
      </div>
      <Invites invites={net.invites.filter((i) => i.role === 'shop')} note="لما صاحب المحل يدخل تطبيق المحل بالرقم ده ويحدد مكانه، هيظهر في القايمة اللي فوق." />
    </>
  );
}
