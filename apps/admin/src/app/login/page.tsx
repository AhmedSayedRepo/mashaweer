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
        <span className="login-glyph" aria-hidden="true" />
        <div className="login-name">
          <span className="login-word">مشاوير</span>
          <span className="login-plate">لوحة الإدارة</span>
        </div>
        <p className="login-line">وافق على المحلات والطيارين وسجّل الاشتراكات ورسوم اليوم.</p>
        <div className="login-zone">
          <span className="zone-sign">حدائق الأهرام</span>
          <span>أول منطقة شغّالين فيها</span>
        </div>
      </section>
      <div className="login-side">
        <form action={action} className="login-form login-card">
          <h1>دخول لوحة الإدارة</h1>
          <div className="field">
            <label className="field-label" htmlFor="email">
              الإيميل
            </label>
            <input id="email" name="email" type="email" required autoComplete="email" dir="ltr" placeholder="name@example.com" />
          </div>
          <div className="field login-password">
            <label className="field-label" htmlFor="password">
              كلمة السر
            </label>
            <PasswordInput id="password" name="password" required autoComplete="current-password" />
            {/* After the box, so Tab goes from the email straight to the password. */}
            <Link className="login-forgot" href="/forgot">
              نسيت كلمة السر؟
            </Link>
          </div>
          {state.error && (
            <p role="alert" className="form-msg form-msg-bad">
              {state.error}
            </p>
          )}
          <button className="btn btn-primary btn-block btn-lg" disabled={pending}>
            {pending ? 'بيدخل…' : 'دخول'}
          </button>
          <p className="login-note">الدخول لحسابات الأدمن بس.</p>
        </form>
      </div>
    </main>
  );
}
