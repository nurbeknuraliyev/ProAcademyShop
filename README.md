# Sayt xavfsizligi tekshiruvchi

Havolani (URL) tekshirib, 0–100 oralig'ida xavf balli va darajasini ko'rsatadigan veb-ilova.

| Ball | Daraja |
|------|--------|
| 0–29 | Xavfsiz |
| 30–59 | Shubhali |
| 60–100 | Xavfli |

## Nimalarni tekshiradi

- HTTPS bor-yo'qligi, `javascript:` / `data:` havolalari
- Domen o'rniga IP manzil, punycode (`xn--`) domenlar
- URL ichidagi `@` belgisi
- Shubhali domen zonalari (.xyz, .tk, .top, .zip ...)
- Havola qisqartiruvchilar (bit.ly va h.k.)
- Ko'p subdomen, tire va raqamlar, juda uzun URL, nostandart port
- Brendlarga taqlid (paypa1, g00gle, payme, uzcard ...)
- Phishing so'zlari (login, verify, bonus, wallet ...)
- Bajariladigan fayllar (.exe, .apk ...) va yo'naltirish parametrlari

Tekshiruv butunlay brauzerda ishlaydi, sayt ochilmaydi va hech qayerga ma'lumot yuborilmaydi. Bu evristik baho, 100% kafolat emas.

## Ishga tushirish

`index.html` ni yuklab olib, Chrome (yoki boshqa brauzer)da oching. U bitta fayl, boshqa fayl kerak emas. Testlar: `node test.js` (`analyzer.js` dagi kod `index.html` ichida ham bor).
