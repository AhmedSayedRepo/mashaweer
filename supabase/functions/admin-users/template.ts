// The mails Mashaweer sends (admin accounts, shops, couriers): what they say and how they look. No
// imports, so the unit tests read it too (packages/shared/src/admin-mail.test.ts, account-mail.test.ts). Tables and inline styles, for Gmail and Outlook.

export type Mail = { subject: string; html: string; text: string };

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const FONT = "Tahoma,'Segoe UI',Arial,sans-serif";
const MONO = "Consolas,Menlo,'Courier New',monospace";

// The glass look of the apps, as far as mail can draw it: no blur, and gradients only where the reader's
// program draws them (Gmail does). Each has a plain colour under it for the ones that don't (Outlook).
const glass = (colour: string, gradient: string) => `background-color:${colour};background-image:${gradient};`;
const GROUND = glass('#EEF4F6', 'linear-gradient(160deg,#D6EEF7 0%,#F1F3F5 38%,#FBEFDC 68%,#DDF4EC 100%)');
const CARD = glass('#FFFFFF', 'linear-gradient(180deg,#FFFFFF 0%,#F4F9FA 100%)');
const BOX = glass('#EFF6F8', 'linear-gradient(225deg,#E3F1F6 0%,#F8FBFC 70%)');
const BUTTON = glass('#0A5677', 'linear-gradient(225deg,#137D9D 0%,#0A5677 55%,#084A68 100%)');
const SHADOW = 'box-shadow:0 8px 24px rgba(11,42,58,0.14);';
// The pickup mail's card is the banner's teal with white text. A phone's dark mode can turn a mail's fills dark
// and leave its text colours as they were, so dark text on white can become unreadable; white on teal can't.
const DEEP = 'background-color:#0A5677;';
const DEEP_BOX = 'background-color:#084A68;';
const DEEP_EDGE = 'border:1px solid #5F9CB5;';
// A see-through border, quiet on white and on black alike: a mail app's dark mode turns the fills dark and
// leaves borders as they are. The plain colour first is for the ones that can't draw it (Outlook on Windows).
const EDGE = 'border:1px solid #D3E5EC;border-color:rgba(10,86,119,0.18);';

// The apps' night glass, for mail read in dark mode. Apple Mail and others ask for it by the media query;
// Outlook recolours the mail itself and marks what it changed with data-ogsb (fills) and data-ogsc (text).
const DARK_FILLS: [string, string][] = [
  ['.m-ground', 'background-color:#0B161E;background-image:linear-gradient(160deg,#0A1B27 0%,#0B141B 45%,#132029 100%);'],
  ['.m-card', 'background-color:#122B38;background-image:linear-gradient(180deg,#153242 0%,#102632 100%);border-color:#2A5266;'],
  ['.m-box', 'background-color:#193A4C;background-image:linear-gradient(225deg,#1F475C 0%,#173545 100%);border-color:#33637A;'],
  ['.m-button', 'background-color:#14789A;background-image:linear-gradient(225deg,#1C93B5 0%,#14789A 55%,#0F6482 100%);'],
  ['.m-deep', 'background-color:#123F55;border-color:#3A7088;'],
  ['.m-deep-box', 'background-color:#0C3143;border-color:#3A7088;'],
];
const DARK_TEXT: [string, string][] = [
  ['.m-title', 'color:#F0F8FB;'],
  ['.m-text', 'color:#C3D9E3;'],
  ['.m-strong', 'color:#94DBF3;'],
  ['.m-light', 'color:#FFFFFF;'],
];
const rules = (list: [string, string][], under: string) =>
  list.map(([c, css]) => `${under ? `${under} ${c},${c}${under}` : c}{${css.replace(/;/g, ' !important;')}}`).join('\n');
const DARK = `:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (prefers-color-scheme:dark){
${rules([...DARK_FILLS, ...DARK_TEXT], '')}
}
${rules(DARK_FILLS, '[data-ogsb]')}
${rules(DARK_TEXT, '[data-ogsc]')}`;

/**
 * A line as a phone shows it outside the mail (the subject, the preview): Arabic runs from the right and
 * English from the left, by its first letter, whatever language the phone itself is in.
 */
export function directed(text: string): string {
  const first = /[A-Za-z\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.exec(text)?.[0];
  return first && first > 'z' ? `\u202B${text}\u202C` : text;
}

/** The card the landing page shows when its link is shared on social media: it opens every mail. */
const SHARE_CARD = { src: 'https://mashaweer-landing.vercel.app/share.png', href: 'https://mashaweer-landing.vercel.app/', alt: 'مشاوير: طلبك جاي وشايفه. عندك محل؟ اشتراك ثابت، من غير عمولة' };
const shareCard = `<tr><td style="border-radius:20px;${SHADOW}font-size:0;line-height:0;">
<a href="${SHARE_CARD.href}"><img src="${SHARE_CARD.src}" width="520" alt="${escape(SHARE_CARD.alt)}" style="display:block;width:100%;height:auto;border:0;border-radius:20px;font-size:14px;line-height:1.7;color:#073F58;"></a>
</td></tr>`;

/** The social card over a see-through looking card, on the apps' pale ground. `audience` says who the mail is for. */
function page(title: string, preview: string, body: string, audience = '', deep = false): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escape(title)}</title>
<style>
${DARK}
</style></head>
<body style="margin:0;padding:0;">
<div dir="auto" style="display:none;max-height:0;overflow:hidden;">${escape(directed(preview))}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td class="m-ground" align="center" bgcolor="#EEF4F6" style="${GROUND}padding:16px 8px 22px;border-radius:24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="max-width:520px;font-family:${FONT};color:#10232B;text-align:right;">
${shareCard}
<tr><td style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>
<tr><td class="${deep ? 'm-deep' : 'm-card'}" bgcolor="${deep ? '#0A5677' : '#FFFFFF'}" style="${deep ? DEEP + DEEP_EDGE : CARD + EDGE}border-radius:20px;padding:26px 18px 12px;${SHADOW}">
${audience ? `<div class="m-strong" style="font-size:13px;line-height:1.5;font-weight:bold;color:#073F58;margin:0 0 6px;">مشاوير · ${escape(audience)}</div>\n` : ''}${body}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const heading = (text: string) => `<h1 class="m-title" style="margin:0 0 10px;font-size:20px;line-height:1.45;color:#10232B;">${escape(text)}</h1>`;
const line = (text: string, color = '#31454D') => `<p class="m-text" style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${color};">${escape(text)}</p>`;

/** One labelled value, read left to right so that an email or a password is never reordered. */
const value = (label: string, text: string, font: string) =>
  `<div class="m-text" style="font-size:14px;color:#31454D;padding-bottom:4px;">${escape(label)}</div>
<div class="m-strong" dir="ltr" style="direction:ltr;unicode-bidi:embed;text-align:right;font-family:${font};font-size:17px;line-height:1.6;font-weight:bold;color:#073F58;word-break:break-all;">${text.includes('@') ? `<a class="m-strong" href="mailto:${escape(text)}" style="color:#073F58;text-decoration:none;">${escape(text)}</a>` : escape(text)}</div>`;

/** To a new admin, or one who came back: the email and the temporary password, and where to use them. */
export function signInMail(p: { name: string; email: string; password: string; panel: string }): Mail {
  const title = 'بيانات دخولك على مشاوير';
  const intro = 'اتعمل لك حساب أدمن. ادخل بالبيانات دي على لوحة الإدارة أو على تطبيق الأدمن.';
  const change = 'أول ما تدخل، غيّر كلمة السر من «الأمان»، وبعدها امسح الميل ده.';
  const stranger = 'لو مش مستني الحساب ده، ما تعملش حاجة وكلّم اللي ضافك.';
  const box = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-box" style="${BOX}${EDGE}border-radius:16px;margin:0 0 18px;${SHADOW}">
<tr><td style="padding:16px 18px 12px;">${value('الإيميل', p.email, FONT)}</td></tr>
<tr><td style="padding:12px 18px 16px;border-top:1px solid rgba(10,86,119,0.18);">${value('كلمة السر المؤقتة', p.password, MONO)}</td></tr>
</table>`;
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 18px;"><tr><td class="m-button" align="center" bgcolor="#0A5677" style="${BUTTON}border-radius:12px;box-shadow:0 4px 12px rgba(7,63,88,0.28);">
<a class="m-light" href="${escape(p.panel)}" style="display:inline-block;padding:13px 30px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">افتح لوحة الإدارة</a>
</td></tr></table>`;
  return {
    subject: title,
    html: page(title, intro, [heading(`أهلاً ${p.name}`), line(intro), box, button, line(change), line(stranger)].join('\n'), 'لوحة الإدارة'),
    text: [`أهلاً ${p.name}`, intro, `الإيميل: ${p.email}`, `كلمة السر المؤقتة: ${p.password}`, `لوحة الإدارة: ${p.panel}`, change, stranger].join('\n\n'),
  };
}

/** What the super admin sends to themself to check the sender: the new admin's mail, with nothing real in it. */
export function testMail(p: { email: string; panel: string }): Mail {
  const mail = signInMail({ name: 'تجربة', email: p.email, password: '••••••••', panel: p.panel });
  return { ...mail, subject: `تجربة: ${mail.subject}` };
}

/** To an admin who forgot their password: the link that sets a new one. */
export function resetMail(p: { name: string; link: string }): Mail {
  const title = 'كلمة سر جديدة على مشاوير';
  const intro = 'وصلنا طلب تغيير كلمة السر لحساب الأدمن بتاعك.';
  const once = 'اللينك بيشتغل مرة واحدة ولوقت محدود، وافتحه من نفس المتصفح اللي طلبته منه.';
  const stranger = 'لو مش إنت اللي طلبت، تجاهل الإيميل ده وكلمة السر هتفضل زي ما هي.';
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 18px;"><tr><td class="m-button" align="center" bgcolor="#0A5677" style="${BUTTON}border-radius:12px;box-shadow:0 4px 12px rgba(7,63,88,0.28);">
<a class="m-light" href="${escape(p.link)}" style="display:inline-block;padding:13px 30px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">اختار كلمة سر جديدة</a>
</td></tr></table>`;
  return {
    subject: title,
    html: page(title, intro, [heading(hello(p.name)), line(intro), button, line(once), line(stranger)].join('\n'), 'لوحة الإدارة'),
    text: [hello(p.name), intro, `اختار كلمة سر جديدة:\n${p.link}`, once, stranger].join('\n\n'),
  };
}

type Audience = 'shop' | 'courier';
const audienceAr = { shop: 'للمحلات', courier: 'للطيارين' } as const;

/** One framed box around what has to be read or typed. */
const framed = (inside: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-box" style="${BOX}${EDGE}border-radius:16px;margin:0 0 18px;${SHADOW}">
${inside}
</table>`;

const hello = (name: string) => (name ? `أهلاً ${name}` : 'أهلاً');

/** A sign-in code, for a shop or a courier whose email the admin saved. */
export function codeMail(p: { name: string; code: string; role: Audience }): Mail {
  const title = 'كود دخولك على مشاوير';
  const intro = 'اكتب الكود ده في التطبيق. صالح 10 دقايق.';
  const stranger = 'لو مش إنت اللي طلبته، ما تديهوش لحد.';
  const box = framed(`<tr><td align="center" style="padding:16px 18px;"><div class="m-strong" dir="ltr" style="direction:ltr;unicode-bidi:embed;font-family:${MONO};font-size:44px;line-height:1.4;font-weight:bold;letter-spacing:8px;color:#073F58;">${escape(p.code)}</div></td></tr>`);
  return {
    subject: title,
    html: page(title, intro, [heading(hello(p.name)), line(intro), box, line(stranger)].join('\n'), audienceAr[p.role]),
    text: [hello(p.name), intro, p.code, stranger].join('\n\n'),
  };
}

/** When the admin adds a shop or a courier with an email. No password: they sign in with their number. */
export function welcomeMail(p: { name: string; phone: string; role: Audience }): Mail {
  const title = 'حسابك على مشاوير جاهز';
  const intro = p.role === 'shop' ? 'اتضاف محلك على مشاوير. ادخل تطبيق المحل برقم موبايلك.' : 'اتضفت طيار على مشاوير. ادخل تطبيق الطيار برقم موبايلك.';
  const code = 'وإنت بتدخل، كود الدخول هيوصلك على الإيميل ده.';
  const stranger = 'لو مش مستني الحساب ده، ما تعملش حاجة وكلّم اللي ضافك.';
  const box = framed(`<tr><td style="padding:16px 18px;">${value('رقم الموبايل', p.phone, MONO)}</td></tr>`);
  return {
    subject: title,
    html: page(title, intro, [heading(hello(p.name)), line(intro), box, line(code), line(stranger)].join('\n'), audienceAr[p.role]),
    text: [hello(p.name), intro, `رقم الموبايل: ${p.phone}`, code, stranger].join('\n\n'),
  };
}

/** To a shop's customer when the courier picks up: the delivery code, when the order has one, and the tracking link. */
export function pickupMail(p: { name: string; shop: string; courier: string; code: string | null; link: string }): Mail {
  const title = `طلبك من ${p.shop} في الطريق`;
  const intro = `طلبك من ${p.shop} خرج مع ${p.courier ? `الطيار ${p.courier}` : 'الطيار'} وفي الطريق ليك.`;
  const codeHint = 'قوله للطيار لما تستلم الطلب، مش قبل كده.';
  const stranger = 'لو مش إنت اللي طالب، تجاهل الإيميل ده.';
  // One long press on the number takes the number alone, where the mail app honours user-select.
  const box = p.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
<tr><td class="m-deep-box" align="center" bgcolor="#084A68" style="${DEEP_BOX}${DEEP_EDGE}border-radius:16px;padding:14px 18px 16px;"><div class="m-light" style="font-size:14px;color:#FFFFFF;">كود التسليم</div><div class="m-light" dir="ltr" style="direction:ltr;unicode-bidi:embed;font-family:${MONO};font-size:44px;line-height:1.4;font-weight:bold;letter-spacing:8px;color:#FFFFFF;-webkit-user-select:all;user-select:all;">${escape(p.code)}</div><div class="m-light" style="font-size:13px;line-height:1.7;color:#FFFFFF;">${codeHint}</div></td></tr>
</table>`
    : '';
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 18px;"><tr><td class="m-deep-box" align="center" bgcolor="#084A68" style="${DEEP_BOX}${DEEP_EDGE}border-radius:12px;">
<a class="m-light" href="${escape(p.link)}" style="display:inline-block;padding:13px 30px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">تابع طلبك على الخريطة</a>
</td></tr></table>`;
  const white = (tag: 'h1' | 'p', style: string, text: string) => `<${tag} class="m-light" style="${style}color:#FFFFFF;">${escape(text)}</${tag}>`;
  const body = [
    white('h1', 'margin:0 0 10px;font-size:20px;line-height:1.45;', hello(p.name)),
    white('p', 'margin:0 0 14px;font-size:15px;line-height:1.75;', intro),
    box,
    button,
    white('p', 'margin:0 0 14px;font-size:13px;line-height:1.75;', stranger),
  ];
  return {
    subject: title,
    html: page(title, intro, body.filter(Boolean).join('\n'), '', true),
    text: [hello(p.name), intro, p.code ? `كود التسليم: ${p.code}\n${codeHint}` : '', `تابع طلبك على الخريطة:\n${p.link}`, stranger].filter(Boolean).join('\n\n'),
  };
}
