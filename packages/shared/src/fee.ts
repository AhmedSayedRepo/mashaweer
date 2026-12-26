// Transfers that pay Mashaweer (a courier's day, a shop's month) and customers' transfers to a shop:
// where each one stands, in the words the apps use.
import { formatEgp } from './orders';
import { tr } from './i18n';

export type TransferStanding = 'waiting' | 'accepted' | 'rejected';

type Transfer = {
  state: string;
  amount_egp: number;
  amount_found?: number | null;
  /** A customer's transfer only: when the shop's money was marked as arrived, and who said so. */
  received_at?: string | null;
  received_via?: string | null;
};

/** Money that arrived counts as accepted, whatever Relay said before. */
export function transferStanding(t: Pick<Transfer, 'state' | 'received_at'>): TransferStanding {
  if (t.state === 'confirmed' || t.received_at) return 'accepted';
  return t.state === 'refused' || t.state === 'mismatch' || t.state === 'duplicate' ? 'rejected' : 'waiting';
}

/** Why a transfer was not accepted, or what it still waits for. Empty once accepted. */
export function transferReasonAr(t: Transfer, refusedBy: 'shop' | 'admin' = 'admin'): string {
  if (transferStanding(t) === 'accepted') return '';
  switch (t.state) {
    case 'mismatch':
      return t.amount_found != null
        ? tr('المبلغ اللي وصل {0}، والمطلوب {1}.', formatEgp(Number(t.amount_found)), formatEgp(Number(t.amount_egp)))
        : tr('المبلغ اللي وصل غير المطلوب.');
    case 'duplicate':
      return tr('نفس الصورة اتبعتت قبل كده.');
    case 'refused':
      return refusedBy === 'shop' ? tr('المحل قال إن الفلوس ما وصلتش.') : tr('الإدارة ما لقتش الفلوس.');
    case 'no_sms':
      return tr('رسالة البنك ما جتش لحد دلوقتي.');
    default:
      return tr('لسه بنتأكد من رسالة البنك.');
  }
}

/** The short label beside an accepted or rejected transfer. */
export function transferBadgeAr(t: Transfer, via?: string | null): string {
  const standing = transferStanding(t);
  if (standing === 'rejected') return t.state === 'mismatch' ? tr('المبلغ مختلف') : tr('اترفض');
  if (standing === 'waiting') return tr('مستني');
  if (via === 'admin') return tr('أكّدته الإدارة');
  return (via ?? t.received_via) === 'shop' ? tr('أكّده المحل') : tr('من رسالة البنك');
}

/** A payment of a fee that only a person can decide now: Relay said what it could, or nobody linked it. */
export function canDecideFee(state: string): boolean {
  return state !== 'confirmed' && state !== 'refused';
}
