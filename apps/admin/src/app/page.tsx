import { cairoToday, toLocalEgyptPhone } from '@mashaweer/shared';
import { requireAdmin } from '@/lib/supabase';
import { setCourierStatus, setShopStatus, signOut } from './actions';
import { DayPassForm, SubscriptionForm } from './forms';

const SHOP_STATUS = { pending: 'مستني موافقة', active: 'مفعّل', suspended: 'موقوف' } as const;
const COURIER_STATUS = { pending: 'مستني موافقة', approved: 'مفعّل', suspended: 'موقوف' } as const;

export default async function Dashboard() {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) {
    return (
      <main>
        <h1>الحساب ده مش أدمن</h1>
        <form action={signOut}>
          <button>خروج</button>
        </form>
      </main>
    );
  }

  const today = cairoToday();
  const [shops, couriers, subs, passes] = await Promise.all([
    supabase.from('shops').select('id, name, category, status, address_text, zones(name), profiles(phone)').order('created_at'),
    supabase.from('couriers').select('id, plate_number, status, is_available, zones(name), profiles(full_name, phone)').order('created_at'),
    supabase.from('subscriptions').select('shop_id, ends_on').order('ends_on', { ascending: false }),
    supabase.from('courier_day_passes').select('courier_id').eq('pass_date', today),
  ]);

  const latestSub = new Map<string, string>();
  for (const s of subs.data ?? []) if (!latestSub.has(s.shop_id)) latestSub.set(s.shop_id, s.ends_on);
  const paidToday = new Set((passes.data ?? []).map((p) => p.courier_id));

  return (
    <main>
      <header>
        <h1>مشاوير - الإدارة</h1>
        <form action={signOut}>
          <button className="secondary">خروج ({user.email})</button>
        </form>
      </header>

      <section>
        <h2>المحلات</h2>
        <table>
          <thead>
            <tr>
              <th>المحل</th>
              <th>المنطقة</th>
              <th>الموبايل</th>
              <th>الحالة</th>
              <th>الاشتراك لحد</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {(shops.data ?? []).map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.name}</strong>
                  <div className="muted">
                    {s.category} · {s.address_text}
                  </div>
                </td>
                <td>{s.zones?.name}</td>
                <td dir="ltr">{s.profiles?.phone && toLocalEgyptPhone(s.profiles.phone)}</td>
                <td>
                  <span className={`badge ${s.status}`}>{SHOP_STATUS[s.status]}</span>
                </td>
                <td>{latestSub.get(s.id) ?? '—'}</td>
                <td style={{ display: 'grid', gap: 6 }}>
                  <form className="inline">
                    {s.status !== 'active' && (
                      <button formAction={setShopStatus.bind(null, s.id, 'active')}>تفعيل</button>
                    )}
                    {s.status !== 'suspended' && (
                      <button className="secondary" formAction={setShopStatus.bind(null, s.id, 'suspended')}>
                        إيقاف
                      </button>
                    )}
                  </form>
                  <SubscriptionForm shopId={s.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>الطيارين</h2>
        <table>
          <thead>
            <tr>
              <th>الطيار</th>
              <th>المنطقة</th>
              <th>الحالة</th>
              <th>رسوم النهارده</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {(couriers.data ?? []).map((c) => (
              <tr key={c.id}>
                <td>
                  <strong>{c.profiles?.full_name || 'بدون اسم'}</strong>
                  <div className="muted">
                    <span dir="ltr">{c.profiles?.phone && toLocalEgyptPhone(c.profiles.phone)}</span> · {c.plate_number}
                  </div>
                </td>
                <td>{c.zones?.name}</td>
                <td>
                  <span className={`badge ${c.status}`}>{COURIER_STATUS[c.status]}</span>
                  {c.is_available && <span className="badge active"> متاح</span>}
                </td>
                <td>{paidToday.has(c.id) ? <span className="ok">مدفوعة</span> : <span className="muted">لأ</span>}</td>
                <td style={{ display: 'grid', gap: 6 }}>
                  <form className="inline">
                    {c.status !== 'approved' && (
                      <button formAction={setCourierStatus.bind(null, c.id, 'approved')}>موافقة</button>
                    )}
                    {c.status !== 'suspended' && (
                      <button className="secondary" formAction={setCourierStatus.bind(null, c.id, 'suspended')}>
                        إيقاف
                      </button>
                    )}
                  </form>
                  {c.status === 'approved' && !paidToday.has(c.id) && <DayPassForm courierId={c.id} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
