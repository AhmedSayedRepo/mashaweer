# مشاوير (Mashaweer)

طيارين بموتوسيكلات لتوصيل أوردرات المحلات، بنبدأ في حدائق الأهرام.

| المجلد | إيه هو |
|---|---|
| `apps/courier` | تطبيق الطيار (Expo / React Native) |
| `apps/shop` | تطبيق المحل (Expo / React Native) |
| `apps/admin` | لوحة الأدمن (Next.js) |
| `apps/admin-mobile` | تطبيق الأدمن للموبايل (Expo / React Native): نفس شغل اللوحة من الموبايل |
| `packages/shared` | أنواع الداتابيز، التحقق من رقم الموبايل، رسائل الأخطاء بالعربي |
| `packages/mobile` | الحاجات المشتركة بين التطبيقين: الدخول بالموبايل، Supabase، المكونات |
| `packages/crash-log` | إضافة أندرويد صغيرة بتحفظ سبب القفلة عشان تتبعت أول ما التطبيق يفتح تاني |
| `supabase/migrations` | الجداول والصلاحيات (RLS) والدوال |
| `supabase/tests` | اختبارات الداتابيز (pgTAP) |
| `e2e` | اختبار تلقائي للدورة كلها: تسجيل، موافقة، أوردر، تقييم، شكوى، مسح حساب |
| `docs/logging.md` | السجل: إيه اللي بيتسجل، وإزاي نوصل لسبب أي مشكلة |
| `docs/eta.md` | وقت الوصول المتوقع: منين بييجي، وحدود الخدمات المجانية |
| `docs/qa` | سيناريوهات الاختبار اليدوي لكل مرحلة |

## الأوامر

```bash
pnpm install
pnpm test          # unit tests
pnpm typecheck
pnpm lint
pnpm --filter e2e e2e   # the whole order on a real local Supabase and a browser: needs Docker
pnpm test:db       # database tests: needs postgres-16 + postgis + pgtap (see .github/workflows/ci.yml)
pnpm db:types      # regenerate packages/shared/src/database.types.ts after changing migrations
```

### تشغيل التطبيقات

```bash
cp apps/courier/.env.example apps/courier/.env   # fill the staging Supabase URL + publishable key
pnpm --filter courier start                      # scan the QR code with Expo Go
cp apps/admin/.env.example apps/admin/.env.local
pnpm --filter admin dev
```

## قواعد مهمة

- كل جدول عليه RLS. التطبيقات بتقرا بس من الجداول، وأي كتابة مهمة بتعدّي على دالة في الداتابيز (`create_order`, `accept_order`, ...).
- أي تغيير في الداتابيز = migration جديدة في `supabase/migrations` + اختبار في `supabase/tests` + `pnpm db:types`.
- أي تغيير هيلاحظه اللي بيستخدم التطبيق = نسخة جديدة فوق في `packages/shared/src/releases.ts`. بتظهرله مرة واحدة بعد التحديث.
- اقتراحات العناوين في تطبيق المحل قايمة جوه التطبيق (`packages/mobile/assets/places.json`)، من غير خدمة خارجية ولا تكلفة. لمنطقة جديدة: وسّع `BOX` في `scripts/places.py` وشغّله.
- أول أدمن بيتعمل يدوي (مش من التسجيل) وهو السوبر أدمن: `update public.profiles set role = 'admin' where id = '<user id>';` وبعدها `insert into public.admin_accounts (user_id, is_super) values ('<user id>', true);` (لو الأدمن موجود وقت تطبيق الـ migration، بيتسجّل سوبر أدمن لوحده).
- باقي الأدمنز بيضيفهم السوبر أدمن من «الأدمنز» في اللوحة أو تطبيق الأدمن. محتاجة الدالة `admin-users` تتنشر: `npx supabase functions deploy admin-users`.
- الأدمن الجديد بيوصله إيميله وكلمة سره المؤقتة: السوبر أدمن يحط «ميل الإرسال» (Gmail وApp Password) من «الإعدادات». الباسورد بتتخزن في Supabase Vault. من غيره الحساب بيتعمل عادي ومفيش ميل. عنوان اللوحة اللي في الميل من سر الدالة `ADMIN_URL` لو موجود.
- «نسيت كلمة السر» للأدمن: لازم `https://<عنوان اللوحة>/auth/confirm` يكون في Supabase ← Authentication ← URL Configuration ← Redirect URLs، وإلا اللينك اللي في الإيميل يفتح عنوان غلط. وإيميلات Supabase الافتراضية بتوصل لأعضاء المشروع على Supabase بس، فقبل الإطلاق لازم SMTP حقيقي.
- الخطة التقنية: https://claude.ai/artifact/JjbVZsjWvB9uErFGUCbbUE
