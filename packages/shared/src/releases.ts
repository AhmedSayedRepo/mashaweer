import type { LogApp } from './logging';

/** The apps on people's phones. */
export type ReleaseApp = Exclude<LogApp, 'admin_web' | 'server'>;

/** What changed for the people who use each app, shown once after it updates. */
export type Release = { n: number; date: string } & Partial<Record<ReleaseApp, string[]>>;

/**
 * Newest first. A change that people will notice adds a release here with the next number, in the
 * words of the app. Without one the app still says that it was updated.
 */
export const RELEASES: Release[] = [
  {
    n: 4,
    date: '2026-12-22',
    shop: [
      'ضيف عميل أو عدّل بياناته من صفحة العملاء.',
      'لو كود التسليم شغّال، «لينك للعميل» بيبعته في رسالة الواتساب مع لينك المتابعة.',
      'التطبيق بيقفل لما تدوس رجوع مرتين، مش مرة.',
    ],
    courier: ['التطبيق بيقفل لما تدوس رجوع مرتين، مش مرة.'],
    admin_mobile: [
      'ضيف محل أو طيار من «الحسابات»، وعدّل أو امسح من صفحته.',
      'طلبات الانضمام من صفحة الموقع بتظهر في الرئيسية: كلّمهم، واقبل أو ارفض.',
      'امسح دفعة اتسجّلت بالغلط: دوس عليها في صفحة المحل أو الطيار.',
      'لينك صفحة الموقع والخروج في القايمة اللي فوق في الرئيسية.',
    ],
  },
  {
    n: 3,
    date: '2026-12-22',
    shop: ['الخريطة بقت أوضح وأقرب، وعليها أسامي الشوارع.'],
  },
  {
    n: 2,
    date: '2026-12-22',
    shop: ['لو الإشعارات مقفولة، هتلاقي زرار يشغّلها في الرئيسية.'],
    courier: ['رسايل الأذونات بقت بتظهر مرة واحدة بس، وبعدها كارت فيه زرار لو لسه محتاج تسمح بحاجة.'],
  },
  {
    n: 1,
    date: '2026-12-22',
    shop: [
      'ضيف موظفين يطلبوا طيارين معاك، من «حسابي».',
      'قيّم الطيار بعد ما الأوردر يتسلّم.',
      'ابعت شكوى أو سؤال للإدارة، وشوف الرد في التطبيق.',
      'إجمالي كل شهر في صفحة الأوردرات.',
    ],
    courier: [
      'تقييمك من المحلات ظاهر في شاشة الوردية.',
      'ابعت سؤال أو شكوى للإدارة، وشوف الرد في التطبيق.',
      'لو الإدارة شغّلت كود التسليم، هتاخده من العميل وإنت بتسلّم.',
    ],
    admin_mobile: ['عدد عملاء كل محل بقى مظبوط.'],
  },
];
