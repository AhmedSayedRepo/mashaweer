// Pins sit on a light street map in both looks, so they keep the flat palette.
import { color, isSilentCourier, minutesAgoAr } from '@mashaweer/shared';
import type { MapCourier } from '../lib/data';

/** A position older than this is shown faded: the app may be closed or offline. */
export const STALE_MS = 5 * 60_000;

export type CourierKind = 'busy' | 'free' | 'off';
export const KIND_COLOR: Record<CourierKind, string> = {
  busy: color.sign,
  free: color.success,
  off: color.muted,
};
export const KIND_AR: Record<CourierKind, string> = { busy: 'في أوردر', free: 'متاح', off: 'مش متاح' };
export const ORDER_PIN = { shop: color.ink, waiting: color.warning, moving: color.sign } as const;

export type MapFocus = { lat: number; lng: number; at: number } | null;

export function courierKind(c: MapCourier, now: number) {
  const kind: CourierKind = c.active_order ? 'busy' : c.is_available ? 'free' : 'off';
  const stale = !c.seen_at || now - new Date(c.seen_at).getTime() > STALE_MS;
  const seen = c.seen_at ? `آخر مكان ${minutesAgoAr(c.seen_at, now)}` : 'لسه مبعتش مكانه';
  // On shift, and the position stopped arriving. The map only gets approved couriers.
  const silent = isSilentCourier({ status: 'approved', is_available: c.is_available }, c.seen_at, now);
  return { kind, stale, silent, label: `${KIND_AR[kind]}، ${seen}` };
}
