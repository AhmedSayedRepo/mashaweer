import { expect, it } from 'vitest';
import { signInMail } from '../../../supabase/functions/admin-users/template';
import { adminAddedAr, mailTestAr } from './admin-mail';

const mail = signInMail({ name: 'سارة <b>', email: 'sara@example.test', password: 'p<a>&"ss1', panel: 'https://panel.example.test' });

it('mails the email, the password and the panel, in both versions', () => {
  for (const part of ['sara@example.test', 'https://panel.example.test']) {
    expect(mail.html).toContain(part);
    expect(mail.text).toContain(part);
  }
  expect(mail.text).toContain('p<a>&"ss1');
});

it('keeps what was typed from becoming markup', () => {
  expect(mail.html).toContain('p&lt;a&gt;&amp;&quot;ss1');
  expect(mail.html).toContain('سارة &lt;b&gt;');
  expect(mail.html).not.toContain('<a>');
});

it('says when the admin still has to be told by hand', () => {
  expect(adminAddedAr('sent')).not.toContain('بنفسك');
  for (const r of ['off', 'refused', 'failed', undefined]) expect(adminAddedAr(r)).toContain('بنفسك');
  expect(mailTestAr('sent').ok).toBe(true);
  expect(mailTestAr('off').ok).toBe(false);
});
