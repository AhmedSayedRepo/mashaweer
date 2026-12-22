'use client';

import { cairoToday, nextSubscriptionStart } from '@mashaweer/shared';
import { useActionState, useId, useState } from 'react';
import { formatDate } from '@/lib/format';
import { assignOrder, closeOrder, reassignOrder, recordDayPass, recordSubscription, type ActionState } from './actions';

const METHODS = [
  ['cash', 'كاش'],
  ['vodafone_cash', 'فودافون كاش'],
  ['instapay', 'InstaPay'],
] as const;

function MethodPicker({ value = 'cash' }: { value?: string }) {
  return (
    <fieldset className="field segmented">
      <legend className="field-label">طريقة الدفع</legend>
      <div className="segmented-options">
        {METHODS.map(([v, label]) => (
          <label key={v}>
            <input type="radio" name="method" value={v} defaultChecked={v === value} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AmountField({ value, step }: { value: string | number; step: number }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        المبلغ
      </label>
      <div className="input-affix">
        <input id={id} name="amount" type="number" inputMode="numeric" min={0} step={step} defaultValue={value} required />
        <span aria-hidden="true">ج.م</span>
      </div>
    </div>
  );
}

export function Feedback({ state }: { state: ActionState }) {
  if (state.error)
    return (
      <p role="alert" className="form-msg form-msg-bad">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="form-msg form-msg-ok">
        {state.ok}
      </p>
    );
  return null;
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Days covered, counting both the first and the last day. */
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

/** A month is 30 days counting the first day: 21 Dec -> 19 Jan. */
const MONTH_DAYS = 29;

/** `endsOn` is the last day the shop paid for: a renewal starts the day after it. */
export function SubscriptionForm({ shopId, shopName, endsOn }: { shopId: string; shopName: string; endsOn?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordSubscription, {});
  const start = nextSubscriptionStart(endsOn, cairoToday());
  const v = state.values;
  return (
    <SubscriptionFields
      key={JSON.stringify(state)}
      action={action}
      pending={pending}
      state={state}
      shopId={shopId}
      shopName={shopName}
      initial={{
        amount: v?.amount ?? '2500',
        starts: v?.starts_on ?? start,
        ends: v?.ends_on ?? addDays(start, MONTH_DAYS),
        method: v?.method,
      }}
    />
  );
}

function SubscriptionFields({
  action,
  pending,
  state,
  shopId,
  shopName,
  initial,
}: {
  action: (form: FormData) => void;
  pending: boolean;
  state: ActionState;
  shopId: string;
  shopName: string;
  initial: { amount: string; starts: string; ends: string; method?: string };
}) {
  const [starts, setStarts] = useState(initial.starts);
  const [ends, setEnds] = useState(initial.ends);
  const [endsTouched, setEndsTouched] = useState(initial.ends !== addDays(initial.starts, MONTH_DAYS));
  const startsId = useId();
  const endsId = useId();
  return (
    <form action={action} className="record-form" aria-label={`اشتراك ${shopName}`}>
      <input type="hidden" name="shop_id" value={shopId} />
      <AmountField value={initial.amount} step={50} />
      <div className="field">
        <label className="field-label" htmlFor={startsId}>
          من
        </label>
        <input
          id={startsId}
          name="starts_on"
          type="date"
          required
          value={starts}
          onChange={(e) => {
            setStarts(e.target.value);
            if (!endsTouched && e.target.value) setEnds(addDays(e.target.value, MONTH_DAYS));
          }}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={endsId}>
          لحد (آخر يوم شغّال)
        </label>
        <input
          id={endsId}
          name="ends_on"
          type="date"
          required
          min={starts || undefined}
          value={ends}
          onChange={(e) => {
            setEnds(e.target.value);
            setEndsTouched(true);
          }}
        />
      </div>
      <MethodPicker value={initial.method} />
      <p className="form-echo" aria-live="polite">
        {starts && ends ? (
          ends < starts ? (
            <span className="form-msg-bad">تاريخ النهاية قبل البداية.</span>
          ) : (
            <>
              الاشتراك من <strong>{formatDate(starts)}</strong> لحد <strong>{formatDate(ends)}</strong> (
              {daysBetween(starts, ends)} يوم)
            </>
          )
        ) : (
          'اختار تاريخ البداية والنهاية.'
        )}
      </p>
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيتسجّل…' : 'سجّل الاشتراك'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function DayPassForm({ courierId, courierName }: { courierId: string; courierName: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordDayPass, {});
  return (
    <form action={action} className="record-form record-form-compact" aria-label={`رسوم النهارده: ${courierName}`}>
      <input type="hidden" name="courier_id" value={courierId} />
      <AmountField value={50} step={5} />
      <MethodPicker />
      <div className="form-submit">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيتسجّل…' : 'سجّل الرسوم'}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export type CourierOption = { id: string; label: string; hint?: string };

/**
 * Picks a courier for an order nobody accepted, or with `from`, moves it from that courier to
 * another one. Options come sorted, best first.
 */
export function AssignForm({ orderId, options: all, from }: { orderId: string; options: CourierOption[]; from?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    from ? reassignOrder.bind(null, orderId, from) : assignOrder.bind(null, orderId),
    {},
  );
  const options = all.filter((o) => o.id !== from);
  const id = useId();
  if (!options.length) return <p className="muted assign-empty">مفيش طيارين مفعّلين تديهم الأوردر.</p>;
  return (
    <form action={action} className="assign-form">
      <label className="sr-only" htmlFor={id}>
        الطيار
      </label>
      <select id={id} name="courier_id" defaultValue={options[0]!.id} disabled={pending}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.hint ? `${o.label} · ${o.hint}` : o.label}
          </option>
        ))}
      </select>
      <button className="btn btn-primary btn-sm" disabled={pending}>
        {pending ? 'بيتسجّل…' : from ? 'حوّله له' : 'اديله الأوردر'}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** For an order that is with a courier: record that it arrived (after pick-up), or cancel it. */
export function CloseOrderForm({ orderId, pickedUp }: { orderId: string; pickedUp: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(closeOrder.bind(null, orderId), {});
  return (
    <form action={action} className="assign-form">
      {pickedUp && (
        <button className="btn btn-quiet btn-sm" name="how" value="done" disabled={pending}>
          اتأكدت إنه اتسلّم
        </button>
      )}
      <button className="btn btn-quiet btn-sm" name="how" value="cancel" disabled={pending}>
        الغي الأوردر
      </button>
      <Feedback state={state} />
    </form>
  );
}
