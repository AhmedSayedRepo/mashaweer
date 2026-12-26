/**
 * Signing out a phone or a browser that nobody has touched for a while, in the hours the admin chose
 * (app_settings, key auto_logout). The hours are the device's own clock; the dashboard's server uses Cairo's.
 */
export type AutoLogout = {
  shop: boolean;
  courier: boolean;
  admin: boolean;
  /** Minutes without a touch. */
  idleMin: number;
  /** The hours it works in, 0 to 23: from `from` until `to`. The same hour twice means all day. */
  from: number;
  to: number;
};

export type AutoLogoutWho = 'shop' | 'courier' | 'admin';

export const AUTO_LOGOUT_MIN_IDLE = 5;

const whole = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** The saved setting, or null when there is none or it makes no sense: then nobody is signed out. */
export function autoLogoutSetting(value: unknown): AutoLogout | null {
  const v = value as Record<string, unknown> | null | undefined;
  if (!v || typeof v !== 'object') return null;
  if (!whole(v.idle_min, AUTO_LOGOUT_MIN_IDLE, 720) || !whole(v.from, 0, 23) || !whole(v.to, 0, 23)) return null;
  return { shop: v.shop === true, courier: v.courier === true, admin: v.admin === true, idleMin: v.idle_min as number, from: v.from as number, to: v.to as number };
}

/**
 * True when at some moment up to now the person had been away long enough inside the chosen hours.
 * So an app left shut all night signs out in the morning too.
 */
export function idleTooLong(s: Pick<AutoLogout, 'idleMin' | 'from' | 'to'>, lastActive: number, now: number): boolean {
  const due = lastActive + s.idleMin * 60_000;
  if (now < due) return false;
  if (s.from === s.to) return true;
  const inside = (t: number) => {
    const hour = new Date(t).getHours();
    return s.from < s.to ? hour >= s.from && hour < s.to : hour >= s.from || hour < s.to;
  };
  // The latest time the hours began.
  const start = new Date(now);
  start.setHours(s.from, 0, 0, 0);
  if (start.getTime() > now) start.setDate(start.getDate() - 1);
  return inside(now) || inside(due) || start.getTime() >= due;
}

/**
 * What to add to a time so that this machine's own clock reads it as Cairo's does, for idleTooLong on a
 * server that keeps another time.
 */
export function cairoShift(now: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(now);
  const of = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'), of('second')).getTime() - Math.floor(now / 1000) * 1000;
}
