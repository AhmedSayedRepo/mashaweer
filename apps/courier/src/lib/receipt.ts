import { RECEIPTS, getSupabase, receiptFile, transferFile } from '@mashaweer/mobile';
import { errorMessageAr, tr } from '@mashaweer/shared';
import { base64Of, getPhoto, smaller } from './photo';

/**
 * Photographs the order's receipt and adds it to the order; a second photo replaces the first.
 * Returns an error message, or null when it worked or was cancelled. `read` gets a sharper copy of a
 * photo that was added, for the program that reads the customer from it.
 */
export async function photographReceipt(orderId: string, read?: (base64: string) => void): Promise<string | null> {
  // The camera only: a photo from the gallery could be of any receipt. What is kept is 1600 pixels, so that
  // the print stays clear and a month of receipts takes a fraction of the space; what is read is larger,
  // because the reader looks closely at the customer's lines.
  const photo = await getPhoto('camera', 0.7, 2600);
  if (photo === 'denied') return tr('محتاجين إذن الكاميرا عشان تصوّر الريسيت.');
  if (!photo) return null;

  const supabase = getSupabase();
  const kept = await smaller(photo, 1600);
  const { error: upErr } = await supabase.storage.from(RECEIPTS).upload(receiptFile(orderId), kept.bytes, { contentType: kept.type, upsert: true });
  if (upErr) return tr('الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.');

  const { error } = await supabase.rpc('attach_order_receipt', { p_order: orderId });
  if (!error) read?.(base64Of(photo));
  return error ? errorMessageAr(error) : null;
}

/**
 * Photographs the transfer on the customer's phone and sends it to the shop. Sharper than a receipt:
 * a program reads its small numbers. Returns an error message, or null when it worked or was cancelled.
 */
export async function photographTransfer(orderId: string, together?: boolean): Promise<string | null> {
  const photo = await getPhoto('camera', 0.7);
  if (photo === 'denied') return tr('محتاجين إذن الكاميرا عشان تصوّر التحويل.');
  if (!photo) return null;

  const supabase = getSupabase();
  const { error: upErr } = await supabase.storage.from(RECEIPTS).upload(transferFile(orderId), photo.bytes, { contentType: photo.type, upsert: true });
  if (upErr) return tr('الصورة ما اترفعتش. اتأكد من النت وجرّب تاني.');

  // `together`: one transfer for all of the customer's orders. Left out otherwise, as before.
  const { error } = await supabase.rpc('attach_order_transfer', { p_order: orderId, ...(together ? { p_together: true } : null) });
  return error ? errorMessageAr(error) : null;
}
