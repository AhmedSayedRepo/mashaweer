/**
 * What to do about a permission the app needs (notifications, the location all the time) when it
 * opens or a shift starts. The app asks by itself once. After that it only shows a card, and asks when its button is pressed.
 */
export function permissionStep(p: { granted: boolean; canAskAgain: boolean; asked: boolean; pressed: boolean }): 'start' | 'ask' | 'settings' | 'wait' {
  if (p.granted) return 'start';
  if (p.pressed) return p.canAskAgain ? 'ask' : 'settings';
  return p.canAskAgain && !p.asked ? 'ask' : 'wait';
}

let last: Promise<unknown> = Promise.resolve();

/** Runs questions to the person one after the other, so two never cover each other. */
export function oneAtATime<T>(ask: () => Promise<T>): Promise<T> {
  const mine = last.then(ask, ask);
  last = mine.catch(() => undefined);
  return mine;
}
