import { deliveredRate, fillReportDays, minutesAr, type AdminReport } from './report';
import { color as colors } from './tokens';
import { buildXlsx, columnName, type Cell, type CellStyle, type Sheet } from './xlsx';

const WEEKDAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

const INT = '#,##0';
const MONEY = '#,##0.00 "ج.م"';
const MINUTES = '#,##0.0';
const PERCENT = '0%';
const DATE = 'dd/mm/yyyy';

const title: CellStyle = { font: { bold: true, size: 18, color: colors.onSign }, fill: colors.sign };
const subtitle: CellStyle = { font: { size: 11, color: colors.onSign }, fill: colors.signDeep };
const section: CellStyle = { font: { bold: true, size: 13, color: colors.signDeep }, fill: colors.signTint };
const note: CellStyle = { font: { italic: true, size: 9, color: colors.muted } };
const head: CellStyle = { font: { bold: true, color: colors.onSign }, fill: colors.sign, align: 'center', wrap: true };

/** 19/12/2026 */
const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** The number Excel keeps for a date. */
const serial = (iso: string) => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;
const num = (v: number | string | null | undefined) => (v == null ? null : Number(v));

type Column = {
  title: string;
  width: number;
  format?: string;
  align?: CellStyle['align'];
  /** What the totals row holds: the sum of the rows, or a cell worked out for it. */
  total?: 'sum' | ((totalRow: number) => Cell);
};

type Value = string | number | null | ((row: number) => { f: string; v: string | number });

/** A banner, a header row with filters, banded rows and a totals row. */
function table(name: string, period: string, columns: Column[], rows: Value[][], empty: string): Sheet {
  const last = columnName(columns.length - 1);
  const banner = (value: string, s: CellStyle, height: number) => ({
    height,
    cells: columns.map((_, i): Cell => ({ v: i === 0 ? value : null, s })),
  });
  const sheet: Sheet = {
    name,
    widths: columns.map((c) => c.width),
    rows: [banner(name, title, 30), banner(period, subtitle, 20), { cells: columns.map((c): Cell => ({ v: c.title, s: head })), height: 26 }],
    merges: [`A1:${last}1`, `A2:${last}2`],
    freeze: 3,
  };
  const first = 4;
  const cellStyle = (c: Column): CellStyle => ({ format: c.format, align: c.align, line: colors.line });

  rows.forEach((values, r) => {
    const row = first + r;
    sheet.rows.push({
      height: 20,
      cells: columns.map((c, i): Cell => {
        const value = values[i] ?? null;
        const s: CellStyle = { ...cellStyle(c), fill: r % 2 ? colors.ground : undefined };
        return typeof value === 'function' ? { ...value(row), s } : { v: value, s };
      }),
    });
  });

  if (!rows.length) {
    sheet.rows.push({ height: 20, cells: [{ v: empty, s: note }] });
    sheet.merges!.push(`A${first}:${last}${first}`);
    return sheet;
  }

  const end = first + rows.length - 1;
  const totalRow = end + 1;
  sheet.filter = `A3:${last}${end}`;
  sheet.rows.push({
    height: 22,
    cells: columns.map((c, i): Cell => {
      const s: CellStyle = { ...cellStyle(c), font: { bold: true, color: colors.signDeep }, fill: colors.signTint };
      if (i === 0) return { v: 'الإجمالي', s: { ...s, format: undefined } };
      if (c.total === 'sum') {
        const letter = columnName(i);
        const sum = rows.reduce((a, values) => a + (typeof values[i] === 'number' ? (values[i] as number) : 0), 0);
        // SUBTOTAL follows the filter: it adds only the rows still showing.
        return { f: `SUBTOTAL(109,${letter}${first}:${letter}${end})`, v: sum, s };
      }
      if (c.total) return { ...c.total(totalRow), s };
      return { v: null, s };
    }),
  });
  return sheet;
}

/** delivered ÷ orders as a live formula; blank when there were no orders. */
const rate = (orders: string, delivered: string, o: number, d: number) => (row: number) => ({
  f: `IF(${orders}${row}=0,"",${delivered}${row}/${orders}${row})`,
  v: o ? d / o : '',
});

function summary(report: AdminReport, period: string, madeOn: string): Sheet {
  const t = report.totals;
  const sheet: Sheet = { name: 'الملخص', widths: [40, 24, 18], rows: [], merges: [] };
  const add = (cells: Cell[], height = 21) => sheet.rows.push({ cells, height });
  const wide = (value: string, s: CellStyle, height: number) => {
    add([{ v: value, s }, { s }, { s }], height);
    sheet.merges!.push(`A${sheet.rows.length}:C${sheet.rows.length}`);
  };
  const label: CellStyle = { line: colors.line };
  const value = (format?: string): CellStyle => ({ format, align: 'center', line: colors.line, font: { bold: true } });
  const fact = (name: string, v: string | number, format?: string, extra?: Cell) =>
    add([{ v: name, s: label }, { v, s: value(format) }, extra ?? { s: label }]);

  wide('تقرير مشاوير', title, 34);
  wide(period, subtitle, 22);
  wide(`اتعمل يوم ${day(madeOn)}`, note, 18);
  add([], 8);

  wide('الأوردرات', section, 24);
  const ordersRow = sheet.rows.length + 1;
  fact('كل الأوردرات', t.orders, INT);
  const delivered = deliveredRate(t);
  fact('اتسلّم', t.delivered, INT, {
    f: `IF(B${ordersRow}=0,"",B${ordersRow + 1}/B${ordersRow})`,
    v: delivered == null ? '' : t.delivered / t.orders,
    s: { format: PERCENT, align: 'center', line: colors.line, font: { color: colors.success, bold: true } },
  });
  fact('اتلغى', t.cancelled, INT);
  fact('لسه شغالة', t.open, INT);
  fact('متوسط لحد ما طيار يقبل', minutesAr(t.avg_accept_min));
  fact('متوسط من الطلب للتسليم', minutesAr(t.avg_delivery_min));
  add([], 8);

  wide('دخل مشاوير', section, 24);
  add([{ v: 'البند', s: head }, { v: 'العدد', s: head }, { v: 'المبلغ', s: head }]);
  const first = sheet.rows.length + 1;
  const { income } = report;
  const line = (name: string, count: number, amount: number) =>
    add([{ v: name, s: label }, { v: count, s: value(INT) }, { v: amount, s: value(MONEY) }]);
  line('اشتراكات المحلات', Number(income.subscriptions_count), Number(income.subscriptions));
  line('رسوم الطيارين اليومية', Number(income.day_passes_count), Number(income.day_passes));
  const total: CellStyle = { font: { bold: true, size: 13, color: colors.signDeep }, fill: colors.signTint };
  add(
    [
      { v: 'إجمالي دخل مشاوير', s: total },
      { s: total },
      { f: `SUM(C${first}:C${first + 1})`, v: Number(income.subscriptions) + Number(income.day_passes), s: { ...total, format: MONEY, align: 'center' } },
    ],
    24,
  );
  add([], 8);
  add([{ v: 'رسوم التوصيل (بتروح للطيارين كلها)', s: label }, { s: label }, { v: Number(t.delivery_fees), s: value(MONEY) }]);
  return sheet;
}

/** The reports page as an Excel file: a summary, then a sheet each for days, shops and couriers. */
export function reportXlsx(report: AdminReport, madeOn: string): Uint8Array<ArrayBuffer> {
  const { from, to, totals } = report;
  const period = from === to ? `يوم ${day(from)}` : `من ${day(from)} لحد ${day(to)}`;

  const days = table(
    'الأيام',
    period,
    [
      { title: 'التاريخ', width: 16, format: DATE },
      { title: 'اليوم', width: 14 },
      { title: 'أوردرات', width: 12, format: INT, align: 'center', total: 'sum' },
      { title: 'اتسلّم', width: 12, format: INT, align: 'center', total: 'sum' },
      { title: 'اتلغى', width: 12, format: INT, align: 'center', total: 'sum' },
      {
        title: 'نسبة التسليم',
        width: 14,
        format: PERCENT,
        align: 'center',
        total: (row) => rate('C', 'D', totals.orders, totals.delivered)(row),
      },
    ],
    fillReportDays(report.days, from, to).map((d) => [
      serial(d.day),
      WEEKDAYS[new Date(`${d.day}T00:00:00Z`).getUTCDay()]!,
      d.orders,
      d.delivered,
      d.cancelled,
      rate('C', 'D', d.orders, d.delivered),
    ]),
    'مفيش أيام في الفترة دي.',
  );

  const shops = table(
    'المحلات',
    period,
    [
      { title: 'المحل', width: 32 },
      { title: 'أوردرات', width: 12, format: INT, align: 'center', total: 'sum' },
      { title: 'اتسلّم', width: 12, format: INT, align: 'center', total: 'sum' },
      { title: 'اتلغى', width: 12, format: INT, align: 'center', total: 'sum' },
      {
        title: 'نسبة التسليم',
        width: 14,
        format: PERCENT,
        align: 'center',
        total: (row) => rate('B', 'C', totals.orders, totals.delivered)(row),
      },
      {
        title: 'متوسط التوصيل (دقيقة)',
        width: 18,
        format: MINUTES,
        align: 'center',
        total: () => ({ v: num(totals.avg_delivery_min) }),
      },
    ],
    report.shops.map((s) => [s.name, s.orders, s.delivered, s.cancelled, rate('B', 'C', s.orders, s.delivered), num(s.avg_delivery_min)]),
    'مفيش أوردرات في الفترة دي.',
  );

  const couriers = table(
    'الطيارين',
    period,
    [
      { title: 'الطيار', width: 30 },
      { title: 'اللوحة', width: 14, align: 'center' },
      { title: 'وصّل', width: 12, format: INT, align: 'center', total: 'sum' },
      { title: 'رسوم التوصيل', width: 18, format: MONEY, align: 'center', total: 'sum' },
      { title: 'متوسط المشوار (دقيقة)', width: 18, format: MINUTES, align: 'center' },
    ],
    report.couriers.map((c) => [c.name || 'من غير اسم', c.plate || '', c.delivered, Number(c.fees), num(c.avg_delivery_min)]),
    'محدش وصّل أوردرات في الفترة دي.',
  );
  couriers.rows.push({ height: 18, cells: [{ v: 'متوسط المشوار من استلام الأوردر من المحل لحد التسليم.', s: note }] });
  couriers.merges!.push(`A${couriers.rows.length}:E${couriers.rows.length}`);

  return buildXlsx([summary(report, period, madeOn), days, shops, couriers]);
}

export function reportFileName(from: string, to: string): string {
  return from === to ? `تقرير مشاوير ${from}.xlsx` : `تقرير مشاوير ${from} - ${to}.xlsx`;
}
