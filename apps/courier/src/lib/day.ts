import { getSupabase } from '@mashaweer/mobile';
import { useEffect, useState } from 'react';
import type { BoardOrder } from './board';

export type DaySummary = { delivered: number; fees_egp: number };

/** What the courier delivered today and its fees. Loads again when the orders in hand change. */
export function useDaySummary(enabled: boolean, board: BoardOrder[] | null): DaySummary | null {
  const [day, setDay] = useState<DaySummary | null>(null);
  const mine = board?.filter((o) => o.mine).map((o) => o.id).join() ?? null;
  useEffect(() => {
    if (!enabled || mine === null) return;
    let live = true;
    getSupabase()
      .rpc('my_day_summary')
      .single()
      .then(({ data }) => {
        if (live && data) setDay(data);
      });
    return () => {
      live = false;
    };
  }, [enabled, mine]);
  return day;
}
