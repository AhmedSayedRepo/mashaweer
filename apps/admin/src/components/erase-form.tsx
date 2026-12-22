'use client';

import { Trash2 } from 'lucide-react';
import { useActionState, useId } from 'react';
import { eraseUser, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

/** Erases an account for good, so the admin types a word instead of only pressing. */
export function EraseForm({ userId, name }: { userId: string; name: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(eraseUser.bind(null, userId), {});
  const id = useId();
  return (
    <details className="erase">
      <summary className="btn btn-danger">
        <Trash2 aria-hidden="true" size={18} />
        امسح الحساب نهائيًا
      </summary>
      <form action={action} className="ticket-form">
        <p>
          هيتمسح اسم ورقم وصور <strong>{name}</strong> وعملاءه، ومش هيقدر يدخل تاني. الأوردرات والمدفوعات بتفضل أرقام في التقارير. المسح مبيرجعش.
        </p>
        <label className="field-label" htmlFor={id}>
          اكتب كلمة «امسح» للتأكيد
        </label>
        <input id={id} name="confirm" type="text" autoComplete="off" required />
        <Feedback state={state} />
        <div className="actions">
          <button className="btn btn-danger btn-sm" disabled={pending}>
            {pending ? 'بيمسح…' : 'امسح الحساب'}
          </button>
        </div>
      </form>
    </details>
  );
}
