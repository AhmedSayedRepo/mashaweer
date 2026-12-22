import { describe, expect, it, vi } from 'vitest';
import { describeError, describeRequest, loggedFetch, redact, redactData, requestName, type RequestLog } from './logging';

const BASE = 'https://x.supabase.co';

describe('redact', () => {
  it('removes phones, emails, tokens and coordinates', () => {
    expect(redact('call +201018185200 or 01018185200, 201018185200')).toBe('call <phone> or <phone>, <phone>');
    expect(redact('a.b@example.com')).toBe('<email>');
    expect(redact('Bearer eyJhbGci.eyJzdWIi.sig-1')).toBe('Bearer <token>');
    expect(redact('at 29.97712,31.08501')).toBe('at <coord>,<coord>');
  });
  it('leaves ids and timings alone', () => {
    const text = 'order 7c1f0f6e-1012-4012-8012-101234567890 took 1250 ms at 1797711794859';
    expect(redact(text)).toBe(text);
  });
  it('goes inside objects', () => {
    expect(redactData({ a: ['01018185200'], n: 5, x: null })).toEqual({ a: ['<phone>'], n: 5, x: null });
  });
});

describe('requestName', () => {
  it('names calls by what they do, without ids', () => {
    expect(requestName(`${BASE}/rest/v1/rpc/accept_order`)?.event).toBe('api.accept_order');
    expect(requestName(`${BASE}/rest/v1/profiles?id=eq.1`)?.event).toBe('db.profiles');
    expect(requestName(`${BASE}/auth/v1/otp`)?.event).toBe('auth.otp');
    expect(requestName(`${BASE}/storage/v1/object/courier-docs/abc/license.jpg`)?.event).toBe('storage.courier-docs');
    expect(requestName(`${BASE}/storage/v1/object/sign/courier-docs/abc/license.jpg`)?.event).toBe('storage.courier-docs');
  });
  it('skips the log call itself', () => {
    expect(requestName(`${BASE}/rest/v1/rpc/log_events`)).toBeNull();
  });
});

describe('describeRequest', () => {
  const call = (fn: string, rest: object) =>
    describeRequest({ url: `${BASE}/rest/v1/rpc/${fn}`, method: 'POST', ms: 100, status: 200, ...rest });
  it('keeps actions and treats refreshing reads as routine', () => {
    expect(call('accept_order', {})).toMatchObject({ level: 'info', routine: false });
    expect(call('courier_board', {})).toMatchObject({ routine: true });
    expect(call('update_my_location', {})).toMatchObject({ routine: true });
  });
  it('separates our own refusals from real failures', () => {
    expect(call('accept_order', { status: 400, message: 'order_already_taken' })).toMatchObject({ level: 'warn', message: 'order_already_taken' });
    expect(call('accept_order', { status: 400, message: 'column "x" does not exist', code: '42703' })).toMatchObject({ level: 'error' });
    expect(call('courier_board', { status: 500 })).toMatchObject({ level: 'error', message: 'HTTP 500', routine: false });
    expect(call('courier_board', { status: null, message: 'Network request failed' })).toMatchObject({ level: 'warn', routine: false });
  });
  it('flags slow calls', () => {
    expect(call('courier_board', { ms: 6000 })).toMatchObject({ level: 'warn', message: 'slow', routine: false });
  });
});

describe('loggedFetch', () => {
  const run = async (base: typeof fetch, init?: RequestInit) => {
    const logs: RequestLog[] = [];
    const f = loggedFetch(base, (l) => logs.push(l));
    const result = await f(`${BASE}/rest/v1/rpc/accept_order`, { method: 'POST', ...init }).catch((e) => e);
    await vi.waitFor(() => expect(logs.length + (init?.signal?.aborted ? 1 : 0)).toBeGreaterThan(0));
    return { logs, result };
  };
  it('reports the error body and leaves it readable for the caller', async () => {
    const { logs, result } = await run(async () =>
      Response.json({ code: 'P0001', message: 'order_already_taken', details: 'Key (phone)=(01018185200)' }, { status: 400 }),
    );
    expect(logs[0]).toMatchObject({ message: 'order_already_taken', data: { status: 400, code: 'P0001' } });
    expect(JSON.stringify(logs)).not.toContain('Key');
    expect(await result.json()).toMatchObject({ message: 'order_already_taken' });
  });
  it('survives a body that is not JSON', async () => {
    const { logs } = await run(async () => new Response('<html>', { status: 502 }));
    expect(logs[0]).toMatchObject({ level: 'error', message: 'HTTP 502' });
  });
  it('rethrows network errors', async () => {
    const { logs, result } = await run(async () => Promise.reject(new TypeError('Network request failed')));
    expect(result).toBeInstanceOf(TypeError);
    expect(logs[0]?.message).toBe('network: TypeError: Network request failed');
  });
  it('ignores calls the app cancelled', async () => {
    const { logs } = await run(async () => Promise.reject(new Error('Aborted')), { signal: AbortSignal.abort() });
    expect(logs).toEqual([]);
  });
});

describe('describeError', () => {
  it('handles anything that can be thrown', () => {
    expect(describeError(new TypeError('x')).message).toBe('TypeError: x');
    expect(describeError({ message: 'admin_only', code: '42501' }).message).toBe('admin_only');
    expect(describeError(undefined).message).toBe('undefined');
    expect(describeError('text').message).toBe('text');
  });
});
