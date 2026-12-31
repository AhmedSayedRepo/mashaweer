import { getSupabase, loadPlaces, logError } from '@mashaweer/mobile';
import { errorMessageAr, hasBlocks, locateAddress, normalizeEgyptPhone, readReceipt, tr } from '@mashaweer/shared';
import type { BoardOrder } from './board';

const EVERY_MS = 2000;
/** The same patience as the shop's form (apps/shop/src/lib/receipt-reader.ts). */
const GIVE_UP_MS = 2 * 60_000;
/** The reader's word for a photo too blurred or dark to read (server/receipt-reader/reader.py). */
export const UNCLEAR = 'UNCLEAR';

/** What the card says about the receipt's reading. */
export type ReceiptNote = { tone: 'info' | 'success' | 'warning'; text: string };

export const READING: ReceiptNote = { tone: 'info', text: tr('بنقرا العنوان من الريسيت… تقدر تكمّل شغلك.') };
const NOT_READ: ReceiptNote = { tone: 'warning', text: tr('مقدرناش نقرا العنوان من الصورة. صوّر الريسيت تاني من قريب.') };

const WHAT: Record<string, string> = { address: tr('العنوان'), name: tr('الاسم'), phone: tr('الموبايل'), value: tr('قيمة الأوردر') };

/** The text of the receipt, or null when it couldn't be read in time. */
async function words(id: string): Promise<string | null> {
  const until = Date.now() + GIVE_UP_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, EVERY_MS));
    const { data, error } = await getSupabase().rpc('receipt_read', { p_id: id });
    if (error) continue; // The network may be back in two seconds.
    const row = data?.[0];
    if (!row || row.state === 'failed') return null;
    if (row.state === 'done') return row.words;
  }
  return null;
}

/**
 * Has the receipt read, and puts the customer on it in the order: the shop sees it too. Returns what to
 * tell the courier, or null when there is nothing to say (the order was handed over meanwhile).
 */
export async function fillFromReceipt(order: BoardOrder, photo: string): Promise<ReceiptNote | null> {
  try {
    const supabase = getSupabase();
    const { data: id, error } = await supabase.rpc('courier_read_receipt', { p_order: order.id, p_photo: photo });
    if (error) return { tone: 'warning', text: errorMessageAr(error) };
    const text = await words(id);
    if (text === UNCLEAR) return { tone: 'warning', text: tr('الصورة مش واضحة. صوّر الريسيت تاني من قريب وفي نور.') };
    if (text == null) return NOT_READ;

    const places = await loadPlaces();
    const shop = { lat: order.shop_lat, lng: order.shop_lng };
    const own = order.shop_phone ? normalizeEgyptPhone(order.shop_phone) : null;
    const read = readReceipt(text, { address: order.shop_address ?? '', phones: own ? [own] : [], blocks: hasBlocks(places, shop) });
    if (!read.address && !read.phone && !read.name) return NOT_READ;
    const at = read.address ? locateAddress(places, read.address, shop) : null;
    const { data: changed, error: fillError } = await supabase.rpc('courier_fill_from_receipt', {
      p_read: id,
      p_name: read.name,
      p_phone: read.phone,
      p_address: read.address,
      ...(read.amount && !read.credit ? { p_value: read.amount } : {}),
      ...(at ? { p_lat: at.lat, p_lng: at.lng, p_rough: at.rough } : {}),
    });
    if (fillError) return fillError.message === 'order_not_found' ? null : { tone: 'warning', text: errorMessageAr(fillError) };
    if (!changed.length) return read.address ? { tone: 'success', text: tr('الريسيت زي المكتوب في الأوردر.') } : NOT_READ;
    const list = changed.map((c) => WHAT[c] ?? c).join('، ');
    return read.address
      ? { tone: 'success', text: tr('اتحدّث من الريسيت: {0}. راجعهم.', list) }
      : { tone: 'warning', text: tr('اتحدّث من الريسيت: {0}. العنوان ما اتقراش، راجعه.', list) };
  } catch (e) {
    logError('error.receipt_fill', e, undefined, 'warn');
    return NOT_READ;
  }
}
