// Kept free of imports: apps/landing/build.mjs copies this function into the customer's page.

/** What customers think of a courier: "4.8 من 5 (12 تقييم)". */
export function ratingAr(average: number | null, ratings: number): string {
  if (!ratings || average === null) return 'لسه من غير تقييمات';
  const count = ratings === 1 ? 'تقييم واحد' : ratings === 2 ? 'تقييمين' : ratings <= 10 ? `${ratings} تقييمات` : `${ratings} تقييم`;
  return `${average} من 5 (${count})`;
}
