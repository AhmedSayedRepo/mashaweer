import { normalizeEgyptPhone, toWesternDigits } from './phone';
import { addressWords } from './places';

/** What a receipt says about its customer. Empty where it says nothing. */
export type ReceiptCustomer = {
  address: string;
  phone: string;
  name: string;
  /** What the customer pays, in pounds. */
  amount: number | null;
};

/** What the app knows about the shop that wrote the receipt, which prints its own address and number on it too. */
export type ReceiptShop = { address: string; phones: string[] };

const label = (words: string) => new RegExp(`^(?:${words})(?![\\p{L}\\p{N}])[\\s:：.\\-*]*`, 'iu');
const ADDRESS = label('(?:عنوان|العنوان)(?: (?:العميل|التوصيل))?|(?:delivery |customer )?address|deliver to');
/** Lines that go on with the address, with their label: "الدور 3" is part of it. */
const PARTS =
  '(?:ال)?شارع|ش|(?:ال)?منطقة|(?:ال)?منطقه|(?:ال)?حي|(?:ال)?دور|(?:ال)?طابق|(?:ال)?شقة|(?:ال)?شقه|(?:ال)?عمارة|(?:ال)?عماره|(?:ال)?مبنى|(?:ال)?برج|فيلا|بجوار|جنب|أمام|امام|خلف|أعلى|علامة مميزة|علامه مميزه|street|area|location|building|floor|flat|apartment|landmark';
const MORE = label(PARTS);
const EVERY_PART = new RegExp(`(?<![\\p{L}\\p{N}])(?:${PARTS})(?![\\p{L}\\p{N}])`, 'giu');
/** Of those, the labels that say nothing by themselves. */
const BARE = label('(?:ال)?منطقة|(?:ال)?منطقه|علامة مميزة|علامه مميزه|area|location|landmark|street');
const PHONE = label('(?:رقم )?(?:ال)?(?:تليفون|تلفون|موبايل|محمول|هاتف)(?: العميل)?|ت|phone|tel|mobile');
const NAME = label('اسم العميل|العميل|الاسم|customer(?: name)?|name');
/** Whose address it is, as in server/receipt-reader/finder.py. */
const THEIRS = /العميل|الاسم|المستلم|\bname\b|customer|guest/iu;
const THEIR_ADDRESS = /عنوان (?:العميل|التوصيل)|(?:delivery|customer) address|deliver to/iu;
const SHOP_ADDRESS = /عنواننا|عنوان (?:ال)?(?:فرع|محل|شركة|صيدلية|مطعم)|(?:shop|store|branch) address/iu;
const BILL = /فاتورة|فاتوره|بون|تاريخ|كاشير|اوردر|أوردر|رقم الطلب|invoice|receipt|order|check|\bdate\b|cashier/iu;
const TOTAL = /[إا]جمال[يى]|الصاف[يى]|المطلوب|المستحق|\btotal\b|\bnet\b|amount due/iu;
const NOT_TOTAL =
  /sub ?total|جمال[يى] (?:الخصم|الضريب|قبل)|\bdisc|\bitems|\bsold\b|عدد|الصنف|الكمية|الكميه|السعر|سعر|البيان|\bqty\b|\bprice\b|\bitem\b|description|(?:total|without) (?:tax|vat)/iu;
/** After the discount and the taxes comes what is really paid. */
const FINAL = [/المطلوب|المستحق|\bdue\b|\bfinal\b|\bgrand\b|النهائ[يى]/iu, /الصاف[يى]/u];
const NOBODY = /^(?:نقد|كاش|cash|عميل)/iu;

/** The reader answers in Markdown, with tables as HTML. */
const linesOf = (text: string) =>
  text
    .replace(/<\/t[dh]>/g, ' ')
    .replace(/<\/tr>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map((l) => l.replace(/^[#>|*\s-]+|[|*\s]+$/g, '').replace(/\s+/g, ' '));

const says = (s: string) => /\p{L}{2}/u.test(s) || /[1-9١-٩]/.test(s);

const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.?\d+/g;
/** 1,250.50 and ١٬٢٥٠٫٥٠ and 232,50. */
const western = (s: string) =>
  toWesternDigits(s)
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');

/** A sum of money as people write it, or null. */
export function parseMoney(text: string): number | null {
  const t = western(text.trim()).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  return /^(?:\d+\.?\d*|\.\d+)$/.test(t) ? Math.round(Number(t) * 100) / 100 : null;
}

/** An Arabic point is easily read as a zero: 85.00 as 85000. A large sum counts only with its point or comma. */
const sane = (number: string) => (/^\d{5,}$/.test(number) ? null : parseMoney(number));

/** The sum beside the word that names it, or in the line under it. */
function moneyAt(lines: string[], at: number, word: RegExp): number | null {
  const line = western(lines[at]!).replace(/\d+(?:\.\d+)? ?%/g, ' ');
  const label = word.exec(line)!;
  // Beside each other: "3 232.00" is how many, and how much.
  const after = /^[^\d]*?((?:[\d.,]+\s*)+)/.exec(line.slice(label.index + label[0].length))?.[1]?.match(NUMBER);
  const found = after?.at(-1) ?? line.slice(0, label.index).match(NUMBER)?.at(-1);
  if (found) return sane(found);
  // "الإجمالي الضريبة الصافي", and the numbers in the same order under them.
  const under = western(lines.slice(at + 1).find((l) => l) ?? '');
  if (/\p{L}{4}/u.test(under)) return null;
  const numbers = under.match(NUMBER) ?? [];
  const heads = line.split(' ');
  const mine = numbers.length === heads.length ? heads.findIndex((h) => word.test(h)) : 0;
  return numbers.length === 1 || numbers.length === heads.length ? sane(numbers[mine] ?? '') : null;
}

function amountIn(lines: string[]): number | null {
  let best: { final: number; amount: number } | null = null;
  lines.forEach((l, i) => {
    const at = FINAL.findIndex((w) => w.test(l));
    if (at < 0 && (!TOTAL.test(l) || NOT_TOTAL.test(l))) return;
    const final = at < 0 ? 0 : FINAL.length - at;
    const amount = moneyAt(lines, i, FINAL[at] ?? TOTAL);
    if (amount && (!best || final >= best.final)) best = { final, amount };
  });
  return (best as { amount: number } | null)?.amount ?? null;
}

/** The same address, however much of it each one says. */
function sameAddress(a: string, b: string): boolean {
  const [x, y] = [a, b].map((t) => new Set(addressWords(t).filter((w) => w !== 'شارع' && w !== 'من' && w !== 'في')));
  const digits = (s: Set<string>) => [...s].filter((w) => /^\d+$/.test(w));
  const common = [...x!].filter((w) => y!.has(w));
  // Two doors in one street are two addresses.
  if (digits(x!).length && digits(y!).length && !common.some((w) => /^\d+$/.test(w))) return false;
  return common.length >= 2 && common.length >= 0.6 * Math.min(x!.size, y!.size);
}

/** How sure it is that the address in this line is the customer's. Under 0 it is the shop's. */
function owner(lines: string[], at: number): number {
  if (SHOP_ADDRESS.test(lines[at]!)) return -5;
  const some = (from: number, to: number, what: RegExp) => lines.slice(Math.max(0, from), Math.max(0, to)).some((l) => what.test(l));
  let sure = THEIR_ADDRESS.test(lines[at]!) ? 5 : 0;
  if (some(at - 5, at + 1, THEIRS)) sure += 2;
  else {
    const theirs = lines.slice(at + 1, at + 4).findIndex((l) => THEIRS.test(l));
    if (theirs >= 0) sure += some(at + 1, at + 1 + theirs, BILL) ? -2 : 1;
  }
  // The shop's name and address come before the number and the date of the receipt, or at the very end.
  if (some(0, at, BILL)) sure += 1;
  else if (some(at + 1, lines.length, BILL)) sure -= 1;
  if (lines.slice(0, at).some((l) => TOTAL.test(l) && !NOT_TOTAL.test(l))) sure -= 1;
  return sure;
}

function addressAt(lines: string[], at: number): string {
  const parts: string[] = [];
  const first = lines[at]!.replace(ADDRESS, '');
  if (says(first)) parts.push(first);
  for (const l of lines.slice(at + 1, at + 7)) {
    if (!l) continue;
    const goesOn = MORE.test(l);
    // An address too long for its line, or one under its label.
    if (!goesOn && parts.length) break;
    if (!goesOn && (PHONE.test(l) || NAME.test(l) || TOTAL.test(l))) break;
    const value = l.replace(BARE, '');
    // A printed form keeps its labels when nobody filled them: "Flat : Floor :".
    if (says(value.replace(EVERY_PART, ''))) parts.push(value);
  }
  return parts
    .join('، ')
    .replace(/\s*[.،]+(?=،|$)/g, '')
    .trim();
}

/** The customer in the text of a receipt, and what they pay. Never the shop's own address or number. */
export function readReceipt(text: string, shop?: ReceiptShop): ReceiptCustomer {
  const lines = linesOf(text);
  const own = (address: string) => !!shop && sameAddress(address, shop.address);
  const candidates = lines
    .flatMap((l, at) => (ADDRESS.test(l) ? [{ at, sure: owner(lines, at), address: addressAt(lines, at) }] : []))
    .filter((c) => c.sure >= 0 && !own(c.address))
    // Of equals the first. A label that nobody filled says nothing.
    .sort((a, b) => Number(!a.address) - Number(!b.address) || b.sure - a.sure || a.at - b.at);
  const named = lines.findIndex((l) => NAME.test(l));
  const at = candidates[0]?.at ?? -1;
  let address = candidates[0]?.address ?? '';
  if (!address && named >= 0) {
    // Written under the customer's name with no label of its own.
    const street = lines.findIndex((l, i) => i > named && i <= named + 4 && MORE.test(l) && !ADDRESS.test(l));
    const written = street < 0 ? '' : addressAt(lines, street);
    if (says(written.replace(EVERY_PART, '')) && !own(written)) address = written;
  }

  // Near the address or the name, so that the shop's own number at the end isn't taken.
  const near = at >= 0 ? at : named;
  const block = near >= 0 ? lines.slice(Math.max(0, near - 5), near + 6) : [];
  // From the name down first: above it may be the shop's.
  const from = Math.max(0, block.findIndex((l) => NAME.test(l)));
  let phone = '';
  let name = '';
  for (const l of [...block.slice(from), ...block.slice(0, from)]) {
    if (!phone && PHONE.test(l)) {
      const number = /[+0-9٠-٩][0-9٠-٩ -]{9,}/.exec(l.replace(PHONE, ''))?.[0];
      const read = (number && normalizeEgyptPhone(number)) || '';
      if (!shop?.phones.includes(read)) phone = read;
    }
    const who = NAME.test(l) ? l.replace(NAME, '').trim() : '';
    if (!name && /\p{L}{2}/u.test(who) && !/[0-9٠-٩:]/.test(who) && !NOBODY.test(who)) name = who;
  }
  return { address, phone, name, amount: amountIn(lines) };
}
