// Kept free of imports: apps/landing/build.mjs copies this function into the website's page.
// So this is the same lookup as tr in ./i18n, written out again.
function tr(ar: string, ...values: unknown[]): string {
  const words = (globalThis as { mashaweerWords?: Record<string, string> }).mashaweerWords;
  return (words?.[ar] ?? ar).replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? ''));
}

/**
 * What a courier agrees to. `cut`: the share of a late restaurant order's delivery fee that is deducted,
 * and `minutes`: after how long from the courier's pickup it is late (0: no deduction). Both are the admin's
 * (the database's courier_terms).
 */
export function courierTerms(cut: number, minutes: number): string[] {
  return [
    tr('بياناتك وصورة بطاقتك ورقم الموتوسيكل صحيحة وبتاعتك إنت، ولو حاجة اتغيرت تبلّغ الإدارة.'),
    tr('بتلتزم بقواعد المرور، ورخصتك ورخصة الموتوسيكل سارية، والمخالفات عليك.'),
    tr('الأوردر مسؤوليتك من وقت ما تستلمه من المحل لحد ما العميل يستلمه، وتسلّمه زي ما استلمته.'),
    tr('فلوس المحل اللي بتحصّلها أمانة، وبتسلّمها له كاملة قبل ما تنهي الوردية.'),
    tr('بيانات العميل وصورة الريسيت للأوردر بس: ممنوع تحتفظ بيها أو تكلمه في أي حاجة تانية.'),
    tr('بتتعامل باحترام مع العميل والمحل.'),
    tr('مكانك بيتسجّل وإنت في الوردية أو معاك أوردر، وبيشوفه الإدارة والمحل وعميل الأوردر.'),
    tr('رسوم الوردية بتتدفع للإدارة عشان تستقبل أوردرات.'),
    ...(cut > 0 && minutes > 0
      ? [tr('لو أوردر مطعم اتسلّم بعد أكتر من {0} دقيقة من وقت ما استلمته من المطعم، بيتخصم منك {1}% من قيمة دليفري الأوردر المتأخر ده بس، مش من فلوس الدليفري عمومًا، وبتدفع المبلغ ده للمطعم.', minutes, cut)]
      : []),
    tr('الإدارة تقدر توقف حسابك لو خالفت الشروط.'),
    tr('لو الخصم أو مدته اتغيرت، بتوافق على الشروط من جديد.'),
  ];
}
