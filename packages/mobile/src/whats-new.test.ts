import type { Release } from '@mashaweer/shared';
import { describe, expect, it } from 'vitest';
import { releaseNotes, SMALL_FIXES, whatsNew } from './whats-new';

const releases: Release[] = [
  { n: 3, date: '2026-12-24', courier: ['ج'] },
  { n: 2, date: '2026-12-23', shop: ['ب'] },
  { n: 1, date: '2026-12-22', shop: ['أ'], courier: ['د'] },
];
const at = (seen: Parameters<typeof whatsNew>[0]['seen'], updateId: string | null, embedded = false) =>
  whatsNew({ seen, updateId, embedded, app: 'shop', releases });

describe('after an update', () => {
  it('says nothing the first time the app is installed', () => {
    expect(at(null, 'u1', true)).toBeNull();
  });
  it('shows what is new to someone who had the app before this message existed', () => {
    expect(at(null, 'u1')).toEqual(['ب', 'أ']);
  });
  it('says nothing when the same version is opened again', () => {
    expect(at({ n: 3, updateId: 'u1' }, 'u1')).toBeNull();
  });
  it('shows everything the phone missed, newest first', () => {
    expect(at({ n: 0, updateId: 'u1' }, 'u4')).toEqual(['ب', 'أ']);
    expect(at({ n: 1, updateId: 'u1' }, 'u4')).toEqual(['ب']);
  });
  it('says small fixes when nothing in it is for this app', () => {
    expect(at({ n: 2, updateId: 'u1' }, 'u2')).toEqual([SMALL_FIXES]);
  });
  it('also after installing a newer build by hand', () => {
    expect(at({ n: 1, updateId: 'u1' }, 'u9', true)).toEqual(['ب']);
  });
});

it('lists the old notes of one app only', () => {
  expect(releaseNotes('courier', releases).map((r) => r.items)).toEqual([['ج'], ['د']]);
});
