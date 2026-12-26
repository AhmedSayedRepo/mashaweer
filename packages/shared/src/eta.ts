// Kept free of imports: apps/landing/build.mjs copies these two functions into the customer's page.
// So this is the same lookup as tr in ./i18n, written out again.
function tr(ar: string, ...values: unknown[]): string {
  const words = (globalThis as { mashaweerWords?: Record<string, string> }).mashaweerWords;
  return (words?.[ar] ?? ar).replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? ''));
}

/** 1 -> "دقيقة", 7 -> "7 دقايق", 75 -> "ساعة و 15 دقيقة". */
export function durationAr(minutes: number): string {
  const mins = (n: number) => (n === 1 ? tr('دقيقة') : n === 2 ? tr('دقيقتين') : n <= 10 ? tr('{0} دقايق', n) : tr('{0} دقيقة', n));
  if (minutes < 60) return mins(minutes);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 1 ? tr('ساعة') : h === 2 ? tr('ساعتين') : h <= 10 ? tr('{0} ساعات', h) : tr('{0} ساعة', h);
  return m ? tr('{0} و {1}', hours, mins(m)) : hours;
}

/** The time left until something arrives: "خلال 12 لـ 18 دقيقة". Null once the whole range has passed: it is late. */
export function etaAr(from: string, to: string, now: number = Date.now()): string | null {
  let low = Math.floor((Date.parse(from) - now) / 60000);
  let high = Math.ceil((Date.parse(to) - now) / 60000);
  if (high <= 0) return null;
  // Far away, single minutes would promise more than we know.
  if (high > 20) {
    low = Math.floor(low / 5) * 5;
    high = Math.ceil(high / 5) * 5;
  }
  if (low < 2 || low === high || high >= 60) return tr('خلال {0}', durationAr(high));
  return tr('خلال {0} لـ {1}', low, durationAr(high));
}
