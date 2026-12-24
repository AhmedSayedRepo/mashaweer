import { expect, test } from 'vitest';
import { describeAction } from './admin-actions';
import { eventReport, likePattern, splitData, whoIs } from './log-view';

test('the steps and the stack of an event are set apart from the rest', () => {
  const data = { stack: 'at x', steps: [{ at: '1', what: 'tap' }, { at: '2' }], code: 5 };
  expect(splitData(data)).toEqual({ stack: 'at x', steps: [{ at: '1', what: 'tap' }], rest: { code: 5 } });
  expect(splitData(null)).toEqual({ stack: null, steps: [], rest: {} });
});

test('who an event belongs to: the shop before the person', () => {
  expect(whoIs({ profiles: null })).toBe('من غير تسجيل دخول');
  expect(whoIs({ profiles: { full_name: 'سامي', role: 'shop', shops: [{ name: 'صيدلية' }] } })).toBe('صيدلية');
  expect(whoIs({ profiles: { full_name: 'سامي', role: 'courier', shops: [] } })).toBe('سامي');
  expect(whoIs({ profiles: { full_name: '', role: 'admin', shops: null } })).toBe('الأدمن');
});

test('a report of an event carries what is needed to find it', () => {
  const text = eventReport({
    id: 7, occurred_at: '2026-12-24T10:00:00Z', app: 'shop', level: 'error', event: 'error.load', message: 'boom',
    screen: '/home', data: { stack: 'at x' }, user_id: 'u', session_id: 's', app_version: '1.1.0', device: 'Pixel',
  });
  expect(text).toMatch(/^ERROR error\.load: boom\n/);
  expect(text).toMatch(/log id: 7 \| session: s \| user id: u/);
  expect(text).toMatch(/stack:\nat x$/);
});

test('a search word is taken as it is written', () => {
  expect(likePattern('50%_a')).toBe('%50\\%\\_a%');
});

test('what an admin did, in words', () => {
  expect(describeAction('shops.update', { status: ['pending', 'active'] })).toBe('فعّل المحل');
  expect(describeAction('zones.insert', { name: [null, 'الهرم'] })).toBe('ضاف منطقة الهرم');
});
