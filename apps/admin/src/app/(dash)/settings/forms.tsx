'use client';

import { useActionState, useId, useState, useTransition } from 'react';
import { clearMail, saveAutoLogout, saveAutomations, saveDeliveryRules, saveDeliverySla, saveMail, saveSettings, setLaunchCampaign, testMail, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';
import type { AutoLogout } from '@mashaweer/shared';

export type Settings = { radius: number; wide: number; wait: number; code: boolean };

function NumberField({ name, label, unit, value, min, max, step }: { name: string; label: string; unit: string; value: number | string; min: number; max: number; step: number }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-affix">
        <input id={id} name={name} type="number" inputMode="decimal" min={min} max={max} step={step} defaultValue={value} required />
        <span aria-hidden="true">{unit}</span>
      </div>
    </div>
  );
}

export function SettingsForm({ settings, messages }: { settings: Settings; messages: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSettings, {});
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([settings, v])}>
      <NumberField name="radius" label="الدايرة الأولى" unit="كم" value={v?.radius ?? settings.radius / 1000} min={0.5} max={50} step={0.1} />
      <NumberField name="wait" label="لو محدش قبل بعد" unit="دقيقة" value={v?.wait ?? settings.wait / 60} min={0.5} max={60} step={0.5} />
      <NumberField name="wide" label="تكبر لـ" unit="كم" value={v?.wide ?? settings.wide / 1000} min={0.5} max={50} step={0.1} />
      {messages && (
        <label className="check-row">
          <input type="checkbox" name="code" defaultChecked={v ? v.code === 'on' : settings.code} />
          <span>
            <strong>كود التسليم</strong>
            <span className="muted">الطيار ميقدرش يسجّل إن الأوردر اتسلّم غير بكود من 4 أرقام مع العميل. العميل بيشوفه في لينك المتابعة، والمحل بيشوفه في الأوردر.</span>
          </span>
        </label>
      )}
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

const AUTO_LOGOUT_WHO = [
  ['shop', 'تطبيق المحل'],
  ['courier', 'تطبيق الطيار'],
  ['admin', 'الإدارة (التطبيق واللوحة)'],
] as const;

export function AutoLogoutForm({ saved }: { saved: AutoLogout }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAutoLogout, {});
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([saved, v])}>
      {AUTO_LOGOUT_WHO.map(([name, label]) => (
        <label className="check-row" key={name}>
          <input type="checkbox" name={name} defaultChecked={v ? v[name] === 'on' : saved[name]} />
          <span>
            <strong>{label}</strong>
          </span>
        </label>
      ))}
      <NumberField name="idle" label="مدة من غير استخدام" unit="دقيقة" value={v?.idle ?? saved.idleMin} min={5} max={720} step={1} />
      <NumberField name="from" label="من الساعة" unit="0 لـ 23" value={v?.from ?? saved.from} min={0} max={23} step={1} />
      <NumberField name="to" label="لحد الساعة" unit="0 لـ 23" value={v?.to ?? saved.to} min={0} max={23} step={1} />
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ الخروج التلقائي'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export type Delivery = { auto: boolean; fixed: number; full: number; span: number; min: number; restaurant: number; range: number; lateCut: number; lateMin: number };

/** What a delivery costs, and which orders one courier may carry together. */
export function DeliveryForm({ delivery }: { delivery: Delivery }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveDeliveryRules, {});
  const v = state.values;
  return (
    <form action={action} className="record-form record-form-wrap" key={JSON.stringify([delivery, v])}>
      <label className="check-row">
        <input type="checkbox" name="byDistance" defaultChecked={v ? v.byDistance === 'on' : delivery.auto} />
        <span>
          <strong>التوصيل بالمسافة</strong>
          <span className="muted">
            سعر المشوار الطويل بيتقسم على طوله، وكل أوردر بياخد نصيبه حسب المسافة من المحل للعميل (خط مستقيم). لو مقفول، أو العنوان مش معروف على الخريطة، التوصيل بالسعر
            الثابت.
          </span>
        </span>
      </label>
      <NumberField name="fixed" label="السعر الثابت" unit="جنيه" value={v?.fixed ?? delivery.fixed} min={0} max={10000} step={1} />
      <NumberField name="full" label="سعر المشوار الطويل" unit="جنيه" value={v?.full ?? delivery.full} min={1} max={10000} step={1} />
      <NumberField name="span" label="طول المشوار الطويل" unit="كم" value={v?.span ?? delivery.span / 1000} min={0.5} max={50} step={0.05} />
      <NumberField name="min" label="الحد الأدنى (0 = من غير)" unit="جنيه" value={v?.min ?? delivery.min} min={0} max={10000} step={1} />
      <NumberField name="restaurant" label="سعر توصيل المطعم (0 = زي الباقي)" unit="جنيه" value={v?.restaurant ?? delivery.restaurant} min={0} max={10000} step={1} />
      <NumberField name="lateCut" label="خصم تأخير المطعم من دليفري الأوردر (0 = من غير)" unit="%" value={v?.lateCut ?? delivery.lateCut} min={0} max={100} step={1} />
      <NumberField name="lateMin" label="أوردر المطعم: وقت الطيار من غير انتظار الأكل لو عدّى كام دقيقة (0 = من غير خصم)" unit="دقيقة" value={v?.lateMin ?? delivery.lateMin} min={0} max={240} step={1} />
      <NumberField name="range" label="أبعد مسافة بين عملاء الطلعة (0 = من غير حد)" unit="كم" value={v?.range ?? delivery.range / 1000} min={0} max={50} step={0.1} />
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ التوصيل'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DeliverySlaForm({ minutes }: { minutes: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveDeliverySla, {});
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([minutes, v])}>
      <NumberField name="sla" label="المهلة" unit="دقيقة" value={v?.sla ?? minutes} min={5} max={240} step={1} />
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ المهلة'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export type Automations = { auto: boolean; offer: number; accept: number; pickup: number; delivery: number; summary: boolean };

export function AutomationsForm({ automations }: { automations: Automations }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAutomations, {});
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([automations, v])}>
      <label className="check-row">
        <input type="checkbox" name="auto" defaultChecked={v ? v.auto === 'on' : automations.auto} />
        <span>
          <strong>الأوردر لأقرب طيار فاضي</strong>
          <span className="muted">
            بيتعرض على أقرب طيار لوحده، ولو ما قبلش بيروح للي بعده، لحد 3 طيارين، وبعدهم لكل القريبين. لو مقفول، بيوصل لكل القريبين من الأول.
          </span>
        </span>
      </label>
      <label className="check-row">
        <input type="checkbox" name="summary" defaultChecked={v ? v.summary === 'on' : automations.summary} />
        <span>
          <strong>ملخص اليوم للمحلات</strong>
          <span className="muted">إشعار لصاحب المحل الساعة 11 بالليل: اتسلّم كام، واتلغى كام، وفلوس التوصيل والطلبات. اليوم اللي من غير أوردرات مابيتبعتش فيه حاجة.</span>
        </span>
      </label>
      <NumberField name="offer" label="وقت كل طيار" unit="ثانية" value={v?.offer ?? automations.offer} min={20} max={60} step={5} />
      <NumberField name="accept" label="متأخر لو محدش قبله بعد" unit="دقيقة" value={v?.accept ?? automations.accept} min={5} max={240} step={1} />
      <NumberField name="pickup" label="متأخر لو ما استلمش بعد" unit="دقيقة" value={v?.pickup ?? automations.pickup} min={5} max={240} step={1} />
      <NumberField name="delivery" label="متأخر لو ما وصلش بعد" unit="دقيقة" value={v?.delivery ?? automations.delivery} min={5} max={240} step={1} />
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'احفظ'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** The Gmail address new admins are mailed from. The password is write-only: it never comes back. */
export function MailForm({ mail }: { mail: { name: string; email: string } }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveMail, {});
  const [tried, setTried] = useState<ActionState>({});
  const [busy, start] = useTransition();
  const id = useId();
  const saved = !!mail.email;
  const v = state.values;
  return (
    <form action={action} className="login-form" key={JSON.stringify([mail, v])}>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-name`}>
          اسم المرسل
        </label>
        <input id={`${id}-name`} name="name" type="text" required maxLength={60} defaultValue={v?.name ?? (mail.name || 'مشاوير')} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-email`}>
          إيميل Gmail
        </label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="off" dir="ltr" defaultValue={v?.email ?? mail.email} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-password`}>
          {saved ? 'App Password (سيبها فاضية عشان تفضل زي ما هي)' : 'App Password (16 حرف)'}
        </label>
        <input id={`${id}-password`} name="password" type="password" required={!saved} maxLength={32} autoComplete="new-password" dir="ltr" />
      </div>
      <Feedback state={state} />
      <button className="btn btn-primary" disabled={pending}>
        {pending ? 'بيحفظ…' : 'احفظ ميل الإرسال'}
      </button>
      {saved && (
        <>
          <Feedback state={tried} />
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => start(async () => setTried(await testMail()))}>
            {busy ? 'ثانية…' : 'ابعت ميل تجربة'}
          </button>
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => start(async () => setTried(await clearMail()))}>
            شيل ميل الإرسال
          </button>
        </>
      )}
    </form>
  );
}

/** Starts or stops the launch campaign, after asking once more. */
export function LaunchCampaign({ on }: { on: boolean }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <div className="form-submit">
        <button type="button" className={on ? 'btn btn-quiet' : 'btn btn-primary'} onClick={() => setAsking(true)}>
          {on ? 'وقّف الحملة' : 'فعّل حملة الانطلاق'}
        </button>
      </div>
    );
  return (
    <div>
      <p>
        {on
          ? 'من دلوقتي كل الطيارين هيدفعوا رسوم الوردية، حتى اللي في الأسبوعين المجانيين. لو فعّلتها تاني، اللي فاضله أيام يكمّلها.'
          : 'أي طيار توافق عليه من دلوقتي ياخد أول 14 يوم من غير رسوم. اللي وافقت عليهم قبل كده مالهمش.'}
      </p>
      {error && (
        <p role="alert" className="form-msg form-msg-bad">
          {error}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const { error: e } = await setLaunchCampaign(!on);
              setError(e ?? '');
              if (!e) setAsking(false);
            })
          }
        >
          {pending ? 'بيحفظ…' : on ? 'أيوه، وقّفها' : 'أيوه، فعّلها'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => { setAsking(false); setError(''); }}>
          لأ
        </button>
      </div>
    </div>
  );
}
