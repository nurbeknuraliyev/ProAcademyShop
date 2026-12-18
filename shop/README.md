# Proacademy kiyimlar do'koni

Proacademy brendli kiyimlar uchun onlayn do'kon: kiyimlar 3D ko'rinishda aylanadi, tanlash o'yin menyusi uslubida (noyoblik darajalari: Oddiy → Oltin seriya).

- **Talabalar** telefon raqami + parol bilan akkaunt ochadi, savatga qo'shadi (rang, o'lcham, miqdor), yetkazish va to'lov turini tanlab buyurtma beradi, o'z buyurtmalari holatini ko'radi.
- **Admin panel**: barcha buyurtmalar va ularning holati (yangi → tasdiqlandi → tayyor → yetkazildi / bekor); menyu — nom, narx, o'lcham bo'yicha qoldiq, ranglar, tavsif, sotuvda/yashirin, tartib; shablon (dizayn) asosida yangi tovar qo'shish. Buyurtma bekor qilinsa qoldiq omborga qaytadi.

## Ikki rejim

1. **Namuna rejimi** (server yo'q, `DEFAULT_API` bo'sh): hamma ma'lumot (akkauntlar, buyurtmalar, menyu) shu brauzerning `localStorage`ida saqlanadi. Admin paroli: `admin123`. Faqat ko'rib chiqish uchun — boshqa qurilmadagi buyurtmalar ko'rinmaydi, haqiqiy savdo uchun yaramaydi.
2. **Server rejimi** (Cloudflare Worker + KV): akkauntlar, buyurtmalar va menyu serverda. Parollar PBKDF2 bilan xeshlanadi, kirish tokeni HMAC bilan imzolanadi (30 kun). Admin paroli Worker sozlamasidan olinadi.

## Serverni o'rnatish (Cloudflare, bepul)

### A) Dashboard orqali

1. https://dash.cloudflare.com → **Storage & Databases** → **Workers KV** → **Create namespace** → nom: `proacademy-merch`.
2. **Workers & Pages** → **Create** → **Create Worker** → nom: `proacademy-merch` → **Deploy**.
3. **Edit code** → `worker/worker.js` matnini to'liq qo'ying → **Deploy**.
4. Worker → **Settings** → **Bindings** → **Add** → *KV namespace*: Variable name `DB`, namespace — 1-qadamdagisi.
5. Worker → **Settings** → **Variables and Secrets** → **Add**:
   - *Secret* `AUTH_SECRET` — uzun tasodifiy satr (masalan `openssl rand -base64 48`).
   - *Secret* `ADMIN_PASSWORD` — admin paroli (kuchli bo'lsin).
   - *Text* `ALLOWED_ORIGIN` — sayt manzili, masalan `https://nurbeknuraliyev.github.io` (bir nechtasi vergul bilan; `*` — hammaga ruxsat).
6. Tekshirish: `https://proacademy-merch.<subdomen>.workers.dev/api/health` → `{"ok":true}`.

### B) wrangler CLI orqali

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create DB        # chiqqan id ni wrangler.toml dagi BU_YERGA_KV_ID o'rniga yozing
# wrangler.toml → [vars] ALLOWED_ORIGIN ni o'z domeningizga moslang
npx wrangler secret put AUTH_SECRET
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```

## Saytni serverga ulash

Ikki usuldan biri:

- `src/app.js` boshida `const DEFAULT_API = 'https://proacademy-merch.<subdomen>.workers.dev';` deb yozing, so'ng `node build.mjs` (yangi `index.html` yig'iladi).
- Yoki saytni bir marta `?api=https://proacademy-merch.<subdomen>.workers.dev` bilan oching — manzil shu brauzerda eslab qolinadi (`?api=` bo'sh qiymat bilan ochilsa namuna rejimiga qaytadi). Bu faqat shu brauzer uchun; hamma foydalanuvchilar uchun 1-usul kerak.

**Muhim:** serverga ulangandan keyin admin bo'lib kiring va menyuni bir marta **saqlang** — shundan so'ng tovarlar KV'ga yoziladi va buyurtma qabul qilinadi (aks holda server "Do'kon hali sozlanmagan" deydi).

## GitHub Pages'ga joylash

`index.html` — bitta mustaqil fayl (CSS, JS va logo ichida). U endi `shop/` papkasida (sayt manzili: `/shop/`) → **Settings** → **Pages** → *Deploy from a branch* → `main` / `root`. `src/` dagi fayllarni o'zgartirgandan keyin har safar `node build.mjs` ni ishga tushiring.

## API

Token `Authorization: Bearer <token>` sarlavhasida yuboriladi.

| Metod | Yo'l | Kim | Vazifasi |
|-------|------|-----|----------|
| GET | `/api/health` | hamma | Server ishlayaptimi |
| POST | `/api/register` | hamma | `{phone, name, group, password}` → token |
| POST | `/api/login` | hamma | `{phone, password}` → token |
| POST | `/api/admin/login` | hamma | `{password}` → admin token |
| GET | `/api/me` | talaba/admin | Joriy foydalanuvchi |
| GET | `/api/products` | hamma | Menyu (tovarlar, narx, qoldiq) |
| PUT | `/api/products` | admin | Menyuni to'liq saqlash `{products: [...]}` |
| POST | `/api/orders` | talaba | Buyurtma `{lines, deliv, pay, addr, note}`; qoldiq ayiriladi |
| GET | `/api/orders/mine` | talaba | O'z buyurtmalari |
| GET | `/api/orders` | admin | Barcha buyurtmalar (oxirgi 500 ta) |
| PATCH | `/api/orders/PA-...` | admin | Holatni o'zgartirish `{status}` |

Telefon `+998XXXXXXXXX` ko'rinishiga keltiriladi (9 raqam kiritilsa `998` qo'shiladi).

## Fayllar

```
src/app.html     sahifa tuzilishi va CSS (/*LOGO*/, /*APP*/ joylari)
src/app.js       ilova: 3D kiyimlar, savat, akkaunt, admin panel, api (server yoki localStorage)
src/logo.svg     akademiya logotipi
build.mjs        src/ dan bitta index.html yig'adi: node build.mjs
index.html       tayyor sayt (GitHub Pages'ga shu fayl)
worker/worker.js Cloudflare Worker (server)
worker/wrangler.toml  CLI orqali joylash sozlamalari
```

## Haqiqiy fotolar

Admin panel → "Menyu, narx va qoldiq" bo'limida har bir tovarga uchta rasm yuklash mumkin: **Modelda** (kiyimni kiygan odam), **Old tomon** va **Orqa tomon**. Rasm brauzerning o'zida kichraytiriladi (JPEG, 1000–1400 px), keyin "Saqlash" bosiladi.
- Model surati bo'lsa, katalog kartasida va ko'rib chiqish oynasida chizma o'rniga shu surat chiqadi.
- Old/orqa rasmlar bo'lsa, ular 3D aylanuvchi ko'rinishda chizma o'rnini egallaydi. Fon oq yoki shaffof bo'lgan mahsulot suratlari eng yaxshi chiqadi.
- Server rejimida rasmlar KV'da `photo:<id>` kaliti bilan saqlanadi (`POST /api/photos`, `GET /api/photos/<id>`, bitta rasm 1,5 MB gacha). Namuna rejimida esa brauzer xotirasiga faqat bir nechta rasm sig'adi.

## Eslatmalar

- **SMS tasdiqlash yo'q**: akkaunt telefon raqami + parol bilan ochiladi, raqam haqiqatan egasiniki ekani tekshirilmaydi. Parolni tiklash ham yo'q.
- **To'lov tizimlari** (Click, Payme, Uzcard/Humo) faqat yorliq — integratsiya qilinmagan; to'lovni admin qo'lda tasdiqlaydi.
- **KV "eventually consistent"**: oxirgi dona tovarga bir vaqtda ikki buyurtma kelsa, ikkalasi ham o'tib ketishi (ortiqcha sotilishi) mumkin. Talabalar do'koni uchun yetarli; yuklama katta bo'lsa Cloudflare D1 (SQL, tranzaksiya) ga o'tkazing.
- Akademiyaning rasmiy logotipi va nomi faqat akademiya ruxsati bilan ishlatilishi kerak.
