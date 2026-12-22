import { normalizeEgyptPhone } from './phone';
import { type Place, type PlaceIndex, addressWords, suggestPlaces } from './places';

/** What a receipt says about its customer. Empty where it says nothing. */
export type ReceiptCustomer = { address: string; phone: string; name: string };

const label = (words: string) => new RegExp(`^(?:${words})(?![\\p{L}\\p{N}])[\\s:：.\\-*]*`, 'iu');
const ADDRESS = label('(?:عنوان|العنوان)(?: (?:العميل|التوصيل))?|(?:delivery |customer )?address|deliver to');
/** Lines that go on with the address, with their label: "الدور 3" is part of it. */
const PARTS =
  'ال?شارع|ش|ال?منطقة|ال?منطقه|ال?حي|ال?دور|ال?طابق|ال?شقة|ال?شقه|ال?عمارة|ال?عماره|ال?مبنى|ال?برج|فيلا|بجوار|جنب|أمام|امام|خلف|أعلى|علامة مميزة|علامه مميزه|street|area|location|building|floor|flat|apartment|landmark';
const MORE = label(PARTS);
const EVERY_PART = new RegExp(`(?<![\\p{L}\\p{N}])(?:${PARTS})(?![\\p{L}\\p{N}])`, 'giu');
/** Of those, the labels that say nothing by themselves. */
const BARE = label('ال?منطقة|ال?منطقه|علامة مميزة|علامه مميزه|area|location|landmark|street');
const PHONE = label('(?:رقم )?(?:ال)?(?:تليفون|تلفون|موبايل|محمول|هاتف)(?: العميل)?|ت|phone|tel|mobile');
const NAME = label('اسم العميل|العميل|الاسم|customer(?: name)?|name');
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

/**
 * The customer in the text of a receipt. Only what is labelled as theirs: a receipt also has the
 * address and the phone number of the shop, usually with no label or at the end.
 */
export function readReceipt(text: string): ReceiptCustomer {
  const lines = linesOf(text);
  const at = lines.findIndex((l) => ADDRESS.test(l));
  const parts: string[] = [];
  if (at >= 0) {
    const first = lines[at]!.replace(ADDRESS, '');
    if (says(first)) parts.push(first);
    for (const l of lines.slice(at + 1, at + 7)) {
      if (!l) continue;
      const goesOn = MORE.test(l);
      // An address too long for its line, or one under its label.
      if (!goesOn && parts.length) break;
      if (!goesOn && (PHONE.test(l) || NAME.test(l))) break;
      const value = l.replace(BARE, '');
      // A printed form keeps its labels when nobody filled them: "Flat : Floor :".
      if (says(value.replace(EVERY_PART, ''))) parts.push(value);
    }
  }
  // Near the address or the name, so that the shop's own number at the end isn't taken.
  const near = at >= 0 ? at : lines.findIndex((l) => NAME.test(l));
  const block = near >= 0 ? lines.slice(Math.max(0, near - 5), near + 6) : [];
  let phone = '';
  let name = '';
  for (const l of block) {
    if (!phone && PHONE.test(l)) {
      const number = /[+0-9٠-٩][0-9٠-٩ -]{9,}/.exec(l.replace(PHONE, ''))?.[0];
      phone = (number && normalizeEgyptPhone(number)) || '';
    }
    const who = NAME.test(l) ? l.replace(NAME, '').trim() : '';
    if (!name && /\p{L}{2}/u.test(who) && !/[0-9٠-٩:]/.test(who) && !NOBODY.test(who)) name = who;
  }
  return {
    address: parts
      .join('، ')
      .replace(/\s*[.،]+(?=،|$)/g, '')
      .trim(),
    phone,
    name,
  };
}

/** The place an address names: its street or its landmark, the nearest to the shop when there are several. */
export function placeInAddress(
  index: PlaceIndex,
  address: string,
  near: { lat: number; lng: number },
): Place | null {
  for (const part of address.split(/[،,\n–]| - /)) {
    const words = addressWords(part);
    const street = words.indexOf('شارع');
    if (street < 0) continue;
    // "228 شارع احمد عرابي خلف البنك": as many words of the name as the list knows.
    for (let n = Math.min(4, words.length - street - 1); n > 0; n--) {
      const [found] = suggestPlaces(index, words.slice(street, street + 1 + n).join(' '), near, 1);
      if (found?.kind === 'street' || found?.kind === 'saved') return found;
    }
  }
  return null;
}
