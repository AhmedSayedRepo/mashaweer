import { Badge, LoadError, PageHeader } from '@/components/ui';
import { formatLogTime } from '@/lib/logs';
import { requireAdmin } from '@/lib/supabase';
import { AddAdmin, RemoveAdmin } from './forms';

/** Who can use the dashboard and the admin app. For the super admin only. */
export default async function AdminsPage() {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) return null;
  const { data: admins, error } = await supabase.rpc('admin_list');
  // The database's answer to anyone who is not the super admin.
  if (error?.message === 'super_admin_only') {
    return <PageHeader title="الأدمنز" meta="الصفحة دي للسوبر أدمن بس" />;
  }
  return (
    <>
      <PageHeader title="الأدمنز" meta="مين يقدر يدخل لوحة الإدارة وتطبيق الأدمن" />
      <LoadError show={!!error} />

      <section className="panel" aria-labelledby="admins-h">
        <h2 id="admins-h">الأدمنز</h2>
        <ul className="items">
          {(admins ?? []).map((a) => (
            <li key={a.user_id} className="item">
              <div className="item-main">
                <strong>{a.full_name || 'أدمن'}</strong>
                {a.is_super ? <Badge tone="ok">سوبر أدمن</Badge> : null}
                <bdi dir="ltr" className="muted">{a.email}</bdi>
              </div>
              <div className="item-meta">
                <span className="muted">{a.last_sign_in_at ? `آخر دخول ${formatLogTime(a.last_sign_in_at)}` : 'لسه ما دخلش'}</span>
                <span className="muted">{a.two_step ? 'الدخول بخطوتين شغّال' : 'من غير دخول بخطوتين'}</span>
              </div>
              <div className="item-action">{a.is_super ? null : <RemoveAdmin id={a.user_id} name={a.full_name || a.email} />}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-labelledby="add-h">
        <h2 id="add-h">ضيف أدمن</h2>
        <div className="security-body">
          <p className="muted">
            الأدمن الجديد يقدر يعمل كل حاجة في اللوحة والتطبيق، ما عدا إضافة أو شيل أدمنز. اختار له كلمة سر مؤقتة: هتوصله على الإيميل لو ميل الإرسال متظبط من «الإعدادات»، ولو لأ ابعتهاله. ويغيّرها من «الأمان».
          </p>
          <AddAdmin />
        </div>
      </section>
    </>
  );
}
