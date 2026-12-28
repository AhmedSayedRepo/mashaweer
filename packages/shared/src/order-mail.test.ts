import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pickupMail } from '../../../supabase/functions/admin-users/template';
import { TRACK_BASE_URL } from './orders';

const link = `${TRACK_BASE_URL}abc`;

it('mails the code and the tracking link, and keeps the code out of the subject', () => {
  const mail = pickupMail({ name: 'منى <b>', shop: 'صيدلية الهرم', courier: 'محمود', code: '4821', link });
  for (const body of [mail.html, mail.text]) {
    expect(body).toContain('4821');
    expect(body).toContain(link);
    expect(body).toContain('محمود');
  }
  expect(mail.subject).toContain('صيدلية الهرم');
  expect(mail.subject).not.toContain('4821');
  expect(mail.html).not.toContain('<b>');
});

it('leaves the code out when the order has none', () => {
  const mail = pickupMail({ name: '', shop: 'صيدلية الهرم', courier: '', code: null, link });
  expect(mail.html).not.toContain('كود التسليم');
  expect(mail.text).not.toContain('كود التسليم');
  expect(mail.text).toContain(link);
});

it('sends customers to the same tracking page as the WhatsApp message', () => {
  const fn = readFileSync(new URL('../../../supabase/functions/order-mail/index.ts', import.meta.url), 'utf8');
  expect(fn).toContain(`'${TRACK_BASE_URL}'`);
});

it('closes no style early: the fonts are quoted inside the attribute', () => {
  const { html } = pickupMail({ name: 'منى', shop: 'صيدلية الهرم', courier: 'محمود', code: '4821', link });
  expect(html).toContain("'Courier New',monospace;font-size:44px");
  expect(html).not.toContain('"Courier New"');
});

it('opens with the social media card, which links to the landing page', () => {
  const { html } = pickupMail({ name: 'منى', shop: 'صيدلية الهرم', courier: 'محمود', code: '4821', link });
  const card = html.indexOf('src="https://mashaweer-landing.vercel.app/share.png"');
  expect(card).toBeGreaterThan(0);
  expect(card).toBeLessThan(html.indexOf('أهلاً منى'));
  expect(html).toContain('<a href="https://mashaweer-landing.vercel.app/">');
});

it('writes the card in white on teal, and lets one press take the code alone', () => {
  const { html } = pickupMail({ name: 'منى', shop: 'صيدلية الهرم', courier: 'محمود', code: '4821', link });
  const card = html.slice(html.indexOf('class="m-deep" bgcolor'));
  expect(card).not.toMatch(/[^-]color:#(10232B|31454D|073F58)/);
  expect(card).toMatch(/user-select:all;">4821<\/div>/);
});
