import { normalizeEgyptPhone, toWesternDigits } from './phone';

export type ImportedCustomer = { phone: string; name: string; address: string };

/** Splits CSV text into rows. Handles quotes, "" escapes, CRLF, a BOM, and , ; or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const HEADERS = {
  phone: ['phone', 'mobile', 'tel', 'telephone', 'number', 'موبايل', 'الموبايل', 'تليفون', 'التليفون', 'رقم', 'الرقم', 'هاتف', 'الهاتف', 'رقم الموبايل', 'رقم التليفون', 'رقم الهاتف'],
  name: ['name', 'customer', 'customer name', 'اسم', 'الاسم', 'العميل', 'اسم العميل'],
  address: ['address', 'العنوان', 'عنوان'],
} as const;

const norm = (s: string) => s.trim().toLowerCase().replace(/[_\-]+/g, ' ');

/**
 * Reads customers from a CSV export (a cashier system or Excel "Save as CSV"). Finds the
 * phone, name and address columns by their headers (Arabic or English); without headers it
 * takes the column that holds phone numbers and reads name and address around it.
 */
export function parseCustomersCsv(text: string): { customers: ImportedCustomer[]; skipped: number } {
  const rows = parseCsv(text);
  if (rows.length === 0) return { customers: [], skipped: 0 };

  const header = (rows[0] ?? []).map(norm);
  const find = (names: readonly string[]) => header.findIndex((h) => names.includes(h));
  let phoneCol = find(HEADERS.phone);
  let nameCol = find(HEADERS.name);
  let addressCol = find(HEADERS.address);
  let body = rows;
  if (phoneCol >= 0) body = rows.slice(1);
  else {
    // No header: the phone column is the one where most cells are phone numbers.
    const width = Math.max(...rows.map((r) => r.length));
    let best = -1;
    let bestHits = 0;
    for (let c = 0; c < width; c++) {
      const hits = rows.filter((r) => normalizeEgyptPhone(r[c] ?? '')).length;
      if (hits > bestHits) {
        best = c;
        bestHits = hits;
      }
    }
    if (best < 0) return { customers: [], skipped: rows.length };
    phoneCol = best;
    const others = [...Array(width).keys()].filter((c) => c !== best);
    nameCol = others[0] ?? -1;
    addressCol = others[1] ?? -1;
  }

  const byPhone = new Map<string, ImportedCustomer>();
  let skipped = 0;
  for (const r of body) {
    const phone = normalizeEgyptPhone(r[phoneCol] ?? '');
    if (!phone) {
      skipped++;
      continue;
    }
    byPhone.set(phone, {
      phone,
      name: (nameCol >= 0 ? (r[nameCol] ?? '') : '').trim(),
      address: (addressCol >= 0 ? (r[addressCol] ?? '') : '').trim(),
    });
  }
  return { customers: [...byPhone.values()], skipped };
}

type Searchable = { phone: string; name: string; address: string };

/** Customers matching what the shop typed: digits match the phone (01… or +20… alike), words the name or address. */
export function searchCustomers<T extends Searchable>(list: T[], query: string, limit = 6): T[] {
  const q = toWesternDigits(query).trim().toLowerCase();
  if (!q) return [];
  const digits = q.replace(/\D/g, '');
  const local = digits.replace(/^(0020|20|0)/, '');
  return list
    .filter((c) => {
      if (digits.length >= 3 && local && c.phone.replace(/^\+20/, '').includes(local)) return true;
      return c.name.toLowerCase().includes(q) || c.address.toLowerCase().includes(q);
    })
    .slice(0, limit);
}

/** What the customer book puts in a new order. */
export type CustomerFill = { name: string; address: string; pin: { lat: number; lng: number } | null };

const samePin = (a: CustomerFill['pin'], b: CustomerFill['pin']) => a === b || (!!a && !!b && a.lat === b.lat && a.lng === b.lng);

/**
 * The order's fields when the customer changes. What came from the customer before (`last`) leaves with
 * them, so nobody's order goes to someone else's address. What the shop typed itself stays, unless it
 * chose the customer from the list (`chosen`).
 */
export function fillFromCustomer(now: CustomerFill, last: CustomerFill | null, next: CustomerFill | null, chosen = false): CustomerFill {
  const mine: CustomerFill = {
    name: last && now.name === last.name ? '' : now.name,
    address: last && now.address === last.address ? '' : now.address,
    pin: last && samePin(now.pin, last.pin) ? null : now.pin,
  };
  if (!next) return mine;
  if (chosen) return { name: next.name || mine.name, address: next.address || mine.address, pin: next.pin ?? mine.pin };
  // Another address than the saved one: the saved pin is not its door.
  const elsewhere = !!mine.address.trim() && mine.address.trim() !== next.address;
  return { name: mine.name || next.name, address: mine.address || next.address, pin: mine.pin ?? (elsewhere ? null : next.pin) };
}
