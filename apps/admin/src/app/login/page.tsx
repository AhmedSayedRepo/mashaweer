'use client';

import { useActionState } from 'react';
import { signIn, type ActionState } from '../actions';

export default function LoginPage() {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, {});
  return (
    <form action={action} className="login">
      <h1>مشاوير - الإدارة</h1>
      <input name="email" type="email" placeholder="الإيميل" required autoComplete="email" dir="ltr" />
      <input name="password" type="password" placeholder="كلمة السر" required autoComplete="current-password" dir="ltr" />
      {state.error && <p className="error">{state.error}</p>}
      <button disabled={pending}>{pending ? '...' : 'دخول'}</button>
    </form>
  );
}
