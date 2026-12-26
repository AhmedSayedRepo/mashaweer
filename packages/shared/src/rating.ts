// Kept free of imports: apps/landing/build.mjs copies this function into the customer's page.
// So this is the same lookup as tr in ./i18n, written out again.
function tr(ar: string, ...values: unknown[]): string {
  const words = (globalThis as { mashaweerWords?: Record<string, string> }).mashaweerWords;
  return (words?.[ar] ?? ar).replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? ''));
}

/** What customers think of a courier: "4.8 من 5 (12 تقييم)". */
export function ratingAr(average: number | null, ratings: number): string {
  if (!ratings || average === null) return tr('لسه من غير تقييمات');
  const count = ratings === 1 ? tr('تقييم واحد') : ratings === 2 ? tr('تقييمين') : ratings <= 10 ? tr('{0} تقييمات', ratings) : tr('{0} تقييم', ratings);
  return tr('{0} من 5 ({1})', average, count);
}
