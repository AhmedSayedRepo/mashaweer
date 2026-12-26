'use client';

import { useActionState } from 'react';
import { PasswordInput } from '@/components/password-input';
import { setPassword, type ActionState } from '../actions';

export function PasswordForm({ needsCode, needsCurrent }: { needsCode: boolean; needsCurrent: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setPassword, {});
  return (
    <form action={action} className="login-form">
      <h1>كلمة سر جديدة</h1>
      <p className="muted">8 حروف أو أكتر. الأجهزة التانية المفتوحة بالحساب ده هتطلب الدخول من جديد.</p>
      {needsCurrent && (
        <div className="field">
          <label className="field-label" htmlFor="current">
            كلمة السر الحالية
          </label>
          <PasswordInput id="current" name="current" required autoComplete="current-password" />
        </div>
      )}
      <div className="field">
        <label className="field-label" htmlFor="password">
          كلمة السر الجديدة
        </label>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="again">
          اكتبها تاني
        </label>
        <PasswordInput id="again" name="again" required minLength={8} autoComplete="new-password" />
      </div>
      {needsCode && (
        <div className="field">
          <label className="field-label" htmlFor="code">
            الكود من تطبيق الأكواد
          </label>
          <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required dir="ltr" />
        </div>
      )}
      {state.error && <p role="alert" className="form-msg form-msg-bad">{state.error}</p>}
      <button className="btn btn-primary btn-block btn-lg" disabled={pending}>
        {pending ? 'بيحفظ…' : 'احفظ وادخل'}
      </button>
    </form>
  );
}
