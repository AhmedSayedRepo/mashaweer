import { describe, expect, it } from 'vitest';
import type { AdminReport } from './report';
import { reportFileName, reportXlsx } from './report-xlsx';
import { columnName } from './xlsx';

const report: AdminReport = {
  from: '2026-12-19',
  to: '2026-12-21',
  totals: { orders: 3, delivered: 2, cancelled: 1, open: 0, delivery_fees: 50, avg_accept_min: 2, avg_delivery_min: 20 },
  days: [{ day: '2026-12-20', orders: 3, delivered: 2, cancelled: 1 }],
  shops: [{ id: 's', name: '=محل <1> & "2"', orders: 3, delivered: 2, cancelled: 1, avg_delivery_min: 20 }],
  couriers: [{ id: 'c', name: '', plate: '', delivered: 2, fees: 50, avg_delivery_min: null }],
  income: { subscriptions: 600, subscriptions_count: 1, day_passes: 20, day_passes_count: 2 },
};

// The zip stores its parts uncompressed, so the XML can be read straight out of the bytes.
const text = (r: AdminReport) => new TextDecoder().decode(reportXlsx(r, '2026-12-21'));

describe('report Excel file', () => {
  it('is a zip with a right-to-left sheet for each part of the page', () => {
    const file = text(report);
    expect(file.startsWith('PK')).toBe(true);
    for (const name of ['الملخص', 'الأيام', 'المحلات', 'الطيارين']) expect(file).toContain(`<sheet name="${name}"`);
    expect(file.match(/rightToLeft="1"/g)).toHaveLength(4);
  });

  it('writes names as text and totals as formulas', () => {
    const file = text(report);
    expect(file).toContain('t="inlineStr"><is><t xml:space="preserve">=محل &lt;1&gt; &amp; &quot;2&quot;</t>');
    expect(file).toContain('<f>SUBTOTAL(109,C4:C6)</f><v>3</v>');
    expect(file).toContain('<f>SUM(C15:C16)</f><v>620</v>');
  });

  it('copes with a period that had nothing', () => {
    const file = text({ ...report, days: [], shops: [], couriers: [] });
    expect(file).toContain('مفيش أوردرات في الفترة دي.');
    expect(file).not.toContain('undefined');
    expect(file).not.toContain('NaN');
  });

  it('names columns and files', () => {
    expect(columnName(0)).toBe('A');
    expect(columnName(27)).toBe('AB');
    expect(reportFileName('2026-12-19', '2026-12-21')).toBe('تقرير مشاوير 2026-12-19 - 2026-12-21.xlsx');
    expect(reportFileName('2026-12-21', '2026-12-21')).toBe('تقرير مشاوير 2026-12-21.xlsx');
  });
});
