# CHALLENGE ROOM AI
**PLAY. PROVE. SURVIVE.**

## 1. تشغيل تطبيق الويب مباشرة على iPad / المتصفح
افتح الملف `web/index.html` مباشرة في متصفح Safari أو Chrome، أو شغّله عبر خادم محلي بسيط:
```bash
npx serve web
```
*(يمكنك إضافته للشاشة الرئيسية في الآيباد عبر Share -> Add to Home Screen).*

## 2. تشغيل الخادم وقاعدة البيانات (Backend + PostgreSQL + Redis + MinIO)
```bash
docker-compose up -d
cd backend && cp ../.env.example .env && npm install && npx prisma generate && npx prisma migrate dev --name init && npm run prisma:seed && npm run start:dev
```

## 3. تشغيل تطبيق الهاتف (React Native / Expo)
```bash
cd mobile && npm install && npx expo start --tunnel
```

## 4. تشغيل لوحة تحكم الإدارة (Admin Dashboard)
```bash
cd admin && npm install && npm run dev
```
