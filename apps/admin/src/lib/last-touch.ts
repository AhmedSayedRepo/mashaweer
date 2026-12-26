/**
 * When someone last touched the dashboard in this browser. A cookie, so that every tab shares it and the
 * proxy can ask about it before any page, action or file is given out.
 */
export const TOUCH_COOKIE = 'mashaweer-last-touch';

export const touchValue = (userId: string, at: number) => `${userId}.${at}`;

/** 0 when nothing is known about this account here. */
export function lastTouch(value: string | undefined, userId: string): number {
  const at = value?.startsWith(`${userId}.`) ? Number(value.slice(userId.length + 1)) : 0;
  // A browser whose clock is ahead was still touched by now.
  return at > 0 ? Math.min(at, Date.now()) : 0;
}

/** In the browser. */
export function readTouch(userId: string): number {
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(`${TOUCH_COOKIE}=`));
  return lastTouch(cookie?.slice(TOUCH_COOKIE.length + 1), userId);
}

/** In the browser. */
export function writeTouch(userId: string, at: number) {
  document.cookie = `${TOUCH_COOKIE}=${touchValue(userId, at)}; path=/; max-age=31536000; samesite=lax`;
}

/** In the browser: takes the page off the screen while it signs out, also when it can't reach the server. */
export function hidePage(hide: boolean) {
  document.documentElement.toggleAttribute('data-left-alone', hide);
}
