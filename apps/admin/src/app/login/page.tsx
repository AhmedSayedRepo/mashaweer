'use client';

import { useActionState } from 'react';
import { signIn, type ActionState } from '../actions';

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, {});
  return (
    <main className="login">
      <div className="sign-plaque sign-plaque-lg">
        <span className="sign-word">مشاوير</span>
        <span className="sign-sub">لوحة الإدارة</span>
      </div>
      <form action={action} className="panel login-form">
        <h1>تسجيل الدخول</h1>
        <div className="field">
          <label className="field-label" htmlFor="email">
            الإيميل
          </label>
          <input id="email" name="email" type="email" required autoComplete="email" dir="ltr" />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password">
            كلمة السر
          </label>
          <input id="password" name="password" type="password" required autoComplete="current-password" dir="ltr" />
        </div>
        {state.error && (
          <p role="alert" className="form-msg form-msg-bad">
            {state.error}
          </p>
        )}
        <button className="btn btn-primary btn-block" disabled={pending}>
          {pending ? 'بيدخل…' : 'دخول'}
        </button>
      </form>
    </main>
  );
}
