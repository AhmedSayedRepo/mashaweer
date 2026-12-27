'use client';

import { toLocalEgyptPhone } from '@mashaweer/shared';
import { useActionState, useId } from 'react';
import { ownShop, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

type Row = { shop_id: string; shop_name: string; phone: string; joined: boolean };

/** The super admin's own place in a shop: add their shop-app number, or take it off. */
export function OwnShopForm({ shop, row }: { shop: string; row: Row | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(ownShop, {});
  const id = useId();
  const here = row?.shop_id === shop;
  return (
    <form action={action} className="record-form" key={JSON.stringify([row, state.values])}>
      <input type="hidden" name="shop" value={shop} />
      <input type="hidden" name="do" value={here ? 'leave' : 'join'} />
      {here && row ? (
        <p>
          {row.joined ? 'إنت في المحل ده برقم ' : 'اتضفت. ادخل تطبيق المحل ووافق بالرقم '}
          <bdi dir="ltr">{toLocalEgyptPhone(row.phone)}</bdi>
        </p>
      ) : (
        <div className="field">
          <label className="field-label" htmlFor={id}>
            رقمك في تطبيق المحل
          </label>
          {row && <p className="muted">إنت دلوقتي في «{row.shop_name}»، ولما تضيف نفسك هنا هتخرج منه.</p>}
          <input id={id} name="phone" type="tel" inputMode="tel" dir="ltr" required defaultValue={state.values?.phone ?? (row ? toLocalEgyptPhone(row.phone) : '')} />
        </div>
      )}
      <div className="form-submit">
        <button className={here ? 'btn btn-danger' : 'btn btn-primary'} disabled={pending}>
          {pending ? 'ثانية…' : here ? 'شيل نفسي' : 'ضيف نفسي'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
