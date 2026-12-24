import { getSupabase, useAutoRefresh, useLoad } from '@mashaweer/mobile';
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

async function loadDayPass(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('my_day_pass');
  if (error) throw error;
  return data;
}

/** They want to work and today's fees are not recorded: the server reminds them ten minutes from now. */
export async function noteUnpaidStart(): Promise<void> {
  await getSupabase().rpc('note_unpaid_start');
}

/** Whether today's fees are recorded; null until known. A shift left open overnight starts the day without them. */
export function useDayPass(): boolean | null {
  const { latest, refresh } = useLoad(loadDayPass);
  useAutoRefresh(refresh, 30_000);
  return latest ?? null;
}

export type MyRating = { average: number | null; ratings: number };

async function loadRating(): Promise<MyRating> {
  const { data, error } = await getSupabase().rpc('my_courier_rating').single();
  if (error) throw error;
  return data;
}

/** The average the shops gave this courier; who gave what stays with the admin. */
export function useMyRating(): MyRating | null {
  const { latest, refresh } = useLoad(loadRating);
  useAutoRefresh(refresh, 60_000);
  return latest ?? null;
}
