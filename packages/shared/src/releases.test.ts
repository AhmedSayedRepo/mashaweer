import { expect, it } from 'vitest';
import { RELEASES } from './releases';

it('numbers the releases one by one, newest first', () => {
  expect(RELEASES.map((r) => r.n)).toEqual(RELEASES.map((_, i) => RELEASES.length - i));
  for (const r of RELEASES) expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/);
});
