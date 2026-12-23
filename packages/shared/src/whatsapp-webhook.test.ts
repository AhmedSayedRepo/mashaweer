import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { hasSignature, senderTexts } from '../../../supabase/functions/whatsapp-webhook/message';

const sign = (secret: string, body: string) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
const hook = (message: object, field = 'messages') => ({ entry: [{ changes: [{ field, value: { messages: [message] } }] }] });

it('takes only what Meta signed', async () => {
  const body = '{"text":"أهلاً"}';
  expect(await hasSignature('secret', body, sign('secret', body))).toBe(true);
  expect(await hasSignature('secret', body, sign('other', body))).toBe(false);
  expect(await hasSignature('secret', `${body} `, sign('secret', body))).toBe(false);
  expect(await hasSignature('secret', body, null)).toBe(false);
  expect(await hasSignature('secret', body, 'sha256=')).toBe(false);
});

it('reads who wrote what', () => {
  expect(senderTexts(hook({ from: '201234567890', type: 'text', text: { body: 'x' } }))).toEqual([{ from: '201234567890', text: 'x' }]);
  expect(senderTexts(hook({ from: '201234567890', type: 'image' }))).toEqual([]);
  expect(senderTexts(hook({ type: 'text', text: { body: 'x' } }))).toEqual([]);
  expect(senderTexts(hook({ from: '201234567890', type: 'text', text: { body: 'x' } }, 'statuses'))).toEqual([]);
  expect(senderTexts({})).toEqual([]);
});
