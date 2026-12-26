import { tr } from './i18n';
/** How a customer pays the shop's money (orders.paid_by). */
export type PayMethod = 'cash' | 'wallet' | 'instapay';

export const PAID_BY_AR: Record<PayMethod, string> = { cash: tr('كاش'), wallet: tr('محفظة'), instapay: tr('إنستاباي') };

/** What a shop can choose to take (shops.accepts). Cash is always one of them. */
export const ACCEPTS_OPTIONS: PayMethod[][] = [
  ['cash', 'wallet', 'instapay'],
  ['cash', 'wallet'],
  ['cash', 'instapay'],
];

const known = (m: string): m is PayMethod => m in PAID_BY_AR;

/** كاش ومحفظة وإنستاباي */
export function acceptsAr(accepts: string[]): string {
  return accepts.filter(known).map((m) => PAID_BY_AR[m]).join(tr(' و'));
}

/** What the courier picks from. What was already chosen stays, even if the shop stopped taking it since. */
export function payChoices(accepts: string[], paidBy: string | null): PayMethod[] {
  return (Object.keys(PAID_BY_AR) as PayMethod[]).filter((m) => accepts.includes(m) || m === paidBy);
}

/** The money went from the customer's phone to the shop, so there is a transfer to photograph. */
export function paidByTransfer(paidBy: string | null | undefined): boolean {
  return paidBy === 'wallet' || paidBy === 'instapay';
}
