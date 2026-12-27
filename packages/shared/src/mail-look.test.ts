import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { codeMail, directed, pickupMail, signInMail, welcomeMail } from '../../../supabase/functions/admin-users/template';

const mails = [
  signInMail({ name: 'سارة', email: 'sara@example.test', password: 'pass-1234', panel: 'https://panel.example.test' }),
  codeMail({ name: 'سيد', code: '135790', role: 'shop' }),
  welcomeMail({ name: 'سيد', phone: '01000000070', role: 'courier' }),
  pickupMail({ name: 'منى', shop: 'صيدلية الهرم', courier: 'محمود', code: '4821', link: 'https://example.test/t/abc' }),
];

it('runs an Arabic line from the right and leaves an English one', () => {
  expect(directed('كود دخولك على مشاوير')).toBe('\u202Bكود دخولك على مشاوير\u202C');
  expect(directed('10 دقايق')).toBe('\u202B10 دقايق\u202C');
  expect(directed('Your order from كارفور')).toBe('Your order from كارفور');
  expect(directed('4821')).toBe('4821');
});

it('sends every subject through it', () => {
  const send = readFileSync(new URL('../../../supabase/functions/admin-users/send.ts', import.meta.url), 'utf8');
  expect(send).toContain('subject: directed(mail.subject)');
});

it('has its own dark look, for the media query and for Outlook', () => {
  for (const { html } of mails) {
    expect(html).toContain('@media (prefers-color-scheme:dark)');
    expect(html).toContain('[data-ogsb] .m-card,.m-card[data-ogsb]{');
    expect(html).toContain('[data-ogsc] .m-text,.m-text[data-ogsc]{color:#C3D9E3 !important;}');
    expect(html).toContain('class="m-card"');
    expect(html).not.toContain('border:1px solid #FFFFFF');
  }
});

it('opens every mail with the social media card, which links to the landing page', () => {
  for (const { html } of mails) {
    const card = html.indexOf('src="https://mashaweer-landing.vercel.app/share.png"');
    expect(card).toBeGreaterThan(0);
    expect(card).toBeLessThan(html.indexOf('أهلاً'));
    expect(html).toContain('<a href="https://mashaweer-landing.vercel.app/">');
    expect(html).not.toContain('m-head');
  }
});
