import { getSupabase } from '@mashaweer/mobile';

/** The numbers in the courier's terms, and whether this courier agreed to them. Null when they can't be read. */
export async function loadTerms() {
  const { data, error } = await getSupabase().rpc('courier_terms').maybeSingle();
  return error ? null : data;
}
