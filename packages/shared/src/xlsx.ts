/**
 * A small .xlsx writer: styled right-to-left sheets, no libraries, so it runs the same in the
 * dashboard and on the phone. The file is a zip with the parts stored uncompressed.
 */

export type CellStyle = {
  font?: { bold?: boolean; italic?: boolean; size?: number; color?: string };
  /** Background colour, as #RRGGBB. */
  fill?: string;
  /** An Excel number format, e.g. `#,##0`. */
  format?: string;
  align?: 'start' | 'center' | 'end';
  wrap?: boolean;
  /** A thin line under the cell. */
  line?: string;
};

export type Cell = {
  v?: string | number | null;
  /** A formula without the leading `=`. `v` is then the result, shown by readers that don't calculate. */
  f?: string;
  s?: CellStyle;
} | null;

export type Sheet = {
  name: string;
  /** Column widths, in characters. */
  widths: number[];
  rows: { cells: Cell[]; height?: number }[];
  merges?: string[];
  /** Rows kept in view while scrolling, and repeated on each printed page. */
  freeze?: number;
  /** The range that gets filter arrows, e.g. `A3:D10`. */
  filter?: string;
};

const FONT = 'Arial';

const esc = (s: string) =>
  s
    // Characters XML can't hold at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const argb = (hex: string) => `FF${hex.replace('#', '').toUpperCase()}`;

/** 0 -> A, 27 -> AB. */
export function columnName(index: number): string {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** Collects the distinct styles used and writes styles.xml for them. */
function styleBook() {
  const fonts = [`<font><sz val="11"/><name val="${FONT}"/></font>`];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const formats: string[] = [];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const seen = new Map<string, number>();

  const indexIn = (list: string[], xml: string) => {
    const at = list.indexOf(xml);
    return at >= 0 ? at : list.push(xml) - 1;
  };

  function id(s: CellStyle | undefined): number {
    if (!s) return 0;
    const key = JSON.stringify(s);
    const known = seen.get(key);
    if (known != null) return known;
    const f = s.font ?? {};
    const fontId = indexIn(
      fonts,
      `<font>${f.bold ? '<b/>' : ''}${f.italic ? '<i/>' : ''}<sz val="${f.size ?? 11}"/>${f.color ? `<color rgb="${argb(f.color)}"/>` : ''}<name val="${FONT}"/></font>`,
    );
    const fillId = s.fill
      ? indexIn(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.fill)}"/><bgColor indexed="64"/></patternFill></fill>`)
      : 0;
    const borderId = s.line
      ? indexIn(borders, `<border><left/><right/><top/><bottom style="thin"><color rgb="${argb(s.line)}"/></bottom><diagonal/></border>`)
      : 0;
    const numFmtId = s.format ? 164 + indexIn(formats, s.format) : 0;
    // In a right-to-left sheet Excel's "right" is the reading start.
    const horizontal = s.align === 'center' ? 'center' : s.align === 'end' ? 'left' : 'right';
    const xf =
      `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">` +
      `<alignment horizontal="${horizontal}" vertical="center" readingOrder="2"${s.wrap ? ' wrapText="1"' : ''}${s.align === 'center' ? '' : ' indent="1"'}/></xf>`;
    const n = xfs.push(xf) - 1;
    seen.set(key, n);
    return n;
  }

  const list = (tag: string, items: string[]) => `<${tag} count="${items.length}">${items.join('')}</${tag}>`;
  const xml = () =>
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    (formats.length ? list('numFmts', formats.map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(code)}"/>`)) : '') +
    list('fonts', fonts) +
    list('fills', fills) +
    list('borders', borders) +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    list('cellXfs', xfs) +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  return { id, xml };
}

function cellXml(cell: Cell, ref: string, styleId: (s?: CellStyle) => number): string {
  if (!cell) return '';
  const style = styleId(cell.s);
  const at = `r="${ref}"${style ? ` s="${style}"` : ''}`;
  const { v, f } = cell;
  if (f) {
    if (typeof v === 'string') return `<c ${at} t="str"><f>${esc(f)}</f><v>${esc(v)}</v></c>`;
    return `<c ${at}><f>${esc(f)}</f>${v == null ? '' : `<v>${v}</v>`}</c>`;
  }
  if (typeof v === 'number' && Number.isFinite(v)) return `<c ${at}><v>${v}</v></c>`;
  // Text is written as text, so a name that starts with "=" never runs as a formula.
  if (typeof v === 'string' && v !== '') return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  return `<c ${at}/>`;
}

function sheetXml(sheet: Sheet, styleId: (s?: CellStyle) => number): string {
  const rows = sheet.rows
    .map((row, r) => {
      const height = row.height ? ` ht="${row.height}" customHeight="1"` : '';
      return `<row r="${r + 1}"${height}>${row.cells.map((c, i) => cellXml(c, `${columnName(i)}${r + 1}`, styleId)).join('')}</row>`;
    })
    .join('');
  const pane = sheet.freeze
    ? `<pane ySplit="${sheet.freeze}" topLeftCell="A${sheet.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>`
    : '';
  return (
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0">${pane}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="18" customHeight="1"/>' +
    `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${rows}</sheetData>` +
    (sheet.filter ? `<autoFilter ref="${sheet.filter}"/>` : '') +
    (sheet.merges?.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '') +
    '<printOptions horizontalCentered="1"/>' +
    '<pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
    '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
    '</worksheet>'
  );
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip archive of the files, stored as they are. */
function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts = files.map(([name, text]) => {
    const data = encoder.encode(text);
    return { name: encoder.encode(name), data, crc: crc32(data) };
  });
  const size = parts.reduce((n, p) => n + 30 + 46 + 2 * p.name.length + p.data.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => {
    view.setUint16(at, v, true);
    at += 2;
  };
  const u32 = (v: number) => {
    view.setUint32(at, v, true);
    at += 4;
  };
  const bytes = (b: Uint8Array) => {
    out.set(b, at);
    at += b.length;
  };
  // Version, flags (UTF-8 names), method (stored), time, date (1 Jan 1980), checksum and sizes.
  const common = (p: (typeof parts)[number]) => {
    u16(20);
    u16(0x0800);
    u16(0);
    u16(0);
    u16(0x21);
    u32(p.crc);
    u32(p.data.length);
    u32(p.data.length);
    u16(p.name.length);
    u16(0);
  };

  const offsets = parts.map((p) => {
    const offset = at;
    u32(0x04034b50);
    common(p);
    bytes(p.name);
    bytes(p.data);
    return offset;
  });
  const directory = at;
  parts.forEach((p, i) => {
    u32(0x02014b50);
    u16(20);
    common(p);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(offsets[i]!);
    bytes(p.name);
  });
  const length = at - directory;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(parts.length);
  u16(parts.length);
  u32(length);
  u32(directory);
  u16(0);
  return out;
}

const PKG = 'http://schemas.openxmlformats.org/package/2006';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

export const XLSX_MIME = `${TYPE}.sheet`;

/** The bytes of an .xlsx file holding these sheets. */
export function buildXlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const styles = styleBook();
  const bodies = sheets.map((s) => sheetXml(s, styles.id));
  const printTitles = sheets
    .map((s, i) => (s.freeze ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(s.name)}'!$${s.freeze}:$${s.freeze}</definedName>` : ''))
    .join('');
  const files: [string, string][] = [
    [
      '[Content_Types].xml',
      `<Types xmlns="${PKG}/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('') +
        '</Types>',
    ],
    ['_rels/.rels', `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    [
      'xl/workbook.xml',
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}">` +
        '<bookViews><workbookView/></bookViews>' +
        `<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
        (printTitles ? `<definedNames>${printTitles}</definedNames>` : '') +
        '</workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${PKG}/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', styles.xml()],
    ...bodies.map((xml, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, xml]),
  ];
  return zip(files.map(([name, xml]) => [name, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`]));
}
