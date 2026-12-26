import type { AutoLogout } from '@mashaweer/shared';
import { expect, it } from 'vitest';
import { idleCheck } from './idle-check';

const on: AutoLogout = { shop: true, courier: true, admin: true, idleMin: 60, from: 0, to: 0 };
const off: AutoLogout = { ...on, shop: false };
const offline = async () => {
  throw new Error('no network');
};
const check = (more: Partial<Parameters<typeof idleCheck>[0]>) =>
  idleCheck({ due: (s) => !!s?.shop, known: undefined, atWork: false, ask: async () => on, busy: async () => false, ...more });

it('signs out whoever is not in the middle of work', async () => {
  expect(await check({})).toBe('out');
  expect(await check({ busy: async () => true })).toBe('in');
});

it('takes the setting of now over the one it knows', async () => {
  expect(await check({ known: off })).toBe('out');
  expect(await check({ known: on, ask: async () => off })).toBe('in');
  expect(await check({ known: on, ask: async () => null })).toBe('in');
});

it('does not decide when nobody answers', async () => {
  expect(await check({ ask: offline, busy: offline })).toBe('unknown');
  expect(await check({ ask: async () => undefined })).toBe('unknown');
  expect(await check({ ask: offline, known: on, busy: offline })).toBe('unknown');
});

it('uses what the phone knows when it is offline', async () => {
  expect(await check({ ask: offline, busy: offline, known: off })).toBe('in');
  expect(await check({ ask: offline, busy: offline, known: null })).toBe('in');
  // The admin app has no work to ask about.
  expect(await check({ ask: offline, known: on })).toBe('out');
});

it('leaves a courier on shift alone without a network', async () => {
  expect(await check({ ask: offline, busy: offline, atWork: true })).toBe('in');
  expect(await check({ ask: offline, busy: offline, known: on, atWork: true })).toBe('in');
  // The server's word counts over the phone's.
  expect(await check({ atWork: true })).toBe('out');
});
