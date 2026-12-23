// Kept free of imports: apps/landing/build.mjs copies these two functions into the customer's page.

/** 1 -> "دقيقة", 7 -> "7 دقايق", 75 -> "ساعة و 15 دقيقة". */
export function durationAr(minutes: number): string {
  const mins = (n: number) => (n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n <= 10 ? `${n} دقايق` : `${n} دقيقة`);
  if (minutes < 60) return mins(minutes);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  return m ? `${hours} و ${mins(m)}` : hours;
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
  if (low < 2 || low === high || high >= 60) return `خلال ${durationAr(high)}`;
  return `خلال ${low} لـ ${durationAr(high)}`;
}
