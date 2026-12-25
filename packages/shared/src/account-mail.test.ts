import { expect, it } from 'vitest';
import { codeMail, welcomeMail } from '../../../supabase/functions/admin-users/template';

it('mails the code in both versions, and keeps it out of the subject', () => {
  const mail = codeMail({ name: 'صيدلية <b>', code: '135790', role: 'shop' });
  expect(mail.html).toContain('135790');
  expect(mail.text).toContain('135790');
  expect(mail.subject).not.toContain('135790');
  expect(mail.html).toContain('للمحلات');
  expect(mail.html).not.toContain('<b>');
});

it('welcomes a courier with their number and no password', () => {
  const mail = welcomeMail({ name: 'سيد', phone: '01000000070', role: 'courier' });
  expect(mail.html).toContain('للطيارين');
  expect(mail.text).toContain('01000000070');
  expect(mail.html).not.toContain('كلمة السر');
});
