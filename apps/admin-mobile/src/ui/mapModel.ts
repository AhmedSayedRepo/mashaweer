import { colors } from '@mashaweer/mobile';
import { minutesAgoAr } from '@mashaweer/shared';
import type { MapCourier } from '../lib/data';

/** Hadayek El Ahram, where Mashaweer starts. */
export const HOME = { lat: 29.976, lng: 31.085 };
/** A position older than this is shown faded: the app may be closed or offline. */
export const STALE_MS = 5 * 60_000;

export type CourierKind = 'busy' | 'free' | 'off';
export const KIND_COLOR: Record<CourierKind, string> = {
  busy: colors.sign,
  free: colors.success,
  off: '#8A9AA1',
};
export const KIND_AR: Record<CourierKind, string> = { busy: 'في أوردر', free: 'متاح', off: 'مش متاح' };
export const ORDER_PIN = { waiting: '#C77700', moving: colors.sign, dropoff: '#B3261E' } as const;

export type MapFocus = { lat: number; lng: number; at: number } | null;

export function courierKind(c: MapCourier, now: number) {
  const kind: CourierKind = c.active_order ? 'busy' : c.is_available ? 'free' : 'off';
  const stale = !c.seen_at || now - new Date(c.seen_at).getTime() > STALE_MS;
  const seen = c.seen_at ? `آخر مكان ${minutesAgoAr(c.seen_at, now)}` : 'لسه مبعتش مكانه';
  return { kind, stale, label: `${KIND_AR[kind]}، ${seen}` };
}
