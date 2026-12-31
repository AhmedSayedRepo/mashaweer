'use client';

import { loginEmailHintAr, toLocalEgyptPhone } from '@mashaweer/shared';
import Link from 'next/link';
import { useActionState, useId, type ReactNode } from 'react';
import { addAccount, saveCourier, saveShop, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

type Zone = { id: string; name: string };
type Start = { id: string; name: string; phone: string; zone: string | null; plate?: string; category?: string; address?: string; email?: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {hint && <p className="muted field-hint">{hint}</p>}
    </div>
  );
}

/** Adds a shop or a courier, or edits the one in `start`. `request` is what someone wrote on the landing page. */
export function AccountForm({ role, zones, start, request }: { role: 'shop' | 'courier'; zones: Zone[]; start?: Start; request?: { name: string; phone: string; area: string; plate?: string; idPhoto?: string | null } }) {
  const save = !start ? addAccount.bind(null, role) : role === 'courier' ? saveCourier.bind(null, start.id) : saveShop.bind(null, start.id);
  const [state, action, pending] = useActionState<ActionState, FormData>(save, {});
  const v = state.values;
  const courier = role === 'courier';
  const back = start ? `/${role}s/${start.id}` : `/${role}s`;
  return (
    <form action={action} className="account-form" key={JSON.stringify(state)}>
      <Field label={courier ? 'اسم الطيار' : 'اسم المحل'}>
        {(id) => <input id={id} name="name" type="text" maxLength={80} required autoComplete="off" defaultValue={v?.name ?? start?.name ?? request?.name} />}
      </Field>
      <Field
        label={courier ? 'رقم الموبايل' : 'موبايل صاحب المحل'}
        hint={start ? 'ده الرقم اللي بيدخل بيه. لو غيّرته هيخرج من التطبيق ويدخل بالرقم الجديد.' : 'هيدخل التطبيق بالرقم ده.'}
      >
        {(id) => (
          <input id={id} name="phone" type="tel" dir="ltr" inputMode="tel" placeholder="01012345678" required autoComplete="off" defaultValue={v?.phone ?? toLocalEgyptPhone(start?.phone ?? request?.phone ?? '')} />
        )}
      </Field>
      {/* Not shown when the email on file could not be read: saving must not take it off. */}
      {(!start || start.email !== undefined) && (
        <Field label="الإيميل (اختياري)" hint={start ? loginEmailHintAr.edit : loginEmailHintAr.add}>
          {(id) => (
            <>
              <input id={id} name="email" type="email" dir="ltr" maxLength={254} autoComplete="off" defaultValue={v?.email ?? start?.email} />
              <input type="hidden" name="emailBefore" value={start?.email ?? ''} />
            </>
          )}
        </Field>
      )}
      {courier ? (
        <Field label="رقم لوحة الموتوسيكل">
          {(id) => <input id={id} name="plate" type="text" maxLength={20} autoComplete="off" defaultValue={v?.plate ?? start?.plate ?? request?.plate} />}
        </Field>
      ) : (
        <Field label="نوع المحل">
          {(id) => <input id={id} name="category" type="text" maxLength={40} placeholder="صيدلية، مطعم، سوبر ماركت" autoComplete="off" defaultValue={v?.category ?? start?.category} />}
        </Field>
      )}
      {!courier && start && (
        <Field label="العنوان" hint="ده الكلام المكتوب بس. مكان المحل على الخريطة بيتحدد من تطبيق المحل.">
          {(id) => <input id={id} name="address" type="text" maxLength={300} autoComplete="off" defaultValue={v?.address ?? start.address} />}
        </Field>
      )}
      <Field label="المنطقة" hint={request?.area ? `كتب في الطلب: ${request.area}` : undefined}>
        {(id) => (
          <select id={id} name="zone" required defaultValue={v?.zone ?? start?.zone ?? (zones.length === 1 ? zones[0]!.id : '')}>
            <option value="">اختار المنطقة</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {!start && (
        <label className="check-row">
          <input type="checkbox" name="approved" defaultChecked={v ? v.approved === 'on' : !(request && courier)} />
          <span>
            <strong>{courier ? 'وافق عليه من دلوقتي' : 'فعّله من دلوقتي'}</strong>
            <span className="muted">
              {courier ? (request?.idPhoto ? 'صورة البطاقة وصلت مع الطلب. راجعها الأول.' : 'لو عايزه يرفع صورة البطاقة الأول، شيل العلامة ووافق بعدها.') : 'لو عايز تراجعه الأول، شيل العلامة وفعّله بعد ما يسجّل.'}
            </span>
          </span>
        </label>
      )}
      <Feedback state={state} />
      <div className="actions actions-start">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : start ? 'احفظ' : courier ? 'ضيف الطيار' : 'ضيف المحل'}
        </button>
        <Link className="btn btn-quiet" href={back}>
          رجوع
        </Link>
      </div>
    </form>
  );
}
