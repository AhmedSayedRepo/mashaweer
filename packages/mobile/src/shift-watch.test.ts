import { expect, it, vi } from 'vitest';
import { SHIFT_CHECK_MS, createShiftWatch } from './shift-watch';

it('is over only off shift with nothing in hand', async () => {
  const read = vi.fn();
  const watch = createShiftWatch(read);
  read.mockResolvedValueOnce({ onShift: false, carrying: false });
  expect(await watch.over()).toBe(true);
  read.mockResolvedValueOnce({ onShift: false, carrying: true });
  expect(await watch.over()).toBe(false);
  read.mockResolvedValueOnce({ onShift: true, carrying: false });
  expect(await watch.over()).toBe(false);
});

it('keeps tracking when the server cannot say', async () => {
  expect(await createShiftWatch(async () => null).over()).toBe(false);
  expect(await createShiftWatch(async () => Promise.reject(new Error('offline'))).over()).toBe(false);
});

it('asks at most once in five minutes', async () => {
  const read = vi.fn(async () => ({ onShift: false, carrying: false }));
  let time = 0;
  const watch = createShiftWatch(read, () => time);
  expect(await watch.overIfDue()).toBe(true);
  time = SHIFT_CHECK_MS - 1;
  expect(await watch.overIfDue()).toBe(false);
  expect(read).toHaveBeenCalledTimes(1);
  time = SHIFT_CHECK_MS;
  expect(await watch.overIfDue()).toBe(true);
  expect(read).toHaveBeenCalledTimes(2);
});
