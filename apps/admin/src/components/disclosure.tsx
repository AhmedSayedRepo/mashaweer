'use client';

import { useId, useState, type ReactNode } from 'react';

/**
 * A table row whose action opens a form in a full-width row right under it.
 * Server-rendered cells and panel are passed in as props, so only the open/closed state lives on the client.
 */
export function ExpandableRow({
  cells,
  actions,
  label,
  panel,
  colSpan,
}: {
  cells: ReactNode;
  actions?: ReactNode;
  label?: string;
  panel?: ReactNode;
  colSpan: number;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <tr className={open ? 'is-open' : undefined}>
        {cells}
        <td className="cell-actions" data-label="">
          <div className="actions">
            {panel && label && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((o) => !o)}
              >
                {open ? 'إلغاء' : label}
              </button>
            )}
            {actions}
          </div>
        </td>
      </tr>
      {open && (
        <tr className="panel-row" id={id}>
          <td colSpan={colSpan}>{panel}</td>
        </tr>
      )}
    </>
  );
}

/** The same idea for list items on the Today page. */
export function InlineDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="inline-disclosure">
      <button
        type="button"
        className={open ? 'btn btn-quiet btn-sm' : 'btn btn-primary btn-sm'}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'إلغاء' : label}
      </button>
      {open && (
        <div id={id} className="inline-panel">
          {children}
        </div>
      )}
    </div>
  );
}
