import { expect, it } from 'vitest';
import { qrModules, relayPairLink } from './relay-pair';

it('puts the ticket after the #, where no server sees it', () => {
  const link = relayPairLink('https://relay.example/operator/#/x', 'https://abc.supabase.co/', 'sb_publishable_x', 'ab12');
  expect(link).toBe('https://relay.example/operator/#/link-mashaweer?u=https%3A%2F%2Fabc.supabase.co&k=sb_publishable_x&t=ab12');
});

it('draws a square QR symbol with its three finder corners', () => {
  const m = qrModules('https://relay.example/operator/#/link-mashaweer?t=' + 'a'.repeat(64));
  const n = m.length;
  expect(m.every((row) => row.length === n)).toBe(true);
  expect((n - 17) % 4).toBe(0);
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
    expect(m[y]!.slice(x, x + 7).every(Boolean)).toBe(true);
    expect(m[y + 1]![x + 1]).toBe(false);
  }
});
