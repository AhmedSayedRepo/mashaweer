import Link from 'next/link';
import { LoadError, PageHeader } from '@/components/ui';
import { describeAction } from '@/lib/admin-actions';
import { formatLogTime } from '@/lib/logs';
import { requireAdmin } from '@/lib/supabase';
import { AddFactor, RemoveFactor } from './forms';

/** The admin's own sign-in, and what every admin did. */
export default async function SecurityPage() {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) return null;
  const { data: actions, error } = await supabase.rpc('admin_action_log', { p_limit: 200 });
  const factors = (user.factors ?? []).filter((f) => f.status === 'verified' && f.factor_type === 'totp');
  return (
    <>
      <PageHeader title="الأمان" meta="دخولك للوحة، وسجل كل حاجة الأدمن عملها" />
      <LoadError show={!!error} />

      <section className="panel" aria-labelledby="mfa-h">
        <h2 id="mfa-h">الدخول بخطوتين</h2>
        <div className="security-body">
          <p className="muted">
            {factors.length
              ? 'شغّال: الدخول من الموقع ومن تطبيق الأدمن محتاج كلمة السر وكود من موبايلك. ضيف موبايل تاني احتياطي، عشان لو الأول ضاع تعرف تدخل.'
              : 'مش شغّال: أي حد يعرف كلمة السر يقدر يدخل. لما تشغّله، الدخول هيحتاج كمان كود من موبايلك.'}
          </p>
          {factors.map((f, i) => (
            <div key={f.id} className="assign-form">
              <strong>موبايل {i + 1}</strong>
              <span className="muted">اتضاف {formatLogTime(f.created_at)}</span>
              <RemoveFactor id={f.id} last={factors.length === 1} />
            </div>
          ))}
          <AddFactor key={factors.length} first={factors.length === 0} />
        </div>
      </section>

      <section className="panel" aria-labelledby="password-h">
        <h2 id="password-h">كلمة السر</h2>
        <div className="security-body">
          <Link className="btn btn-quiet" href="/password">غيّر كلمة السر</Link>
        </div>
      </section>

      <section className="panel" aria-labelledby="actions-h">
        <h2 id="actions-h">سجل الإدارة</h2>
        {actions?.length ? (
          <ul className="items">
            {actions.map((a) => (
              <li key={a.id} className="item">
                <div className="item-main">
                  <strong>{describeAction(a.action, a.details)}</strong>
                  <span>{a.target_name}</span>
                </div>
                <div className="item-meta">
                  <span className="muted">{formatLogTime(a.at)}</span>
                  <bdi className="muted">{a.actor}</bdi>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="table-empty">لسه مفيش حاجة. أي موافقة أو إيقاف أو تسجيل فلوس هيظهر هنا، ومحدش يقدر يمسحه.</p>
        )}
      </section>
    </>
  );
}
