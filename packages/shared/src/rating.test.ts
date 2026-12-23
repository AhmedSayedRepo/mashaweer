import { expect, it } from 'vitest';
import { ratingAr } from './rating';

it('says the average and how many rated', () => {
  expect(ratingAr(null, 0)).toBe('لسه من غير تقييمات');
  expect(ratingAr(5, 1)).toBe('5 من 5 (تقييم واحد)');
  expect(ratingAr(4.5, 2)).toBe('4.5 من 5 (تقييمين)');
  expect(ratingAr(4.3, 7)).toBe('4.3 من 5 (7 تقييمات)');
  expect(ratingAr(4.8, 12)).toBe('4.8 من 5 (12 تقييم)');
});
