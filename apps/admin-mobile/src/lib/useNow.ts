import { useEffect, useState } from 'react';

/** The current time, ticking every `ms`, so "من 5 دقايق" labels move on their own. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
