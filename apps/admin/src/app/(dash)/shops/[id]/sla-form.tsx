'use client';

import { useActionState, useId } from 'react';
import { saveShopSla, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

export function ShopSlaForm({ shop, own, standard }: { shop: string; own: number | null; standard: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveShopSla, {});
  const id = useId();
  const v = state.values;
  return (
    <form action={action} className="record-form" key={JSON.stringify([own, standard, v])}>
      <input type="hidden" name="shop" value={shop} />
      <div className="field">
        <label className="field-label" htmlFor={id}>
          مهلة للمحل ده
        </label>
        <div className="input-affix">
          <input id={id} name="sla" type="number" inputMode="numeric" min={5} max={240} step={1} defaultValue={v?.sla ?? own ?? ''} placeholder={String(standard)} />
          <span aria-hidden="true">دقيقة</span>
        </div>
      </div>
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيحفظ…' : 'حفظ المهلة'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
