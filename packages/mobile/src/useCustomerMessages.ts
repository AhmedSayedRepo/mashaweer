import { getSupabase } from './supabase';
import { useLoad } from './useLoad';

/** Kept for the run of the app once known. */
let known = false;

async function load(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('customer_messages_on');
  // No answer: nothing is offered that writes to a customer.
  if (!error) known = data === true;
  return known;
}

/** Whether anything goes to a shop's customer: the tracking link, the mail, asking for their location. */
export function useCustomerMessages(): boolean {
  const { data } = useLoad(load);
  return data ?? known;
}
