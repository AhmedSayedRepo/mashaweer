import { describe, expect, it } from 'vitest';
import { allowOnPress, oneAtATime, permissionStep } from './permission-step';

const none = { granted: false, canAskAgain: true, asked: false, pressed: false };

describe('asking for a permission', () => {
  it('asks by itself the first time only', () => {
    expect(permissionStep(none)).toBe('ask');
    expect(permissionStep({ ...none, asked: true })).toBe('wait');
  });
  it('asks again when the person presses the button', () => {
    expect(permissionStep({ ...none, asked: true, pressed: true })).toBe('ask');
  });
  it('opens the settings when Android no longer shows its prompt', () => {
    expect(permissionStep({ ...none, canAskAgain: false, asked: true, pressed: true })).toBe('settings');
    expect(permissionStep({ ...none, canAskAgain: false })).toBe('wait');
  });
  it('never asks once it is allowed', () => {
    for (const asked of [true, false]) for (const pressed of [true, false]) expect(permissionStep({ granted: true, canAskAgain: true, asked, pressed })).toBe('start');
  });
});

describe('one question at a time', () => {
  it('waits for the answer to the first one, even when it fails', async () => {
    const seen: string[] = [];
    let answer = () => {};
    const first = oneAtATime(async () => {
      seen.push('first');
      await new Promise<void>((r) => (answer = r));
      throw new Error('refused');
    });
    const second = oneAtATime(async () => seen.push('second'));
    await new Promise((r) => setTimeout(r));
    expect(seen).toEqual(['first']);
    answer();
    await expect(first).rejects.toThrow('refused');
    await second;
    expect(seen).toEqual(['first', 'second']);
  });
});

describe('allowOnPress', () => {
  const run = async (now: { granted: boolean; canAskAgain: boolean }, answer = false) => {
    const did: string[] = [];
    const ok = await allowOnPress({
      get: async () => now,
      request: async () => (did.push('ask'), { granted: answer }),
      settings: async () => void did.push('settings'),
    });
    return { ok, did };
  };
  it('goes on without a question when it is allowed', async () => {
    expect(await run({ granted: true, canAskAgain: true })).toEqual({ ok: true, did: [] });
  });
  it('asks while Android still shows the question', async () => {
    expect(await run({ granted: false, canAskAgain: true }, true)).toEqual({ ok: true, did: ['ask'] });
    expect(await run({ granted: false, canAskAgain: true })).toEqual({ ok: false, did: ['ask'] });
  });
  it('leads to the settings once Android no longer asks', async () => {
    expect(await run({ granted: false, canAskAgain: false })).toEqual({ ok: false, did: ['settings'] });
  });
});
