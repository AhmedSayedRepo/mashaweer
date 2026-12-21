'use client';

import { cairoToday } from '@mashaweer/shared';
import { useActionState } from 'react';
import { recordDayPass, recordSubscription, type ActionState } from './actions';

const METHODS = [
  ['cash', 'كاش'],
  ['vodafone_cash', 'فودافون كاش'],
  ['instapay', 'InstaPay'],
] as const;

function MethodSelect({ value = 'cash' }: { value?: string }) {
  return (
    <select name="method" defaultValue={value}>
      {METHODS.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function SubscriptionForm({ shopId }: { shopId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordSubscription, {});
  const today = cairoToday();
  const v = state.values;
  return (
    <form action={action} className="inline" key={JSON.stringify(state)}>
      <input type="hidden" name="shop_id" value={shopId} />
      <input name="amount" type="number" min={0} step="50" defaultValue={v?.amount ?? 2500} style={{ width: 90 }} aria-label="المبلغ" />
      <input name="starts_on" type="date" defaultValue={v?.starts_on ?? today} aria-label="من" />
      <input name="ends_on" type="date" defaultValue={v?.ends_on ?? addDays(today, 29)} aria-label="لحد" />
      <MethodSelect value={v?.method} />
      <button disabled={pending}>سجّل اشتراك</button>
      {state.error && <span className="error">{state.error}</span>}
      {state.ok && <span className="ok">{state.ok}</span>}
    </form>
  );
}

export function DayPassForm({ courierId }: { courierId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordDayPass, {});
  return (
    <form action={action} className="inline">
      <input type="hidden" name="courier_id" value={courierId} />
      <input name="amount" type="number" min={0} step="5" defaultValue={50} style={{ width: 70 }} aria-label="المبلغ" />
      <MethodSelect />
      <button disabled={pending}>سجّل رسوم النهارده</button>
      {state.error && <span className="error">{state.error}</span>}
      {state.ok && <span className="ok">{state.ok}</span>}
    </form>
  );
}
