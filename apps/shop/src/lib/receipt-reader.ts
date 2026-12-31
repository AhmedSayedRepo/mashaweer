import { getSupabase, logError, useLoad } from '@mashaweer/mobile';
import { UNCLEAR, type ReceiptCustomer, type ReceiptDiffer, type ReceiptShop, errorMessageAr, mergeReads, normalizeEgyptPhone, readReceipt, tr } from '@mashaweer/shared';
import { useEffect, useRef, useState } from 'react';
import { getReceiptPhoto } from './receipt-photo';

const EVERY_MS = 2000;
/** The reader gives its model a minute and a half; the shop isn't kept longer than that and the first part. */
const GIVE_UP_MS = 2 * 60_000;

const NOTHING = tr('مش لاقيين بيانات العميل ولا المبلغ في الصورة. صوّر الريسيت كله من قريب، أو اكتبهم بنفسك.');
const NOT_READ = tr('مقدرناش نقرا الصورة. جرّب تاني، أو اكتب البيانات بنفسك.');
const BLURRED = tr('الصورة مش واضحة. صوّرها تاني من قريب وفي نور، أو اكتب البيانات بنفسك.');
const NOT_ALL_READ = tr('مقدرناش نقرا الاسم والعنوان. اكتبهم بنفسك، وراجع الموبايل والمبلغ.');

async function loadReady(): Promise<boolean> {
  const { data } = await getSupabase().rpc('receipt_reader_ready');
  return data === true;
}

/** What the shop's own receipts say about the shop itself. */
async function loadOwn(): Promise<ReceiptShop | null> {
  const [{ data: shop }, { data: auth }] = await Promise.all([getSupabase().rpc('my_shop').select('address_text, phone').maybeSingle(), getSupabase().auth.getSession()]);
  const phones = [shop?.phone, auth.session?.user.phone].map((p) => (p ? normalizeEgyptPhone(p) : null));
  return { address: shop?.address_text ?? '', phones: phones.filter((p) => p !== null) };
}

/**
 * Photographs a receipt and brings back the customer written on it, and what they pay.
 * `onRead` is called with the mobile and the sum as soon as they are read, and again with all of it.
 * `onPhoto` says that a new photo was taken, before it is read. `blocks`: buildings around the shop
 * are named by number and letter.
 */
export function useReceiptReader(onRead: (c: ReceiptCustomer) => void, onPhoto: () => void, blocks: boolean) {
  const { data: ready } = useLoad(loadReady);
  const { data: own } = useLoad(loadOwn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<ReceiptCustomer | null>(null);
  const [differ, setDiffer] = useState<ReceiptDiffer>({});

  // The form changes while the photo is being read.
  const done = useRef(onRead);
  useEffect(() => {
    done.current = onRead;
  });
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** The text of the receipt, or null when it couldn't be read in time. `onFirst` gets the quick reading. */
  async function wait(id: string, onFirst: (words: string) => void): Promise<string | null> {
    const until = Date.now() + GIVE_UP_MS;
    let told = false;
    while (open.current && Date.now() < until) {
      await new Promise((r) => setTimeout(r, EVERY_MS));
      const { data, error: err } = await getSupabase().rpc('receipt_read', { p_id: id });
      if (err) continue; // The network may be back in two seconds.
      const row = data?.[0];
      if (row?.first_words && !told) {
        told = true;
        if (open.current) onFirst(row.first_words);
      }
      if (!row || row.state === 'failed') return null;
      if (row.state === 'done') return row.words;
    }
    return null;
  }

  async function start() {
    setError('');
    let photo: string | null;
    try {
      photo = await getReceiptPhoto();
    } catch (e) {
      logError('error.receipt_photo', e, undefined, 'warn');
      return setError(tr('مقدرناش نفتح الصورة. جرّب تاني.'));
    }
    if (photo === 'denied') return setError(tr('محتاجين إذن الكاميرا عشان تصوّر الريسيت.'));
    if (!photo) return;
    onPhoto();
    setBusy(true);
    setFound(null);
    setDiffer({});
    const { data: id, error: err } = await getSupabase().rpc('read_receipt', { p_photo: photo });
    const read = (words: string, quick = false) => readReceipt(words, { address: '', phones: [], ...own, blocks }, quick);
    const early: { first?: ReceiptCustomer } = {};
    const words = id
      ? await wait(id, (quick) => {
          // Its Arabic is not to be trusted: only the numbers are taken from it.
          const { phone, amount, delivery, credit } = read(quick, true);
          if (!phone && !amount && !credit) return;
          early.first = { address: '', name: '', phone, amount, ...(delivery ? { delivery } : {}), ...(credit ? { credit } : {}) };
          setFound(early.first);
          done.current(early.first);
        })
      : null;
    if (!open.current) return;
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    if (words === UNCLEAR) return setError(BLURRED);
    if (words == null) return setError(early.first ? NOT_ALL_READ : NOT_READ);
    const full = read(words);
    const both = early.first ? mergeReads(early.first, full) : { customer: full, differ: {} };
    const { customer } = both;
    if (!early.first && !customer.address && !customer.phone && !customer.amount && !customer.credit) return setError(NOTHING);
    setDiffer(both.differ);
    setFound(customer);
    done.current(customer);
  }

  return { ready: ready === true, busy, error, found, differ, start };
}
