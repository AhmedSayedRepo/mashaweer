/** How long the second press of the back button counts, about as long as the hint stays. */
export const EXIT_WINDOW_MS = 2500;

/** What the phone's back button does: 'back' to the page before, 'hint' to ask for a second press, or 'exit'. */
export function onBackPress(canGoBack: boolean, lastHintAt: number, now: number): 'back' | 'hint' | 'exit' {
  if (canGoBack) return 'back';
  return now - lastHintAt < EXIT_WINDOW_MS ? 'exit' : 'hint';
}
