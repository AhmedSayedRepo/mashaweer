import { cairoToday, reportFileName, reportXlsx, XLSX_MIME } from '@mashaweer/shared';
import { type NextRequest } from 'next/server';
import { resolveRange } from '@/components/range-picker';
import { loadReport } from '@/lib/data';

/** The reports page's range as an Excel file. The database gives the report to admins only. */
export async function GET(request: NextRequest) {
  const today = cairoToday();
  const range = resolveRange(Object.fromEntries(request.nextUrl.searchParams), today);
  const { report, error } = await loadReport(range.from, range.to);
  if (error || !report) return new Response('مقدرناش نجهّز الملف. ارجع لصفحة التقارير وجرّب تاني.', { status: 502 });
  return new Response(reportXlsx(report, today), {
    headers: {
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="mashaweer-report-${range.from}_${range.to}.xlsx"; filename*=UTF-8''${encodeURIComponent(reportFileName(range.from, range.to))}`,
      'Cache-Control': 'no-store',
    },
  });
}
