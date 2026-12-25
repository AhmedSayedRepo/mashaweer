'use client';

import { useActionState, useState, useTransition } from 'react';
import { PasswordInput } from '@/components/password-input';
import { addAdmin, removeAdmin, type ActionState } from '../../actions';

export function AddAdmin() {
  const [state, action, pending] = useActionState<ActionState, FormData>(addAdmin, {});
  return (
    <form action={action} className="login-form">
      <div className="field">
        <label className="field-label" htmlFor="admin-name">
          الاسم
        </label>
        <input id="admin-name" name="name" type="text" required maxLength={80} defaultValue={state.values?.name} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="admin-email">
          الإيميل
        </label>
        <input id="admin-email" name="email" type="email" required autoComplete="off" dir="ltr" defaultValue={state.values?.email} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="admin-password">
          كلمة سر مؤقتة (8 حروف أو أكتر)
        </label>
        <PasswordInput id="admin-password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </div>
      {state.error && <p role="alert" className="form-msg form-msg-bad">{state.error}</p>}
      {state.ok && <p role="status" className="form-msg form-msg-ok">{state.ok}</p>}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? 'بيضيف…' : 'ضيف الأدمن'}
      </button>
    </form>
  );
}

export function RemoveAdmin({ id, name }: { id: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <button type="button" className="btn btn-quiet btn-sm" aria-label={`شيل ${name}`} onClick={() => setAsking(true)}>
        شيله
      </button>
    );
  return (
    <span className="confirm-delete">
      {error && (
        <span role="alert" className="form-msg-bad">
          {error}
        </span>
      )}
      <span>مش هيقدر يدخل الإدارة تاني.</span>
      <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => setError((await removeAdmin(id)).error ?? ''))}>
        {pending ? 'بيشيل…' : 'أيوه، شيله'}
      </button>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setAsking(false); setError(''); }}>
        لأ
      </button>
    </span>
  );
}
