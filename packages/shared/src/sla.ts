import { durationAr } from './eta';
import { tr } from './i18n';

/** The standard time for an order, until the admin changes it. From the shop asking until delivery. */
export const DEFAULT_SLA_MINUTES = 45;
/** An order with this much time left, or less, is shown as about to be late. */
export const SLA_NEAR_MINUTES = 10;

export type SlaState = 'late' | 'near' | 'ok';

export const SLA_STATE_AR: Record<SlaState, string> = { late: tr('متأخر'), near: tr('قرّب'), ok: tr('في الميعاد') };

/** `ink` is for lettering, `bar` a gradient from the start to the end, `tint` washes the card from its start side. */
export const SLA_COLORS: Record<SlaState, { ink: string; bar: [string, string]; tint: string; clear: string }> = {
  late: { ink: '#B02A30', bar: ['#E5484D', '#FF9A7B'], tint: 'rgba(255, 122, 107, 0.26)', clear: 'rgba(255, 122, 107, 0)' },
  near: { ink: '#8A5200', bar: ['#F09A1A', '#FFD27A'], tint: 'rgba(255, 181, 71, 0.24)', clear: 'rgba(255, 181, 71, 0)' },
  ok: { ink: '#0C6B5B', bar: ['#149C86', '#6FE0C2'], tint: 'rgba(47, 195, 163, 0.17)', clear: 'rgba(47, 195, 163, 0)' },
};

/** The same on the night glass: light lettering, a deeper wash. */
export const SLA_COLORS_NIGHT: typeof SLA_COLORS = {
  late: { ...SLA_COLORS.late, ink: '#FFA39B', tint: 'rgba(255, 107, 107, 0.28)' },
  near: { ...SLA_COLORS.near, ink: '#FFD27A', tint: 'rgba(255, 181, 71, 0.20)' },
  ok: { ...SLA_COLORS.ok, ink: '#86EBD0', tint: 'rgba(63, 224, 190, 0.13)' },
};

/** The shop's own time, or the standard one. `standard` is the value of the `delivery_sla_min` setting. */
export function slaMinutes(own: number | null | undefined, standard: unknown): number {
  const n = Number(standard);
  return own ?? (Number.isFinite(n) && n > 0 ? n : DEFAULT_SLA_MINUTES);
}

export type Sla = {
  state: SlaState;
  /** When the time is over, in milliseconds. */
  deadline: number;
  /** How much of the time is used up, from 0 to 1. */
  used: number;
  /** "متأخر 12 دقيقة" or "فاضل 7 دقايق". */
  text: string;
  /** "57 من 45 دقيقة". */
  of: string;
};

/** Where an order that isn't delivered yet stands against its shop's time. */
export function slaView(requestedAt: string, minutes: number, now: number = Date.now()): Sla {
  const from = Date.parse(requestedAt);
  const deadline = from + minutes * 60_000;
  const left = deadline - now;
  const elapsed = Math.max(0, Math.floor((now - from) / 60_000));
  const over = Math.floor(-left / 60_000);
  const state: SlaState = left <= 0 ? 'late' : left <= SLA_NEAR_MINUTES * 60_000 ? 'near' : 'ok';
  return {
    state,
    deadline,
    used: Math.min(1, Math.max(0, (now - from) / (minutes * 60_000))),
    text: state !== 'late' ? tr('فاضل {0}', durationAr(Math.ceil(left / 60_000))) : over < 1 ? tr('المهلة خلصت') : tr('متأخر {0}', durationAr(over)),
    of: tr('{0} من {1} دقيقة', elapsed, minutes),
  };
}

/** The most urgent first: the earliest deadline, so the latest orders are on top. */
export function byDeadline<T>(orders: T[], sla: (order: T) => Pick<Sla, 'deadline'>): T[] {
  return [...orders].sort((a, b) => sla(a).deadline - sla(b).deadline);
}

/** How many orders are late, nearly late and on time. */
export function slaCounts(views: Pick<Sla, 'state'>[]): Record<SlaState, number> {
  const n: Record<SlaState, number> = { late: 0, near: 0, ok: 0 };
  for (const v of views) n[v.state] += 1;
  return n;
}
