'use client';

import { CircleStop } from 'lucide-react';
import { useState, useTransition } from 'react';
import { endShift } from '@/app/actions';

/** Ends a courier's shift for them, after asking once more. */
export function EndShift({ courierId }: { courierId: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <div className="end-shift">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setAsking(true)}>
          <CircleStop aria-hidden="true" size={16} />
          إنهاء الوردية
        </button>
      </div>
    );
  return (
    <div className="end-shift">
      <p>لو معاه فلوس لمحل، هتفضل مكتوبة عليه لحد ما المحل يأكّد إنه استلمها.</p>
      {error && (
        <p role="alert" className="form-msg form-msg-bad">
          {error}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const { error: e } = await endShift(courierId);
              setError(e ?? '');
            })
          }
        >
          {pending ? 'بننهيها…' : 'أيوه، أنهي الوردية'}
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setAsking(false); setError(''); }}>
          لأ
        </button>
      </div>
    </div>
  );
}
