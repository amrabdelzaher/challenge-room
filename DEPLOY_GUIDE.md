# دليل الإطلاق العالمي — CHALLENGE ROOM AI

تم دمج جميع مفاتيحك السحابية بنجاح داخل ملفات المشروع (`render.yaml` و `backend/.env`):
- قاعدة البيانات: Neon PostgreSQL
- الذاكرة اللحظية: Upstash Redis (TLS)
- تخزين الفيديو: Supabase S3 (`challenge-room-videos` - `eu-west-1`)
- محرك الذكاء الاصطناعي: Google Gemini

## خطوات النشر على Render.com من الآيباد:
1. أنشئ مستودعاً خاصاً (Private Repository) على GitHub باسم `challenge-room-ai` وارفع بداخله محتويات هذا المجلد.
2. افتح موقع [render.com](https://render.com) وسجّل الدخول بحساب GitHub.
3. اضغط على **New +** في الأعلى ← اختر **Blueprint**.
4. اختر مستودع `challenge-room-ai` واضغط **Apply**.
5. سينشئ Render خدمتين تلقائياً:
   - `challenge-room-ai-api`: السيرفر وقاعدة البيانات والذكاء الاصطناعي.
   - `challenge-room-ai-web`: واجهة التطبيق العالمية للمستخدمين.
6. بعد اكتمال البناء، انسخ رابط `challenge-room-ai-api` (مثل `https://challenge-room-ai-api.onrender.com`) وضعه في خانة الخادم أعلى واجهة التطبيق، وسيعمل التطبيق عالمياً بالكامل!
