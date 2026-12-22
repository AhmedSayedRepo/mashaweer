'use client';

import { useActionState } from 'react';
import { sendPasswordLink, type ActionState } from '../actions';

export function ForgotForm({ expired }: { expired: boolean }) {
  const first: ActionState = expired ? { error: 'اللينك ده خلص، أو اتفتح من متصفح تاني. اطلب واحد جديد وافتحه من هنا.' } : {};
  const [state, action, pending] = useActionState<ActionState, FormData>(sendPasswordLink, first);
  return (
    <form action={action} className="login-form">
      <h1>نسيت كلمة السر</h1>
      <p className="muted">اكتب إيميل الأدمن، وهيوصلك لينك تختار منه كلمة سر جديدة.</p>
      <div className="field">
        <label className="field-label" htmlFor="email">
          الإيميل
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" dir="ltr" />
      </div>
      {state.error && <p role="alert" className="form-msg form-msg-bad">{state.error}</p>}
      {state.ok && <p role="status" className="form-msg form-msg-ok">{state.ok}</p>}
      <button className="btn btn-primary btn-block btn-lg" disabled={pending}>
        {pending ? 'بيبعت…' : 'ابعت اللينك'}
      </button>
    </form>
  );
}
