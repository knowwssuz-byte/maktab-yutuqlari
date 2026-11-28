# Maktab yutuqlari

O‘zbek tilidagi yopiq portal. Maktab, o‘quv yili, sinf va o‘quvchi orqali yutuqlarga o‘tiladi. Asosiy ilova Next.js App Router, TypeScript va Tailwind CSS bilan yozilgan. Hisoblar Supabase Auth’da, ma’lumotlar PostgreSQL’da, sertifikatlar private Storage bucket’da saqlanadi.

## Lokal ishga tushirish

Node.js 22 yoki 24, npm va lokal Supabase uchun Docker kerak. Supabase CLI versiyasi loyihaning devDependencies ro‘yxatida mahkamlangan.

1. `npm ci` buyrug‘ini bajaring.
2. `npx supabase start` bilan lokal xizmatlarni ishga tushiring. Migratsiyalar yangi lokal bazaga qo‘llanadi.
3. `cp .env.example .env.local` qiling. Lokal API URL, anon kaliti va server kalitini `.env.local` ga kiriting. Qiymatlarni `npx supabase status` orqali olasiz.
4. Quyidagi tartibda admin yarating. Keyin `npm run dev` buyrug‘ini ishga tushirib, `http://localhost:3000` ni oching.

## Birinchi admin

Ishonchli kompyuterda `.env.local` ichiga maqsadli loyihaning `SUPABASE_URL` va `SUPABASE_SERVICE_ROLE_KEY` qiymatlarini kiriting. Server kalitini Supabase Dashboard → Project Settings → API Keys orqali oling. Terminalda quyidagini bajaring.

```sh
npm ci
npm run admin:create -- maktab.admin
```

Terminal vaqtinchalik parolni yashirin so‘raydi. 12–72 belgili parol kiriting. Portalda `maktab.admin` va shu parol bilan kiring. Birinchi kirishda yangi parolni belgilang. Yangi admin kerak bo‘lsa, skriptni boshqa login bilan ishga tushirish mumkin. Oddiy hisoblarni **Boshqaruv → Foydalanuvchilar** orqali yarating.

## Boshqarish

- **Maktablar → O‘quv yillari → Sinflar** ketma-ketligida boshlang. Yilni `2026/2027`, sinfni `7-A` ko‘rinishida kiriting.
- **O‘quvchilar** bo‘limida ko‘rinadigan ism va to‘liq F.I.Sh. alohida kiritiladi. Tahrirlashda sinfni almashtirish o‘quvchining ID’sini va yutuqlarini saqlaydi.
- **Yutuqlar** shaklida qoralamani oldindan ko‘ring. «E’lon qilish» belgisi o‘chirilgan holda saqlansa, uni keyin ro‘yxatdan e’lon qilish mumkin. Sertifikat uchun 3 MiB gacha PDF, JPG, PNG yoki WebP tanlanadi. Sertifikatni foydalanuvchilarga ko‘rsatish alohida sozlanadi.
- **Foydalanuvchilar → Ruxsatlar** orqali butun maktabga yoki muayyan o‘quv yilidagi bitta sinfga ruxsat bering. Bir nechta sinfni ketma-ket qo‘shish mumkin. Shu oynada mavjud ruxsatlar bekor qilinadi.
- Hisob faolsizlantirilsa, navbatdagi himoyalangan so‘rov rad etiladi. Parol tiklanganda avvalgi sessiya qayta kira olmaydi. Avval berilgan sertifikat havolasi 45 soniya amal qiladi.
- **Amallar tarixi** oxirgi 500 amalni ko‘rsatadi. Bazadagi jurnal to‘liq saqlanadi. Yozuv UUID’si, vaqt va amal egasi qayd etiladi.
- Arxivlangan maktab, sinf yoki o‘quvchini boshqaruvdagi «Arxivda» filtri orqali qaytarish mumkin.

## Mavjud Supabase loyihasiga ulash

Ushbu portalning production bazasi **speakly-pronunciation-ai** loyihasida. `public.maktab_*` jadvallari, `maktab_private` sxemasi, `maktab-sertifikatlar` bucket’i va `maktab-service` Edge Function portalga tegishli. Auth triggerlari `@login.maktab.invalid` xizmat domenini ajratadi. Mavjud loyiha uchun global Auth sozlamalarini almashtirmang. Lokal `supabase/config.jsonc` alohida lokal stack uchun yozilgan.

Yangi bazada `supabase/migrations/` SQL fayllarini vaqt bo‘yicha tartibda qo‘llang. Umumiy bazaga integratsiyada shu migratsiyalarni uning mavjud migratsiyalar tarixiga qo‘shing. Mavjud jadvallarni qayta yaratish yoki umumiy bazaga reset qilish talab etilmaydi. Supabase Data API’da `public` sxemasi ochiq bo‘lishi kerak. Har bir jadval ruxsati RLS orqali tekshiriladi.

## Vercel

Next.js presetini tanlang. Production uchun `SUPABASE_URL` va `SUPABASE_ANON_KEY` ni kiriting. Server imtiyozlari uchun quyidagi variantlar mavjud.

- **Ajratilgan Supabase loyihasi.** `SUPABASE_SERVICE_ROLE_KEY` ni faqat server muhiti uchun kiriting.
- **Umumiy loyiha uchun ushbu production konfiguratsiyasi.** Vercel’da 32 tasodifiy baytdan olingan, hex formatidagi 64 belgili `PORTAL_BRIDGE_KEY` saqlanadi. Supabase server kaliti Edge Function muhitida qoladi. `maktab_private.bridge_keys.fingerprint` ustunida ushbu matnning SHA-256 hex xeshi saqlanadi. `supabase/functions/maktab-service/index.ts` ni deploy qiling. Funksiya so‘rovni kalit xeshi orqali, admin amallarini esa qo‘shimcha ravishda joriy foydalanuvchi JWT’si va bazadagi rol orqali tekshiradi. Shu sababli funksiya uchun `verify_jwt=false` ishlatiladi. Matnli maxfiy kalitni bazaga yoki repoga yozmang.

Production deploydan keyin HTTPS orqali `/` kirish sahifasini, sessiyasiz `/api/portal` uchun 401 javobini va admin yordamida yaratilgan hisobni tekshiring. Maxfiy sozlamalar o‘zgarsa, qayta deploy qiling. Barcha xizmat kalitlari serverga tegishli. Ular uchun `NEXT_PUBLIC_` prefiksidan foydalanmang.

## Tekshiruv

```sh
npm run lint
npm run typecheck
npm run test:rls
npm run build
```

Brauzer sinovi uchun lokal stack va Next serverini ishga tushiring. `npx playwright install chromium`, keyin `node --env-file=.env.local tests/flows.mjs` ni bajaring. `TEST_STORAGE=1` bo‘lsa, haqiqiy Storage’da yopiq va ochiq sertifikatlar ham tekshiriladi. Sinov o‘zi to‘qima loginlar va vaqtinchalik parollar yaratadi. Tashqi server sinovi uchun `TEST_BASE_URL`, ajratilgan `TEST_ADMIN_LOGIN` va `TEST_ADMIN_PASSWORD` ishlatiladi. `TEST_FIRST_CHANGE=true` vaqtinchalik parol bilan birinchi kirishni sinaydi. Skrinshotlar `SCREENSHOT_DIR` yoki `test-results/` ga tushadi. E2E sinov yozuvlar yaratadi, shu sababli takroriy sinovlar uchun alohida test ma’lumotlaridan foydalaning.
