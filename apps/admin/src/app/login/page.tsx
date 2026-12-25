'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { PasswordInput } from '@/components/password-input';
import { signIn, type ActionState } from '../actions';

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, {});
  return (
    <main className="login">
      <section className="login-hero" aria-label="مشاوير">
        <div className="sign-plaque sign-plaque-xl">
          <span className="sign-word">مشاوير</span>
          <span className="sign-sub">لوحة الإدارة</span>
        </div>
        <p className="login-line">من هنا بتوافق على المحلات والطيارين، وبتسجّل الاشتراكات ورسوم اليوم.</p>
        <div className="login-zone">
          <span className="zone-sign">حدائق الأهرام</span>
          <span>أول منطقة شغّالين فيها</span>
        </div>
      </section>
      <div className="login-side">
        <form action={action} className="login-form">
          <h1>تسجيل الدخول</h1>
          <p className="muted">ادخل بحساب الأدمن.</p>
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
            <PasswordInput id="password" name="password" required autoComplete="current-password" />
          </div>
          {state.error && (
            <p role="alert" className="form-msg form-msg-bad">
              {state.error}
            </p>
          )}
          <button className="btn btn-primary btn-block btn-lg" disabled={pending}>
            {pending ? 'بيدخل…' : 'دخول'}
          </button>
          <Link href="/forgot">نسيت كلمة السر؟</Link>
        </form>
      </div>
    </main>
  );
}
