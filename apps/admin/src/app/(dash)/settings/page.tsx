import { cairoToday } from '@mashaweer/shared';
import Link from 'next/link';
import { ConfirmDelete } from '@/components/confirm-delete';
import { Badge, LoadError, PageHeader } from '@/components/ui';
import { loadApps, loadSettings } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { AutoLogoutForm, AutomationsForm, DeliveryForm, DeliverySlaForm, LaunchCampaign, MailForm, SettingsForm } from './forms';
import { ZoneEditor } from './zone-editor';

const APP_NAME: Record<string, string> = { shop: 'تطبيق المحل', courier: 'تطبيق الطيار', 'admin-mobile': 'تطبيق الأدمن' };

/** The numbers dispatch works with, the delivery fee, and the zones. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ zone?: string }> }) {
  const { zone } = await searchParams;
  const [{ settings, messages, delivery, automations, autoLogout, sla, zones, mail, campaign, error }, apps] = await Promise.all([loadSettings(), loadApps()]);
  const editing = zone === 'new' ? null : zones.find((z) => z.id === zone);
  return (
    <>
      <PageHeader title="الإعدادات" meta="توزيع الأوردرات، اللي بيحصل لوحده، والمناطق" />
      <LoadError show={!!error} />

      {!error && campaign && (
        <section className="panel" aria-labelledby="launch-h">
          <h2 id="launch-h">حملة الانطلاق</h2>
          <div className="security-body">
            <p className="muted">
              {campaign.on
                ? 'الحملة شغالة: أي طيار توافق عليه من دلوقتي ياخد أول 14 يوم من غير رسوم الوردية.'
                : 'لسه في مرحلة التجربة: مفيش أيام مجانية، والطيارين بيدفعوا رسوم الوردية عادي.'}
              {campaign.on && campaign.free > 0 && ` طيارين في الأسبوعين المجانيين دلوقتي: ${campaign.free}.`}
            </p>
            <LaunchCampaign on={campaign.on} />
          </div>
        </section>
      )}

      {!error && (
        <section className="panel" aria-labelledby="dispatch-h">
          <h2 id="dispatch-h">توزيع الأوردرات</h2>
          <div className="security-body">
            <p className="muted">
              الأوردر بيروح الأول للطيارين القريبين من المحل. لو محدش قبله في المدة اللي هنا، بيوصل للأبعد. طيار من غير GPS شغال بيشوف كل أوردرات منطقته.
            </p>
            <SettingsForm settings={settings} messages={messages} />
          </div>
        </section>
      )}

      {!error && (
        <section className="panel" id="delivery" aria-labelledby="delivery-h">
          <h2 id="delivery-h">رسوم التوصيل والطلعة</h2>
          <div className="security-body">
            <p className="muted">
              الطيار ياخد لحد 5 أوردرات في الطلعة لو عملاءهم قريبين من بعض، وأوردر المطعم بيتوصّل لوحده. المحلات اللي نوعها مطعم متحددة لوحدها، وتقدر تغيّرها من صفحة المحل.
            </p>
            <DeliveryForm delivery={delivery} />
          </div>
        </section>
      )}

      {!error && (
        <section className="panel" aria-labelledby="sla-h">
          <h2 id="sla-h">المهلة العادية لكل المحلات</h2>
          <div className="security-body">
            <p className="muted">من وقت ما المحل يطلب طيار لحد ما العميل يستلم. الأوردر اللي يعدّيها يتلوّن ويوصل بيه إشعار للمحل وللأدمن، وأوردر تاني ما يتضافش لطلعة الطيار لو هيخلّي حد يعدّيها. أي محل من غير مهلة خاصة بيمشي عليها.</p>
            <DeliverySlaForm minutes={sla} />
          </div>
        </section>
      )}

      {!error && (
        <section className="panel" aria-labelledby="auto-h">
          <h2 id="auto-h">بيحصل لوحده</h2>
          <div className="security-body">
            <p className="muted">
              الأوردر المتأخر بيوصل بيه إشعار للمحل وللأدمن. وصاحب المحل بيوصله تذكير قبل ما اشتراكه يخلص بـ 5 أيام، وفي آخر يوم.
            </p>
            <AutomationsForm automations={automations} />
          </div>
        </section>
      )}

      {!error && autoLogout && (
        <section className="panel" aria-labelledby="logout-h">
          <h2 id="logout-h">الخروج التلقائي</h2>
          <div className="security-body">
            <p className="muted">
              اللي ما لمسش التطبيق المدة دي، في الساعات دي، بيخرج ويدخل تاني. الساعة 0 يعني 12 بالليل، ولو الساعتين زي بعض بيشتغل طول اليوم. الطيار في الوردية أو معاه أوردر، والمحل اللي عنده أوردر شغال، ما بيخرجوش.
            </p>
            <AutoLogoutForm saved={autoLogout} />
          </div>
        </section>
      )}

      {!error && mail && (
        <section className="panel" id="mail" aria-labelledby="mail-h">
          <h2 id="mail-h">ميل الإرسال</h2>
          <div className="security-body">
            <p className="muted">
              الأدمن الجديد بيوصله إيميله وكلمة سره المؤقتة من العنوان ده. محتاج حساب Gmail عليه التحقق بخطوتين، وتعمل منه App Password من حساب جوجل ← الأمان.
            </p>
            <MailForm mail={mail} />
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="zones-h">
        <h2 id="zones-h">المناطق</h2>
        <ul className="items">
          {zones.map((z) => (
            <li key={z.id} className="item">
              <div className="item-main">
                <strong>{z.name}</strong>
                <span className="muted">
                  {z.shops} محل، {z.couriers} طيار
                </span>
              </div>
              <div className="item-meta">
                <Badge tone={z.is_active ? 'ok' : 'none'}>{z.is_active ? 'مفتوحة للتسجيل' : 'مقفولة للتسجيل'}</Badge>
                {!z.boundary && <Badge tone="warn">من غير حدود</Badge>}
                {z.shops_outside > 0 && <Badge tone="warn">{z.shops_outside} محل برا الحدود</Badge>}
              </div>
              <div className="item-action">
                <Link className="btn btn-quiet btn-sm" href={`/settings?zone=${z.id}#zone-h`}>
                  عدّل
                </Link>
                {z.shops + z.couriers === 0 && <ConfirmDelete kind="zone" id={z.id} what={z.name} />}
              </div>
            </li>
          ))}
        </ul>
        {!zone && (
          <div className="security-body">
            <Link className="btn btn-primary" href="/settings?zone=new#zone-h">
              ضيف منطقة
            </Link>
          </div>
        )}
      </section>

      <section className="panel" id="apps" aria-labelledby="apps-h">
        <h2 id="apps-h">التطبيقات</h2>
        <p className="muted">آخر نسخة لأندرويد. بتتغير لوحدها مع كل نسخة جديدة. تطبيق الأدمن بيظهر هنا بس، مش في صفحة الموقع.</p>
        {apps.length === 0 ? (
          <p className="muted">مفيش نسخ متسجّلة لسه. أول نسخة جديدة هتظهر هنا.</p>
        ) : (
          <ul className="items">
            {apps.map((a) => (
              <li key={a.app} className="item">
                <div className="item-main">
                  <strong>{APP_NAME[a.app]}</strong>
                  <span className="muted">
                    نسخة {a.version} ({a.build}) · {formatDate(cairoToday(new Date(a.created_at)))}
                  </span>
                </div>
                <div className="item-action">
                  <a className="btn btn-quiet btn-sm" href={a.url}>
                    نزّل
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing !== undefined && (
        <section className="panel" aria-labelledby="zone-h">
          <h2 id="zone-h">{editing ? `تعديل ${editing.name}` : 'منطقة جديدة'}</h2>
          <ZoneEditor key={zone} zone={editing} />
        </section>
      )}
    </>
  );
}
