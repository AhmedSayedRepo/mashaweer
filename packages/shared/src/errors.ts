/** Arabic (Egyptian) messages for the error codes raised by our Postgres functions. */
export const ERROR_MESSAGES_AR: Record<string, string> = {
  not_a_shop_account: 'الحساب ده مش حساب محل.',
  not_a_courier_account: 'الحساب ده مش حساب طيار.',
  shop_not_active: 'المحل لسه مستني موافقة الإدارة أو موقوف.',
  subscription_inactive: 'اشتراك المحل منتهي. كلّم الإدارة عشان تجدّده.',
  courier_not_approved: 'حسابك لسه مستني موافقة الإدارة.',
  day_pass_required: 'لازم تدفع رسوم النهارده الأول عشان تشتغل.',
  order_already_taken: 'طيار تاني قبل الأوردر ده قبلك.',
  offer_passed: 'وقتك في الأوردر ده خلص وراح لطيار تاني. لو محدش قبله هيظهرلك تاني.',
  order_changed: 'الأوردر اتغيّر من شوية. حدّث الصفحة وشوف هو مع مين دلوقتي.',
  order_not_found: 'الأوردر ده مش موجود.',
  order_cannot_be_cancelled: 'مينفعش تلغي الأوردر بعد ما الطيار استلمه.',
  invalid_status_transition: 'مينفعش تغيّر حالة الأوردر بالترتيب ده.',
  admin_only: 'العملية دي للإدارة بس.',
  courier_not_available: 'ابدأ الوردية الأول عشان تقبل أوردرات.',
  shift_has_orders: 'مينفعش تنهي الوردية ومعاك أوردر. سلّمه الأول.',
  shift_has_cash: 'مينفعش تنهي الوردية ومعاك فلوس محل. سلّمها، وخلّي المحل يدوس «استلمت الفلوس».',
  account_has_records: 'الحساب ده متسجّل عليه محل أو طيار، فمينفعش نغيّر نوعه.',
  cannot_change_admin: 'مينفعش تغيّر نوع حساب أدمن.',
  user_not_found: 'الحساب ده مش موجود.',
  invalid_push_token: 'مقدرناش نفعّل الإشعارات.',
  not_signed_in: 'لازم تسجّل دخول الأول.',
  customer_not_found: 'العميل ده مش موجود.',
  invalid_range: 'اختار فترة صح (البداية قبل النهاية، ومش أكتر من سنة).',
  invalid_document: 'مقدرناش نحفظ الصورة. جرّب تاني.',
  invalid_location: 'الموقع اللي وصلنا مش مظبوط. اقفل الـ GPS وافتحه تاني.',
  delivery_code_required: 'اكتب كود التسليم اللي مع العميل.',
  order_not_delivered: 'التقييم بيبقى بعد ما الأوردر يتسلّم.',
  invalid_rating: 'اختار من نجمة لـ 5 نجوم.',
  ticket_empty: 'اكتب الرسالة الأول.',
  invalid_ticket: 'اختار نوع الرسالة.',
  too_many_tickets: 'عندك 5 رسايل لسه مفتوحة. استنى رد الإدارة عليهم.',
  ticket_not_found: 'الرسالة دي مش موجودة.',
  invalid_setting: 'راجع الأرقام: الدايرة الكبيرة لازم تكون قد الصغيرة أو أكبر.',
  invalid_automation: 'راجع الأرقام: من 20 لـ 60 ثانية لكل طيار، ومن 5 لـ 240 دقيقة للتأخير.',
  invalid_zone: 'اكتب اسم المنطقة.',
  invalid_boundary: 'الحدود مش مظبوطة. الخطوط مينفعش تقطع بعض، ولازم 3 نقط على الأقل.',
  zone_exists: 'في منطقة تانية بنفس الاسم.',
  zone_not_found: 'المنطقة دي مش موجودة.',
  account_has_open_orders: 'الحساب عليه أوردر شغال. اقفل الأوردر الأول.',
  invalid_staff: 'اكتب اسم الموظف ورقم موبايل مصري صح.',
  staff_exists: 'الرقم ده متضاف في المحل خلاص.',
  too_many_staff: 'أقصى عدد 10 موظفين للمحل.',
  staff_not_found: 'الموظف ده مش موجود في المحل.',
  invite_not_found: 'صاحب المحل شال رقمك. كلّمه يضيفك تاني.',
  already_in_a_shop: 'إنت شغال في محل خلاص. سيبه الأول من «حسابي».',
  invalid_account: 'اكتب الاسم ورقم موبايل مصري صح، واختار المنطقة.',
  phone_in_use: 'الرقم ده متسجّل على حساب تاني.',
  zone_in_use: 'المنطقة عليها محلات أو طيارين أو أوردرات. اقفلها للتسجيل بدل ما تمسحها.',
  payment_not_found: 'الدفعة دي مش موجودة.',
  invalid_customer: 'اكتب رقم موبايل صح.',
  customer_exists: 'الرقم ده محفوظ لعميل تاني.',
  too_many_location_links: 'بعتّ لينكات كتير النهارده. حط الدبوس على الخريطة بنفسك.',
  location_link_finished: 'اللينك ده خلص أو اتبعت منه مكان قبل كده.',
  receipt_reader_off: 'قراءة الريسيت مش شغالة دلوقتي. اكتب العنوان بنفسك.',
  not_a_reader: 'البرنامج ده مش مسموح له يقرا الريسيتات.',
  not_a_relay: 'كود ربط Relay غلط أو اتغيّر.',
  relay_not_in_plan: 'اشتراكك من غير Relay. كلّم الإدارة عشان تشترك في مشاوير مع Relay.',
  invalid_transfer_state: 'رد Relay مش مفهوم.',
  photo_too_big: 'الصورة كبيرة أوي. جرّب صورة تانية.',
  invalid_photo: 'مقدرناش نفتح الصورة دي. جرّب صورة تانية.',
  too_many_receipts: 'في صور كتير لسه بتتقري. استنى شوية وجرّب تاني.',
  invalid_signup: 'اكتب الاسم ورقم موبايل مصري صح.',
  too_many_signups: 'في طلبات كتير دلوقتي. جرّب بعد شوية.',
  too_many_rows: 'الملف كبير أوي. قسّمه لملفات أصغر من 5000 عميل.',
};

const GENERIC = 'حصلت مشكلة. جرّب تاني.';

export function errorMessageAr(error: { message?: string } | null | undefined): string {
  const code = error?.message?.trim();
  return (code && ERROR_MESSAGES_AR[code]) || GENERIC;
}

/** The database hasn't been updated yet: the app has a call that it doesn't know. */
export function isMissingFunction(error: { code?: string } | null | undefined): boolean {
  return error?.code === 'PGRST202';
}
