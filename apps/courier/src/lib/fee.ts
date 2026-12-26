import { getSupabase, uploadFeeScreenshot, useLiveList } from '@mashaweer/mobile';
import { type Database, errorMessageAr, isMissingFunction, tr } from '@mashaweer/shared';
import { getPhoto } from './photo';

export type CourierFee = Database['public']['Functions']['courier_fee']['Returns'][number];

async function loadFee(): Promise<CourierFee[]> {
  const { data, error } = await getSupabase().rpc('courier_fee');
  // A database that was not updated yet takes no payments.
  if (isMissingFunction(error)) return [];
  if (error) throw error;
  return data ?? [];
}

/** Today's fee: what it is, where to send it, and what became of the screenshot. Null until known. */
export function useCourierFee(enabled: boolean) {
  const { items, error, reload } = useLiveList<CourierFee>(enabled ? loadFee : async () => [], { tables: ['fee_transfers'], channel: 'courier-fee', pollMs: 10000, onScreenOnly: true });
  return { fee: items?.[0] ?? null, loaded: items !== null, failed: error, reload };
}

/** Whether the admin turned on paying from the app. */
export const feeByTransfer = (fee: CourierFee | null): boolean => !!fee && Number(fee.fee_egp) > 0 && !!fee.pay_number;

/** A screenshot that is being checked: nothing to send until it is decided. */
export const feeChecking = (fee: CourierFee | null): boolean => fee?.state === 'waiting' || fee?.state === 'checking';

/** Picks the screenshot and sends it. Returns an error message, or null when it was sent or cancelled. */
export async function sendFee(userId: string): Promise<string | null> {
  const photo = await getPhoto('library', 0.8);
  if (!photo || photo === 'denied') return null;
  const id = await uploadFeeScreenshot(userId, photo);
  if (!id) return tr('الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.');
  const { error } = await getSupabase().rpc('courier_send_fee', { p_id: id });
  return error ? errorMessageAr(error) : null;
}
