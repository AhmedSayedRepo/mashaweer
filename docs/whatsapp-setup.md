# رسالة واتساب التلقائية باسم مشاوير

لما الطيار يستلم الأوردر، الداتابيز بتحط رسالة في `outbound_messages` وتنادي الـ Edge Function
`send-whatsapp`، اللي بتبعتها من رقم مشاوير عن طريق WhatsApp Cloud API. لحد ما الخطوات دي تخلص،
الرسالة بتتعلّم `not_configured`، والمحل يقدر يبعت نفس الكلام من زرار «ابعت لينك التتبع للعميل».

## المطلوب (أحمد)

1. خط موبايل جديد مش متسجّل على واتساب.
2. حساب Meta Business باسم مشاوير (business.facebook.com).
3. من developers.facebook.com: App جديد من نوع Business ← Add product ← WhatsApp ← اربط الرقم، واسم العرض «مشاوير».
4. WhatsApp Manager ← Message templates ← Create:
   - Name: `order_on_the_way`
   - Category: **Utility**
   - Language: **Arabic (ar)**
   - Body:
     `أهلاً {{1}}، طلبك من {{2}} خرج مع الطيار {{3}} وفي الطريق ليك.`
     (أمثلة للمراجعة: منى / صيدلية الهرم / محمود)
   - Button: Visit website ← نص الزرار `تابع الطلب` ← Dynamic URL:
     `https://mashaweer-landing.vercel.app/t/{{1}}` (مثال: `0123456789abcdef0123456789abcdef`)
5. Business settings ← System users ← اعمل System User وادّيله الـ App، واعمل Token دايم بصلاحية
   `whatsapp_business_messaging`.
6. في Supabase: Edge Functions ← Secrets، حط:
   - `WHATSAPP_TOKEN` = التوكن
   - `WHATSAPP_PHONE_NUMBER_ID` = الـ Phone Number ID من صفحة WhatsApp ← API Setup

**ماتبعتش التوكن في الشات.**

## التجربة

اطلب طيار لرقمك، وخلّي الطيار يقبل ويستلم. الرسالة توصل في ثواني. لو ماوصلتش، شوف
`outbound_messages.status` و`error` في Supabase (Table editor).

## التكلفة

حوالي 0.0036 دولار لرسالة Utility لرقم مصري (مصادر خارجية، أكتوبر 2026)؛ راجع جدول أسعار Meta.

## الدخول برسالة واتساب

الشخص بيدوس «ادخل بواتساب»، يبعت رسالة جاهزة لرقم مشاوير، ويرجع يلاقي نفسه داخل. إحنا مابنبعتش أي رسالة، فمفيش تكلفة.
الكود اليدوي من اللوحة شغال جنبه، وهو البديل لو الرسالة ما وصلتش أو لو الشخص مخبّي رقمه على واتساب.

محتاج الخطوات 1 و2 و3 اللي فوق (مش محتاج القالب ولا التوكن)، وبعدهم:

1. Meta App ← Settings ← Basic: انسخ الـ App secret. في Supabase ← Edge Functions ← Secrets حطه باسم `WHATSAPP_APP_SECRET`، وحط كلمة طويلة من عندك باسم `WHATSAPP_VERIFY_TOKEN`.
2. Meta App ← WhatsApp ← Configuration ← Webhook: الـ Callback URL هو `https://xsruopliktoktcixeeqe.supabase.co/functions/v1/whatsapp-webhook`، والـ Verify token نفس الكلمة. وبعدها اشترك في `messages`.
3. حط الرقم في `app_settings`، المفتاح `whatsapp_login_number`، بالشكل `"201xxxxxxxxx"`. الزرار بيظهر ساعتها، ولو فضّيته `""` بيختفي.
