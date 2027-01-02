import { normalizeEgyptPhone, toWesternDigits } from './phone';
import { addressWords } from './places';

/** What the reader says instead of the text, of a photo too blurred or dark to read (server/receipt-reader/reader.py). */
export const UNCLEAR = 'UNCLEAR';

/** What a receipt says about its customer. Empty where it says nothing. */
export type ReceiptCustomer = {
  address: string;
  phone: string;
  name: string;
  /** What the customer pays, in pounds, without the delivery service when it was in the sum. */
  amount: number | null;
  /** The delivery service taken out of the sum, for the fee's own field. */
  delivery?: number;
  /** Sold on credit, so nothing is written to collect. `part`: not known to cover the whole sum. */
  credit?: 'all' | 'part';
  /** A 1 in the address was taken back to the letter أ: worth a look. */
  fixed?: boolean;
  /** The receipt prints their number with stars: any other number on it is someone else's. */
  hidden?: boolean;
};

/** What the app knows about the shop that wrote the receipt, which prints its own address and number on it too. */
export type ReceiptShop = {
  address: string;
  phones: string[];
  /** Buildings around the shop are named by number and letter: "45 أ", in district أ. */
  blocks?: boolean;
};

const label = (words: string) => new RegExp(`^(?:${words})(?![\\p{L}\\p{N}])[\\s:：.\\-*]*`, 'iu');
const ADDRESS = label('(?:عنوان|العنوان)(?: (?:العميل|التوصيل))?|(?:delivery |customer )?address|deliver to');
/** The district's label. The model has also written it "المحى". */
const DISTRICT_WORD = '(?:ال(?:م)?)?ح[يى]';
/** Lines that go on with the address, with their label: "الدور 3" is part of it. */
const PARTS =
  `(?:ال)?شارع|ش|(?:ال)?منطقة|(?:ال)?منطقه|${DISTRICT_WORD}|(?:ال)?دور|(?:ال)?طابق|(?:ال)?شقة|(?:ال)?شقه|(?:ال)?عمارة|(?:ال)?عماره|(?:ال)?مبنى|(?:ال)?برج|فيلا|بجوار|جنب|أمام|امام|خلف|أعلى|علامة مميزة|علامه مميزه|street|area|location|building|floor|flat|apartment|landmark`;
const MORE = label(PARTS);
const EVERY_PART = new RegExp(`(?<![\\p{L}\\p{N}])(?:${PARTS})(?![\\p{L}\\p{N}])`, 'giu');
/** A part's label with its value not beside it: some receipts print the value on the next line. */
const ALONE = new RegExp(`^(?:${PARTS})[\\s:：.\\-*]*$`, 'iu');
/** Of those, the ones whose value is a name. The others are a number, or a floor or a side. */
const NAMED_PART = new RegExp(`^(?:(?:ال)?(?:شارع|منطقة|منطقه)|${DISTRICT_WORD}|street|area|location|landmark|علام[ةه])`, 'iu');
const FLOOR_OR_SIDE = /(?<!\p{L})(?:(?:ال)?(?:أرضي|ارضي|أول|اول|تاني|ثاني|تالت|ثالث|رابع|خامس|سادس|أخير|اخير|شمال|يمين|وسط)|ground|left|right)(?!\p{L})/iu;
/** Of those, the labels that say nothing by themselves. */
const BARE = label('(?:ال)?منطقة|(?:ال)?منطقه|علامة مميزة|علامه مميزه|area|location|landmark|street');
const PHONE = label('(?:رقم )?(?:ال)?(?:تليفون|تلفون|موبايل|موبيل|محمول|هاتف)(?: العميل)?|ت|phone|tel|mobile');
/** An Egyptian mobile as it is printed. A receipt often has two on one line. */
const MOBILE = /(?<!\d)(?:(?:\+|00)?2 ?)?(?:0[ -]?)?1[0125](?:[ -]?\d){8}(?!\d)/g;
/** With no label to say what it is, only a line of numbers that start as mobiles do. */
const NUMBERS_ONLY = /^[\d +\-/\\،,.]+$/;
const NAME = label('[اإأ]سم العميل|العميل|ال[اإأ]سم|customer(?: name)?|name');
/** Whose address it is, as in server/receipt-reader/finder.py. */
const THEIRS = /العميل|ال[اإأ]سم|المستلم|\bname\b|customer|guest/iu;
const THEIR_ADDRESS = /عنوان (?:العميل|التوصيل)|(?:delivery|customer) address|deliver to/iu;
const SHOP_ADDRESS = /عنواننا|عنوان (?:ال)?(?:فرع|محل|شركة|صيدلية|مطعم)|(?:shop|store|branch) address/iu;
const BILL = /فاتورة|فاتوره|بون|تاريخ|كاشير|اوردر|أوردر|رقم الطلب|invoice|receipt|order|check|\bdate\b|cashier/iu;
const TOTAL = /[إا]جمال[يى]|الصاف[يى]|المطلوب|المستحق|\btotal\b|\bnet\b|amount due/iu;
const NOT_TOTAL =
  /sub ?total|جمال[يى] (?:الخصم|الضريب|قبل)|\bdisc|\bitems|\bsold\b|عدد|الصنف|الكمية|الكميه|السعر|سعر|البيان|\bqty\b|\bprice\b|\bitem\b|description|(?:total|without) (?:tax|vat)/iu;
/** The courier collects this one. Where a receipt has its line, no other sum stands in for it. */
const NET = /الصاف[يى]/u;
/** Without it: after the discount and the taxes comes what is really paid. */
const FINAL = /المطلوب|المستحق|\bdue\b|\bfinal\b|\bgrand\b|النهائ[يى]/iu;
/** The line that charges for delivery, not "عنوان التوصيل". One word may be read a letter short: "توصل". */
const DELIVERY = /(?:(?:خدم[ةه]|رسوم|مصاريف|مصروفات) |(?<!\p{L})م ?[./] ?)(?:ال)?(?:توصي?ل|دليفر[يى])|^(?:ال)?(?:توصيل|دليفر[يى])(?!\p{L})|delivery (?:fee|charge|service)/iu;
/** The sum before delivery and discount. */
const GROSS = /[إا]جمال[يى]|sub ?total/iu;
/** An account statement: a previous balance, what was paid towards it, the new balance. */
const BALANCE = /الرصيد/u;
/** "أجل 900" among the sums: put on the customer's account. */
const CREDIT = /(?<!\p{L})(?:(?:ال)?(?:مبلغ|باقي|متبقي|متبقى|قيم[ةه]) )?(?:ال)?[أإآا]جل[ةه]?(?!\p{L})/u;
const NOBODY = /^(?:نقد|كاش|cash|عميل)/iu;
/** The line that names the customer, and not the items' own "الإسم". */
const CALLED = /^(?:[اإأ]سم )?العميل(?!\p{L})/u;
/** "***123": a number that the receipt hides. */
const STARS = /\*(?:\\?\*)+/;
/** A shop's name at the head of its receipt, and the "Tel" that follows it. */
const BUSINESS = /صيدلي|pharmacy|مطعم|restaurant|ماركت|market|مخبز|حلواني|محل|\bstore\b|\bshop\b/iu;
const TEL = /^tel(?!\p{L})/iu;

/** The reader answers in Markdown, with tables as HTML. */
const linesOf = (text: string) =>
  text
    // A table's markup on lines of its own would push the name out of reach of the address.
    .replace(/^(?:<\/?(?:table|thead|tbody|tr)>)+\n/gm, '')
    .replace(/<\/t[dh]>/g, ' ')
    .replace(/<\/tr>\n?/g, '\n')
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map((l) => l.replace(/^[#>|*\s-]+|[|*\s]+$/g, '').replace(/\s+/g, ' '));

const says = (s: string) => /\p{L}{2}/u.test(s) || /[1-9١-٩]/.test(s);
/** A block or a district can be one letter: "الحي أ". */
const oneLetter = (s: string) => /(?<!\p{L})[\u0621-\u064A](?!\p{L})/u.test(s);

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
  if (/\p{L}{4}/u.test(under) || CREDIT.test(under)) return null;
  const numbers = under.match(NUMBER) ?? [];
  const heads = line.split(' ');
  const mine = numbers.length === heads.length ? heads.findIndex((h) => word.test(h)) : 0;
  return numbers.length === 1 || numbers.length === heads.length ? sane(numbers[mine] ?? '') : null;
}

/** The delivery service on the receipt. A line that says more than that and a sum is an advertisement. */
function deliveryIn(lines: string[]): number | null {
  for (const [i, l] of lines.entries()) {
    if (!DELIVERY.test(l) || /\p{L}/u.test(l.replace(DELIVERY, '').replace(/جنيه|ج\.م|egp|\ble\b/giu, ''))) continue;
    const fee = moneyAt(lines, i, DELIVERY);
    if (fee) return fee;
  }
  return null;
}

/** The sum put on credit. A line that says more than that and a sum is something else: "من أجلكم". */
function creditIn(lines: string[]): number | null {
  for (const [i, l] of lines.entries()) {
    if (!CREDIT.test(l) || /\p{L}/u.test(l.replace(CREDIT, '').replace(/جنيه|ج\.م|egp|\ble\b/giu, ''))) continue;
    // A receipt paid in cash may print "أجل 0.00".
    const sum = moneyAt(lines, i, CREDIT);
    if (sum) return sum;
  }
  return null;
}

type Collect = Pick<ReceiptCustomer, 'amount' | 'delivery' | 'credit'>;

/** What the courier collects. On credit, only the delivery fee. */
function toCollect(lines: string[]): Collect {
  const sale = saleIn(lines);
  const credit = creditIn(lines);
  if (!credit) return sale;
  const fee = deliveryIn(lines);
  // Within a pound: a sum on an account may be printed rounded.
  const whole = sale.amount != null && credit > sale.amount - 1;
  return { amount: null, credit: whole ? 'all' : 'part', ...(fee ? { delivery: fee } : {}) };
}

/** What goes in the order, and the delivery fee apart from it when the total that is paid holds it. */
function saleIn(lines: string[]): Collect {
  const { amount, paid } = amountIn(lines);
  const delivery = paid ? deliveryIn(lines) : null;
  if (!amount || !delivery || delivery >= amount) return { amount };
  // The same sum before delivery and after it: delivery isn't in it.
  const same = lines.some((l, i) => GROSS.test(l) && !NET.test(l) && !NOT_TOTAL.test(l) && !FINAL.test(l) && moneyAt(lines, i, GROSS) === amount);
  return same ? { amount } : { amount: Math.round((amount - delivery) * 100) / 100, delivery };
}

/** `paid`: the sum is the one that is paid in the end, not only an "الإجمالي". */
function amountIn(lines: string[]): { amount: number | null; paid: boolean } {
  const net = lines.flatMap((l, i) => (NET.test(l) ? [i] : []));
  if (net.length) {
    // Left blank on a payment against a balance, and the balance under it is not to be collected.
    const alone = lines.some((l) => BALANCE.test(l));
    for (const i of net.reverse()) {
      const amount = moneyAt(alone ? [lines[i]!] : lines, alone ? 0 : i, NET);
      if (amount) return { amount, paid: true };
    }
    return { amount: null, paid: false };
  }
  let best: { final: boolean; amount: number } | null = null;
  lines.forEach((l, i) => {
    const final = FINAL.test(l);
    if (!final && (!TOTAL.test(l) || NOT_TOTAL.test(l))) return;
    const amount = moneyAt(lines, i, final ? FINAL : TOTAL);
    if (amount && (!best || final || !best.final)) best = { final, amount };
  });
  const found = best as { final: boolean; amount: number } | null;
  return { amount: found?.amount ?? null, paid: !!found?.final };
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
  // Not the items' own header: the model can call that one "اسم الفاتورة".
  const items = lines.findIndex((l, i) => i > at && (NOT_TOTAL.test(l) || TOTAL.test(l)));
  if (some(0, at, BILL)) sure += 1;
  else if (some(at + 1, items < 0 ? lines.length : items, BILL)) sure -= 1;
  if (lines.slice(0, at).some((l) => TOTAL.test(l) && !NOT_TOTAL.test(l))) sure -= 1;
  return sure;
}

const isLabel = (l: string) => MORE.test(l) || PHONE.test(l) || NAME.test(l) || TOTAL.test(l) || ADDRESS.test(l);

/** Whether this line is the value of the part's label over it, and not an item, a price or a bar code. */
function valueOf(name: string, l: string): boolean {
  const t = toWesternDigits(l);
  if (!(says(l) || oneLetter(l)) || isLabel(l) || l.split(' ').length > 4 || /\d{6}|\d[.,]\d{2}(?!\d)/.test(t)) return false;
  return NAMED_PART.test(name) || /^\d/.test(t) || FLOOR_OR_SIDE.test(l);
}

/** Right under the address, a short word with "ال" and one letter is the district, however it is spelt. */
const UNDER_ADDRESS = /^ال\p{L}{1,4} ([\u0621-\u064A]ـ?)$/u;

function addressAt(lines: string[], at: number): string {
  const parts: string[] = [];
  const first = lines[at]!.replace(ADDRESS, '');
  if (says(first)) parts.push(first);
  // With each value under its label, an address takes twice the lines.
  const rest = lines
    .slice(at + 1, at + 11)
    .filter((l) => l)
    // The number may be on its own line under the label, and the district under that.
    .map((l, i) => (i < (says(first) ? 1 : 2) && !isLabel(l) && UNDER_ADDRESS.test(l) ? l.replace(UNDER_ADDRESS, 'الحي $1') : l));
  for (let i = 0; i < rest.length; i++) {
    const l = rest[i]!;
    const goesOn = MORE.test(l);
    // An address too long for its line, or one under its label.
    if (!goesOn && parts.length) break;
    if (!goesOn && (PHONE.test(l) || NAME.test(l) || TOTAL.test(l))) break;
    const under = rest[i + 1];
    if (ALONE.test(l) && under && valueOf(l, under)) {
      const value = `${l.replace(BARE, '').replace(/[\s:：.\-*]+$/, '')} ${under}`.trim();
      parts.push(value);
      i++;
      continue;
    }
    const value = l.replace(BARE, '');
    // A printed form keeps its labels when nobody filled them: "Flat : Floor :".
    const left = value.replace(EVERY_PART, '');
    if (says(left) || oneLetter(left)) parts.push(value);
  }
  return parts
    .join('، ')
    .replace(/\s*[.،]+(?=،|$)/g, '')
    .trim();
}

const DISTRICT_PART = new RegExp(`^(${DISTRICT_WORD}|(?:ال)?(?:منطقة|منطقه))[\\s:：.\\-]*([1١|lاأإآ])$`, 'u');

/**
 * The model reads the letter أ as the digit 1: district أ comes out as "الحي 1", and building "45 أ" as
 * "145". No district there has a number, so that one is certain. The building is taken back to "45 أ"
 * when its 1 stands alone, or when the district of the same receipt was misread too.
 */
function alefBack(address: string): string {
  const parts = address.split('، ');
  const at = parts.findIndex((p) => DISTRICT_PART.test(p));
  if (at < 0) return address;
  const [, label, letter] = DISTRICT_PART.exec(parts[at]!)!;
  const misread = /[1١|l]/.test(letter!);
  const first = toWesternDigits(parts[0]!);
  // "45 أ" already has its letter, and another letter means another district.
  const lettered = /(?<!\p{L})[\u0621-\u064A](?!\p{L})/u.exec(first)?.[0];
  if (at === 0 || (lettered && !/[اأإآ]/.test(lettered))) return address;
  parts[at] = `${label} أ`;
  if (!lettered) {
    const apart = /^([1-9]\d{0,3}) [1|l](?= |$)/;
    // Before the number, when the model read the line from left to right.
    const before = /^1 ([1-9]\d{0,3})(?= |$)/;
    if (apart.test(first)) parts[0] = first.replace(apart, '$1 أ');
    else if (misread && before.test(first)) parts[0] = first.replace(before, '$1 أ');
    else if (misread) parts[0] = parts[0]!.replace(/^[1١]([1-9١-٩][0-9٠-٩]{0,2})(?= |$)/, (_, n: string) => `${toWesternDigits(n)} أ`);
  }
  return parts.join('، ');
}

const DISTRICT_LETTER = new RegExp(`(?<![\\p{L}\\p{N}])(?:${DISTRICT_WORD}|(?:ال)?(?:منطقة|منطقه))[\\s:：.\\-]*([\u0621-\u063A\u0641-\u064A]ـ?)(?![\\p{L}\\p{N}])`, 'u');
/** The building's number where an address starts, and the letter written before or after it. "3 ش" is a street. */
const BUILDING = /^(?:(?:عمارة|عماره|مبنى|مبني|برج) )?(?:(?<!\p{L})([\u0621-\u064A]ـ?) )?([1-9١-٩][0-9٠-٩]{0,3})(?![0-9٠-٩])(?: ?(?!ش(?!\p{L}))([\u0621-\u064A]ـ?)(?!\p{L}))?/u;
const plain = (letter: string) => letter.replace('ـ', '').replace(/[أإآ]/, 'ا');

/**
 * In Hadayek El Ahram the district is a letter, and the pin needs it beside the number of the building:
 * "317، الحي و" is "317 و". It isn't said twice. A building with another letter keeps both as written.
 */
function districtBeside(address: string): string {
  const district = DISTRICT_LETTER.exec(address);
  if (!district) return address;
  const letter = district[1]!;
  const parts = (address.slice(0, district.index) + address.slice(district.index + district[0].length))
    .split('،')
    .map((p) => p.trim())
    .filter(Boolean);
  const building = BUILDING.exec(parts[0] ?? '');
  if (!building) return address;
  const [, before, number, after] = building;
  const has = before ?? after;
  if (!has) parts[0] = parts[0]!.replace(number!, `${number} ${letter}`);
  else if (plain(has) !== plain(letter)) return address;
  return parts.join('، ');
}

/** The first mobile in these words that isn't the shop's. */
function mobileIn(words: string, shop: ReceiptShop | undefined, labelled: boolean): string {
  for (const [number] of toWesternDigits(words).matchAll(MOBILE)) {
    // Without its 0 it is a number only when something says that it is one.
    if (!labelled && !/^(?:\+|00)?2? ?0/.test(number)) continue;
    const read = normalizeEgyptPhone(number);
    if (read && !shop?.phones.includes(read)) return read;
  }
  return '';
}

/** The customer's name, when this line or the one under its label says it. */
function nameIn(l: string, under: string): string {
  if (!NAME.test(l)) return '';
  let who = l.replace(NAME, '').replace(/^[\s/\\|]+/, '').trim();
  if (!who && !isLabel(under)) who = under;
  // "منى ***123": the name ends where the hidden number starts.
  if (STARS.test(who)) who = who.split(/[0-9٠-٩*_:\\]/)[0]!.trim();
  return /\p{L}{2}/u.test(who) && !/[0-9٠-٩:]/.test(who) && !NOBODY.test(who) ? who : '';
}

/** The lines without the shop's own number at the head of the receipt, over the customer's lines. */
function withoutHeader(lines: string[]): string[] {
  const theirs = lines.findIndex((l) => THEIRS.test(l));
  const out = [...lines];
  lines.forEach((l, i) => {
    if (!TEL.test(l) || (theirs >= 0 && i >= theirs)) return;
    if (!lines.slice(Math.max(0, i - 4), i).some((above) => BUSINESS.test(above))) return;
    out[i] = '';
    // The number may be on its own line under the word.
    if (!/\d/.test(toWesternDigits(l))) out[i + 1] = '';
  });
  return out;
}

/** Where the two readings of one receipt don't agree: what the first said, and the full one. */
export type ReceiptDiffer = { amount?: [number, number]; phone?: [string, string] };

/**
 * PaddleOCR's quick reading has the mobile and the sum, the model's full one everything. The mobile is
 * the quick one's, whose digits are better. So is the sum, which two lines confirmed: the full reading
 * doesn't take it away, and a different one is only pointed out.
 */
export function mergeReads(first: ReceiptCustomer, full: ReceiptCustomer): { customer: ReceiptCustomer; differ: ReceiptDiffer } {
  const differ: ReceiptDiffer = {};
  // Either one may miss the أجل line; the full one has the better say when both speak.
  const credit = full.credit ?? first.credit;
  let delivery = first.delivery ?? full.delivery;
  let amount = credit ? null : (first.amount ?? full.amount);
  if (!credit && first.amount != null && full.amount != null && first.amount !== full.amount) {
    // One reading may miss the delivery line and give the sum with the fee still inside it: the other,
    // which took it out, is the right one.
    const holds = (whole: ReceiptCustomer, split: ReceiptCustomer) =>
      !whole.delivery && !!split.delivery && Math.abs(split.amount! + split.delivery - whole.amount!) < 0.005;
    // And a quick reading that took the sum before delivery for the sum that is paid: its two add up to
    // what the model read before delivery.
    const short = !!first.delivery && !!full.delivery && Math.abs(first.amount + first.delivery - full.amount) < 0.005;
    if (short || holds(first, full)) ({ amount, delivery } = full);
    else if (!holds(full, first)) differ.amount = [first.amount, full.amount];
  }
  if (!full.hidden && first.phone && full.phone && first.phone !== full.phone) differ.phone = [first.phone, full.phone];
  const customer: ReceiptCustomer = {
    address: full.address,
    name: full.name,
    phone: full.hidden ? full.phone : first.phone || full.phone,
    amount,
    ...(delivery ? { delivery } : {}),
    ...(credit ? { credit } : {}),
    ...(full.fixed ? { fixed: true } : {}),
    ...(full.hidden ? { hidden: true } : {}),
  };
  return { customer, differ };
}

/**
 * The customer in the text of a receipt, and what they pay. Never the shop's own address or number.
 * `quick`: PaddleOCR's reading, which misses many labels, so the only تليفون line there is will do.
 */
export function readReceipt(text: string, shop?: ReceiptShop, quick = false): ReceiptCustomer {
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
  // Where their number is starred out, only a whole one on that same line can be theirs.
  const starred = lines.find((l) => THEIRS.test(l) && STARS.test(l));
  const theirs = withoutHeader(lines);
  const phones = theirs.flatMap((l, i) => (PHONE.test(l) ? [i] : []));
  const near = at >= 0 ? at : named >= 0 ? named : quick && phones.length === 1 ? phones[0]! : -1;
  const block = near >= 0 ? theirs.slice(Math.max(0, near - 5), near + 6) : [];
  // From the name down first: above it may be the shop's.
  const from = Math.max(0, block.findIndex((l) => NAME.test(l)));
  let phone = starred === undefined ? '' : mobileIn(starred, shop, false);
  let name = '';
  const ordered = [...block.slice(from), ...block.slice(0, from)].filter((l) => l);
  ordered.forEach((l, i) => {
    const under = ordered[i + 1] ?? '';
    if (starred === undefined && !phone && PHONE.test(l)) {
      const beside = l.replace(PHONE, '');
      // The label may stand over its numbers.
      phone = mobileIn(/\d/.test(toWesternDigits(beside)) ? beside : under, shop, true);
    }
    if (!name) name = nameIn(l, under);
  });
  // Some receipts name the customer at the top, far over their address.
  if (!name) name = nameIn(lines.find((l) => CALLED.test(l)) ?? '', '');
  // A number with no label: from the customer's name or address down, not up into the shop's header.
  const top = [named, at].filter((i) => i >= 0);
  if (starred === undefined && !phone && top.length) {
    const first = Math.min(...top);
    // With the name's label lost, the mobile is over the address.
    for (const l of theirs.slice(quick && named < 0 ? Math.max(0, first - 3) : first, first + 7)) {
      if (phone) break;
      // The quick reading misspells labels, so there any mobile under the name or about the address will do.
      if (quick || NUMBERS_ONLY.test(toWesternDigits(l))) phone = mobileIn(l, shop, false);
    }
  }
  const alef = shop?.blocks ? alefBack(address) : address;
  const meant = shop?.blocks ? districtBeside(alef) : alef;
  return { address: meant, phone, name, ...toCollect(lines), ...(alef === address ? {} : { fixed: true }), ...(starred === undefined ? {} : { hidden: true }) };
}
