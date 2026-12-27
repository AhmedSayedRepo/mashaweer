/**
 * Runs at once, then no more than once every `gapMs`: a burst of live changes (a courier moving, a few
 * orders at the same moment) makes one reload now and one after it, not one for each change.
 */
export function coalesce(run: () => void, gapMs: number) {
  let ranAt = -Infinity;
  let waiting: ReturnType<typeof setTimeout> | null = null;
  const go = () => {
    waiting = null;
    ranAt = Date.now();
    run();
  };
  return {
    call() {
      if (waiting) return;
      const wait = ranAt + gapMs - Date.now();
      if (wait <= 0) go();
      else waiting = setTimeout(go, wait);
    },
    stop() {
      if (waiting) clearTimeout(waiting);
      waiting = null;
    },
  };
}
