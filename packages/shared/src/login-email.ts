/** The email of a shop or a courier: their sign-in codes go there. The database checks it the same way. */
export const isLoginEmail = (v: string) => v.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v);

export const loginEmailHintAr = {
  add: 'لو كتبته، هيتبعتله ميل إن حسابه جاهز، وكود الدخول هيوصله عليه.',
  edit: 'كود الدخول بيتبعت عليه، فاتأكد إنه بتاع صاحب الحساب. سيبه فاضي لو مش عايزه.',
};

/** The account itself was saved; only its email was not. */
export const loginEmailNotSavedAr = {
  add: 'الحساب اتضاف، بس الإيميل ما اتحفظش. ما تضيفوش تاني: هيدخل برقمه عادي، وتقدر تحط الإيميل من «عدّل» بعد ما يدخل.',
  edit: 'البيانات اتحفظت، بس الإيميل ما اتحفظش. جرّب تحفظ تاني.',
};
