import { expect, it } from 'vitest';
import { EXIT_WINDOW_MS, onBackPress } from './exit-guard';

it('goes to the page before when there is one', () => {
  expect(onBackPress(true, 0, 10_000)).toBe('back');
});
it('leaves only on a second press soon after the first', () => {
  expect(onBackPress(false, 0, 10_000)).toBe('hint');
  expect(onBackPress(false, 10_000, 11_000)).toBe('exit');
  expect(onBackPress(false, 10_000, 10_000 + EXIT_WINDOW_MS)).toBe('hint');
});
