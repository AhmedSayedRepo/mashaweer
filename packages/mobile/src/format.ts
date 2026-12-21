let dateFmt: Intl.DateTimeFormat | null = null;
try {
  dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
} catch {
  dateFmt = null;
}

/** 2026-12-23 -> "23 ديسمبر 2026" (falls back to the ISO date if the device has no Arabic dates). */
export function formatDate(iso: string) {
  if (!dateFmt) return iso;
  return dateFmt.format(new Date(`${iso}T00:00:00Z`));
}

/** Egyptian Arabic count of days: يوم / يومين / 3 أيام / 11 يوم. */
export function daysAr(n: number) {
  if (n === 1) return 'يوم';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}
