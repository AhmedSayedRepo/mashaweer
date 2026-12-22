import { getSupabase, logError, useLoad } from '@mashaweer/mobile';
import { type ReceiptCustomer, errorMessageAr, readReceipt } from '@mashaweer/shared';
import { useEffect, useRef, useState } from 'react';
import { getReceiptPhoto } from './receipt-photo';

const EVERY_MS = 2000;
/** The photos wait in one line, and each takes about half a minute. */
const GIVE_UP_MS = 4 * 60_000;

const NO_ADDRESS = 'مش لاقيين عنوان العميل في الصورة. صوّر الجزء اللي فيه العنوان من قريب، أو اكتبه بنفسك.';
const NOT_READ = 'مقدرناش نقرا الصورة. جرّب تاني، أو اكتب العنوان بنفسك.';

async function loadReady(): Promise<boolean> {
  const { data } = await getSupabase().rpc('receipt_reader_ready');
  return data === true;
}

/** Photographs a receipt and brings back the customer written on it. */
export function useReceiptReader(onRead: (c: ReceiptCustomer) => void) {
  const { data: ready } = useLoad(loadReady);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<ReceiptCustomer | null>(null);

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

  /** The text of the receipt, or null when it couldn't be read in time. */
  async function wait(id: string): Promise<string | null> {
    const until = Date.now() + GIVE_UP_MS;
    while (open.current && Date.now() < until) {
      await new Promise((r) => setTimeout(r, EVERY_MS));
      const { data, error: err } = await getSupabase().rpc('receipt_read', { p_id: id });
      if (err) continue; // The network may be back in two seconds.
      const row = data?.[0];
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
      return setError('مقدرناش نفتح الصورة. جرّب تاني.');
    }
    if (photo === 'denied') return setError('محتاجين إذن الكاميرا عشان تصوّر الريسيت.');
    if (!photo) return;
    setBusy(true);
    setFound(null);
    const { data: id, error: err } = await getSupabase().rpc('read_receipt', { p_photo: photo });
    const words = id ? await wait(id) : null;
    if (!open.current) return;
    setBusy(false);
    if (err) return setError(errorMessageAr(err));
    if (words == null) return setError(NOT_READ);
    const customer = readReceipt(words);
    if (!customer.address) setError(NO_ADDRESS);
    else setFound(customer);
    done.current(customer);
  }

  return { ready: ready === true, busy, error, found, start };
}
