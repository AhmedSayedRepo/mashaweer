'use client';

import { Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { deleteItem } from '@/app/actions';

/** A small delete button that asks once more in its own place. `what` names the thing for a screen reader. */
export function ConfirmDelete({ kind, id, what }: { kind: Parameters<typeof deleteItem>[0]; id: string; what: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <button type="button" className="icon-btn icon-btn-danger" aria-label={`امسح ${what}`} title="امسح" onClick={() => setAsking(true)}>
        <Trash2 aria-hidden="true" size={18} />
      </button>
    );
  return (
    <span className="confirm-delete">
      {error && (
        <span role="alert" className="form-msg-bad">
          {error}
        </span>
      )}
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const { error: e } = await deleteItem(kind, id);
            setError(e ?? '');
          })
        }
      >
        {pending ? 'بيمسح…' : 'أيوه، امسح'}
      </button>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setAsking(false); setError(''); }}>
        لأ
      </button>
    </span>
  );
}
