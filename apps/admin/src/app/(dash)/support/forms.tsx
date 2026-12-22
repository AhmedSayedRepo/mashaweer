'use client';

import { useActionState, useId } from 'react';
import { answerTicket, type ActionState } from '@/app/actions';
import { Feedback } from '@/app/forms';

export function AnswerForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(answerTicket.bind(null, id), {});
  const field = useId();
  return (
    <form action={action} className="ticket-form">
      <label className="field-label" htmlFor={field}>
        الرد
      </label>
      <textarea id={field} name="reply" rows={2} maxLength={2000} defaultValue={state.values?.reply} placeholder="هيظهرله في التطبيق ويوصله إشعار" />
      <Feedback state={state} />
      <div className="actions">
        <button className="btn btn-primary btn-sm" name="close" value="yes" disabled={pending}>
          ابعت واقفل
        </button>
        <button className="btn btn-quiet btn-sm" name="close" value="no" disabled={pending}>
          ابعت وسيبها مفتوحة
        </button>
      </div>
    </form>
  );
}
