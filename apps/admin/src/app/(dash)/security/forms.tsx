'use client';

import { useActionState, useId, useState, useTransition } from 'react';
import { confirmFactor, enterCode, removeFactor, signOut, startFactor, type ActionState, type NewFactor } from '../../actions';

function CodeField({ label }: { label: string }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required dir="ltr" />
    </div>
  );
}

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p role="alert" className="form-msg form-msg-bad">{state.error}</p>;
  if (state.ok) return <p role="status" className="form-msg form-msg-ok">{state.ok}</p>;
  return null;
}

/** Shown instead of the dashboard after the password, when two-step sign-in is on. */
export function CodeScreen() {
  const [state, action, pending] = useActionState<ActionState, FormData>(enterCode, {});
  return (
    <main className="center-screen">
      <div className="sign-plaque sign-plaque-lg">
        <span className="sign-word">مشاوير</span>
      </div>
      <form action={action} className="login-form">
        <h1>كود الدخول</h1>
        <p className="muted">افتح تطبيق الأكواد على موبايلك واكتب الـ 6 أرقام اللي قدام Mashaweer.</p>
        <CodeField label="الكود" />
        <Message state={state} />
        <button className="btn btn-primary btn-block btn-lg" disabled={pending}>
          {pending ? 'بيتأكد…' : 'دخول'}
        </button>
      </form>
      <form action={signOut}>
        <button className="btn btn-quiet">خروج</button>
      </form>
    </main>
  );
}

export function AddFactor({ first }: { first: boolean }) {
  const [factor, setFactor] = useState<NewFactor | null>(null);
  const [starting, start] = useTransition();
  if (factor?.id) return <ConfirmFactor factor={factor} />;
  return (
    <>
      <button className="btn btn-primary" disabled={starting} onClick={() => start(async () => setFactor(await startFactor()))}>
        {first ? 'شغّل الدخول بخطوتين' : 'ضيف موبايل تاني'}
      </button>
      {factor?.error && <Message state={factor} />}
    </>
  );
}

function ConfirmFactor({ factor }: { factor: NewFactor }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(confirmFactor.bind(null, factor.id!), {});
  if (state.ok) return <Message state={state} />;
  return (
    <form action={action} className="factor-setup">
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made for this one screen */}
      <img src={factor.qr} alt="كود QR لتطبيق الأكواد" width={200} height={200} />
      <div>
        <p>1. نزّل Google Authenticator على موبايلك، ودوس على + وصوّر الكود ده.</p>
        <p className="muted">
          لو مش عارف تصوّره، اكتب ده في التطبيق: <bdi dir="ltr" className="num factor-secret">{factor.secret}</bdi>
        </p>
        <p>2. اكتب الـ 6 أرقام اللي ظهرت في التطبيق.</p>
        <CodeField label="الكود" />
        <Message state={state} />
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'بيتأكد…' : 'تأكيد'}
        </button>
      </div>
    </form>
  );
}

export function RemoveFactor({ id, last }: { id: string; last: boolean }) {
  const [asking, setAsking] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(removeFactor.bind(null, id), {});
  if (!asking) return <button className="btn btn-quiet btn-sm" onClick={() => setAsking(true)}>شيله</button>;
  return (
    <form action={action} className="assign-form">
      <span>{last ? 'الدخول هيبقى بكلمة السر بس. متأكد؟' : 'متأكد؟'}</span>
      <button className="btn btn-quiet btn-sm" disabled={pending}>أيوه، شيله</button>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => setAsking(false)}>لا</button>
      <Message state={state} />
    </form>
  );
}
