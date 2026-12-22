import { describe, expect, it } from 'vitest';
import { createPointSender, type Point, type SendResult } from './points';

const point = (n: number): Point => ({ lat: 29 + n / 1000, lng: 31, at: new Date(1_797_900_000_000 + n * 15_000).toISOString() });

/** A courier's phone: what is stored on it, and a server that can be out of reach. */
function phone(stored: { value: string | null } = { value: null }) {
  const live: Point[] = [];
  const late: Point[][] = [];
  const net: { result: SendResult; user: string | null | undefined } = { result: 'ok', user: 'me' };
  const sender = createPointSender({
    user: async () => net.user,
    sendLive: async (p) => (net.result === 'ok' && live.push(p), net.result),
    sendLate: async (ps) => (net.result === 'ok' && late.push(ps), net.result),
    load: async () => stored.value,
    save: async (v) => void (stored.value = v),
  });
  return { sender, live, late, net, stored };
}

describe('createPointSender', () => {
  it('sends a point right away when there is a network', async () => {
    const p = phone();
    await p.sender.add(point(1));
    expect(p.live).toEqual([point(1)]);
    expect(p.stored.value).toBeNull();
  });

  it('keeps points while offline and sends them all, in order, when the network is back', async () => {
    const p = phone();
    p.net.result = 'offline';
    await p.sender.add(point(1));
    await p.sender.add(point(2));
    p.net.result = 'ok';
    await p.sender.add(point(3));
    expect(p.late).toEqual([[point(1), point(2)]]);
    expect(p.live).toEqual([point(3)]);
    await p.sender.add(point(4));
    expect(p.late).toHaveLength(1);
  });

  it('still has them after the app was closed', async () => {
    const first = phone();
    first.net.result = 'offline';
    await first.sender.add(point(1));
    const second = phone(first.stored);
    await second.sender.add(point(2));
    expect(second.late).toEqual([[point(1)]]);
  });

  it('sends a long gap in parts the server accepts, and keeps only the newest 1000', async () => {
    const p = phone();
    p.net.result = 'offline';
    for (let i = 0; i < 1005; i++) await p.sender.add(point(i));
    p.net.result = 'ok';
    await p.sender.add(point(2000));
    expect(p.late.every((b) => b.length <= 500)).toBe(true);
    expect(p.late.flat()).toHaveLength(1000);
    expect(p.late.flat()[0]).toEqual(point(5));
  });

  it('drops points the server refuses instead of sending them forever', async () => {
    const p = phone();
    p.net.result = 'offline';
    await p.sender.add(point(1));
    p.net.result = 'refused';
    await p.sender.add(point(2));
    p.net.result = 'ok';
    await p.sender.add(point(3));
    expect(p.late).toEqual([]);
    expect(p.live).toEqual([point(3)]);
  });

  it('never sends one courier\'s points under another account', async () => {
    const p = phone();
    p.net.result = 'offline';
    await p.sender.add(point(1));
    p.net.user = 'someone else';
    p.net.result = 'ok';
    await p.sender.add(point(2));
    expect(p.late).toEqual([]);
    expect(p.live).toEqual([point(2)]);
  });

  it('keeps nothing when signed out', async () => {
    const p = phone();
    p.net.user = null;
    p.net.result = 'offline';
    await p.sender.add(point(1));
    expect(p.stored.value).toBeNull();
    expect(p.live).toEqual([]);
  });

  it('keeps points when the session expired and there is no network to renew it', async () => {
    const p = phone();
    p.net.result = 'offline';
    await p.sender.add(point(1));
    p.net.user = undefined;
    await p.sender.add(point(2));
    p.net.user = 'me';
    p.net.result = 'ok';
    await p.sender.add(point(3));
    expect(p.late.flat()).toEqual([point(1), point(2)]);
  });

  it('knows whose points they are even if the session expired before the network went', async () => {
    const p = phone();
    await p.sender.add(point(1));
    p.net.user = undefined;
    await p.sender.add(point(2));
    p.net.user = 'me';
    await p.sender.add(point(3));
    expect(p.late.flat()).toEqual([point(2)]);
    expect(p.live).toEqual([point(1), point(3)]);
  });

  it('handles points that arrive together one at a time', async () => {
    const p = phone();
    p.net.result = 'offline';
    await Promise.all([p.sender.add(point(1)), p.sender.add(point(2))]);
    p.net.result = 'ok';
    await p.sender.add(point(3));
    expect(p.late.flat()).toEqual([point(1), point(2)]);
  });
});
