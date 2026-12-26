'use client';

import { cairoToday, nextSubscriptionStart, subscriptionPlanAr } from '@mashaweer/shared';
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

/** The usual price of Mashaweer alone. With Relay it is more, and the admin types it. */
const ALONE_EGP = '2500';

/** A month is 30 days counting the first day: 21 Dec -> 19 Jan. */
const MONTH_DAYS = 29;

/** `endsOn` is the last day the shop paid for: a renewal starts the day after it, with the same plan (`withRelay`). */
export function SubscriptionForm({ shopId, shopName, endsOn, withRelay = false }: { shopId: string; shopName: string; endsOn?: string; withRelay?: boolean }) {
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
        amount: v?.amount ?? (withRelay ? '' : ALONE_EGP),
        relay: v ? v.plan === 'relay' : withRelay,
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
  initial: { amount: string; relay: boolean; starts: string; ends: string; method?: string };
}) {
  const [relay, setRelay] = useState(initial.relay);
  const [amount, setAmount] = useState(initial.amount);
  const [starts, setStarts] = useState(initial.starts);
  const [ends, setEnds] = useState(initial.ends);
  const [endsTouched, setEndsTouched] = useState(initial.ends !== addDays(initial.starts, MONTH_DAYS));
  const amountId = useId();
  const startsId = useId();
  const endsId = useId();
  return (
    <form action={action} className="record-form" aria-label={`اشتراك ${shopName}`}>
      <input type="hidden" name="shop_id" value={shopId} />
      <fieldset className="field segmented form-wide">
        <legend className="field-label">الاشتراك</legend>
        <div className="segmented-options">
          {[false, true].map((on) => (
            <label key={String(on)}>
              <input
                type="radio"
                name="plan"
                value={on ? 'relay' : 'alone'}
                checked={relay === on}
                onChange={() => {
                  setRelay(on);
                  // The two have different prices: the usual one is never recorded for the other by mistake.
                  if (on && amount === ALONE_EGP) setAmount('');
                  if (!on && !amount) setAmount(ALONE_EGP);
                }}
              />
              <span>{subscriptionPlanAr(on)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label className="field-label" htmlFor={amountId}>
          المبلغ
        </label>
        <div className="input-affix">
          <input id={amountId} name="amount" type="number" inputMode="numeric" min={0} step={50} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <span aria-hidden="true">ج.م</span>
        </div>
      </div>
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
              {daysBetween(starts, ends)} يوم)، {subscriptionPlanAr(relay)}.
              {relay && starts > cairoToday() ? ' الربط مع Relay هيشتغل من يوم البداية. لو عايزه دلوقتي، خلي البداية النهارده.' : null}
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

export type CourierOption = { id: string; label: string; hint?: string; offShift?: boolean };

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
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = options.find((o) => o.id === picked) ?? options[0];
  const offShift = !!chosen?.offShift;
  if (!options.length) return <p className="muted assign-empty">مفيش طيارين مفعّلين تديهم الأوردر.</p>;
  return (
    <form action={action} className="assign-form">
      <label className="sr-only" htmlFor={id}>
        الطيار
      </label>
      <select id={id} name="courier_id" value={chosen!.id} onChange={(e) => setPicked(e.target.value)} disabled={pending}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.hint ? `${o.label} · ${o.hint}` : o.label}
          </option>
        ))}
      </select>
      <button className="btn btn-primary btn-sm" disabled={pending}>
        {pending ? 'بيتسجّل…' : offShift ? 'اديله برضه' : from ? 'حوّله له' : 'اديله الأوردر'}
      </button>
      {offShift && (
        <p className="assign-warn" role="status">
          الطيار ده مش فاتح وردية دلوقتي، وممكن ما ياخدش باله من الأوردر. كلّمه قبل ما تديهوله.
        </p>
      )}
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
