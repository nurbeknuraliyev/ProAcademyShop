# Sayt va fayl xavfsizligi tekshiruvchi

Havola (URL) yoki faylni tekshirib, 0–100 xavf balli, darajasi va texnik tafsilotlarini ko'rsatadigan veb-ilova.

Ochish: https://nurbeknuraliyev.github.io/ProAcademyShop/tekshiruv/

| Ball | Daraja |
|------|--------|
| 0–29 | Xavfsiz |
| 30–59 | Shubhali |
| 60–100 | Xavfli |

## Sayt tekshiruvi

**Xavfsizlik bazalari** (server ulanganda): VirusTotal (70+ antivirus va URL skanerlari), Google Safe Browsing, URLhaus (abuse.ch).

**Sahifaning haqiqiy kontenti**: parol va bank karta maydonlari, forma ma'lumotni qayerga yuborishi, Telegram/Discord botga yuborish, brend taqlidi (sarlavha + domen), yashirilgan (obfuskatsiya) kod, kripto-mayner, ko'rinmas iframe, avtomatik yo'naltirish, dastur yuklab beruvchi havolalar.

**Texnik ma'lumotlar**: birinchi bayt vaqti (TTFB), yuklab olish vaqti, hajm, oqim tezligi, yo'naltirishlar zanjiri (har bir qadam status kodi va vaqti bilan), har bir serverning IP manzillari (IPv4/IPv6), mamlakati, shahri, ASN va provayderi, server sarlavhalari va xavfsizlik sarlavhalari (HSTS, CSP...), NS/MX/SPF/DNSSEC, domen ro'yxatdan o'tgan sana (RDAP), SSL sertifikati (Certificate Transparency).

**URL tuzilishi**: HTTPS, IP manzil, punycode, `@` belgisi, shubhali zonalar, qisqartiruvchilar, typosquatting (Levenshtein masofasi va o'xshash harflar: rn→m, 0→o), phishing so'zlari va h.k.

## Fayl tekshiruvi

Fayl brauzerda tahlil qilinadi (serverga yuborilmaydi): haqiqiy turi (magic bytes) va kengaytma mosligi, ikki kengaytma (`hujjat.pdf.exe`), RLO belgisi, Office makroslari, PDF ichidagi JavaScript/Launch/EmbeddedFile, arxiv ichidagi dasturlar, parolli arxiv, APK xavfli ruxsatlari, UPX/Themida qadoqlash, entropiya, shubhali buyruqlar (yashirin PowerShell, process injection, keylogger, ransomware, parol o'g'irlash). SHA-256 izi VirusTotal va MalwareBazaar bazalarida qidiriladi. Istasangiz, faylning o'zini VirusTotal'ga yuborish mumkin.

## Ikki rejim

1. **Serversiz** (sozlash shart emas): URL tuzilishi, sahifa kontenti (ochiq proksi orqali), DNS, IP joylashuvi, domen yoshi, fayl mahalliy tahlili.
2. **Shaxsiy server bilan** (eng kuchli): yuqoridagilar + VirusTotal, Google Safe Browsing, URLhaus, MalwareBazaar, aniq tezlik o'lchovi, to'liq yo'naltirishlar zanjiri, server sarlavhalari va SSL sertifikati.

## Serverni o'rnatish (Cloudflare Worker, bepul, ~10 daqiqa)

1. Bepul kalitlarni oling:
   - VirusTotal: https://www.virustotal.com da ro'yxatdan o'ting → profil → API Key.
   - Google Safe Browsing: https://console.cloud.google.com → yangi loyiha → "Safe Browsing API" ni yoqing → Credentials → API key.
   - abuse.ch (URLhaus va MalwareBazaar): https://auth.abuse.ch → Auth-Key.
2. https://dash.cloudflare.com da ro'yxatdan o'ting → **Workers & Pages** → **Create** → **Create Worker** → nom bering (masalan `sayt-xavfsizligi`) → **Deploy**.
3. **Edit code** ni bosing, `worker/worker.js` faylining butun matnini nusxalab qo'ying → **Deploy**.
4. Worker → **Settings** → **Variables and Secrets** → **Add**, turi *Secret*:
   - `VT_API_KEY`, `GSB_API_KEY`, `ABUSECH_KEY` — kalitlaringiz.
   - `ALLOWED_ORIGIN` = `https://nurbeknuraliyev.github.io` (boshqa saytlar kalitlaringizdan foydalana olmasligi uchun).
5. Sayt pastidagi **Sozlamalar** bo'limiga worker manzilini (`https://sayt-xavfsizligi.<nom>.workers.dev`) kiriting va Saqlash'ni bosing. "Server ulangan" yozuvi chiqadi.

Yoki buyruq qatori orqali: `cd worker && npx wrangler deploy`, keyin `npx wrangler secret put VT_API_KEY` va h.k.

VirusTotal bepul kaliti daqiqasiga 4 ta, kuniga 500 ta so'rovga ruxsat beradi.

## Ishlab chiquvchilar uchun

- `analyzer.js` — barcha baholash qoidalari (brauzer va Node'da ishlaydi).
- `src/app.html` — sahifa. `node build.mjs` uni `analyzer.js` bilan birlashtirib, bitta mustaqil `index.html` yaratadi.
- `worker/worker.js` — Cloudflare Worker.
- Testlar: `node test.js` va `node worker/test-worker.mjs`.
