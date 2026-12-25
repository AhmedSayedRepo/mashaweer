import { SLA_COLORS, SLA_COLORS_NIGHT, SLA_STATE_AR, slaCounts, slaMinutes, slaView, type Sla, type SlaState } from '@mashaweer/shared';
import type { CSSProperties } from 'react';

/** Where an order stands against its shop's delivery time. */
export function orderSla(order: { requested_at: string; shops: { sla_minutes: number | null } | null }, standard: number, now: number): Sla {
  return slaView(order.requested_at, slaMinutes(order.shops?.sla_minutes, standard), now);
}

/** The colours of a state, for the styles in globals.css. */
export function slaStyle(sla: Sla): CSSProperties {
  const c = SLA_COLORS[sla.state];
  const night = SLA_COLORS_NIGHT[sla.state];
  return { '--sla-day': c.ink, '--sla-night': night.ink, '--sla-from': c.bar[0], '--sla-to': c.bar[1], '--sla-tint': c.tint, '--sla-clear': c.clear } as CSSProperties;
}

export function SlaLine({ sla }: { sla: Sla }) {
  return (
    <div className="sla">
      <div className="sla-track" aria-hidden="true">
        <span style={{ width: `${Math.max(3, Math.round(sla.used * 100))}%` }} />
      </div>
      <strong>{sla.text}</strong>
      <span className="muted">{sla.of}</span>
    </div>
  );
}

const STATES: SlaState[] = ['late', 'near', 'ok'];

export function SlaSummary({ views }: { views: Sla[] }) {
  const n = slaCounts(views);
  return (
    <ul className="sla-summary">
      {STATES.map((state) => (
        <li key={state} style={{ '--sla-day': SLA_COLORS[state].ink, '--sla-night': SLA_COLORS_NIGHT[state].ink } as CSSProperties}>
          <strong className="num">{n[state]}</strong> {SLA_STATE_AR[state]}
        </li>
      ))}
    </ul>
  );
}
