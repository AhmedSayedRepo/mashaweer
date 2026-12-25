/** How sending a mail went, as the admin-users function answers it. */
export type MailResult = 'sent' | 'off' | 'refused' | 'failed';

/** After adding an admin. No result: the function running is older than the mail. */
export function adminAddedAr(mail?: string): string {
  if (mail === 'sent') return 'اتضاف، وبيانات الدخول اتبعتتله على الإيميل. يغيّر كلمة السر من «الأمان» أول ما يدخل.';
  const byHand = 'ابعتله الإيميل وكلمة السر بنفسك، ويغيّرها من «الأمان» أول ما يدخل.';
  if (mail === 'off') return `اتضاف. ميل الإرسال لسه مش متظبط، ف${byHand}`;
  if (mail === 'refused') return `اتضاف، بس جوجل رفض الـ App Password فالميل ما اتبعتش. ${byHand}`;
  if (mail === 'failed') return `اتضاف، بس الميل ما اتبعتش. ${byHand}`;
  return `اتضاف. ${byHand}`;
}

/** After «ابعت ميل تجربة». */
export function mailTestAr(mail?: string): { ok: boolean; text: string } {
  if (mail === 'sent') return { ok: true, text: 'اتبعت على إيميلك. لو مش لاقيه، بص في Spam.' };
  if (mail === 'off') return { ok: false, text: 'احفظ ميل الإرسال الأول.' };
  if (mail === 'refused') return { ok: false, text: 'جوجل رفض الـ App Password. اعمل واحدة جديدة واحفظها.' };
  return { ok: false, text: 'الميل ما اتبعتش. جرّب تاني بعد شوية.' };
}
