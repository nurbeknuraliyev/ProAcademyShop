# Lyuks Garaj — 3D V12 sedan

Brauzerda ishlaydigan 3D garaj, ikki mashina bilan:

- **Realistik sport-kar** — professional 3D model (teksturalar, lak, shisha), 49 qismga ajraladi.
- **V12 sedan** — Phantom uslubidagi sxematik model, ichki mexanizmlari bilan 84 qismga ajraladi.

- Bosish — qismni tanlash va ma'lumot (material, massa, vazifasi); ikki marta bosish — ajratish / joyiga qo'yish.
- **Haqiqiy tartib**: qism faqat ustidagi qismlar olingandan keyin chiqadi (masalan, svechaga yetish uchun kapot → qopqoq → g'altaklar).
- **Qayta terish o'yini**: mashina to'liq ajratiladi, siz uni to'g'ri tartibda vaqt bo'yicha yig'asiz.
- Rentgen, rang tanlash, kamera ko'rinishlari, ← / → tugmalari bilan bosqichma-bosqich ajratish.

## Shahar bo'limi

`/street/` sahifasida Toshkentdagi Amir Temur shoh ko'chasining 3D modeli bor (~5 km). Binolar, yo'llar va yashil hududlar OpenStreetMap va Overture Maps ma'lumotlaridan olingan (© OpenStreetMap hissadorlari, ODbL). Mashinani klaviatura yoki ekrandagi tugmalar bilan haydash mumkin.

## Litsenziya va mualliflik

- Realistik model: **"Car Concept"** — Eric Chadwick / Darmstadt Graphics Group, [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/), manba: [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept). Asl model: Unity Fan (CC0). Khronos logotiplari saytda ko'rsatilmaydi.
- V12 sedan kod bilan qurilgan (Three.js); rasmiy logotip va emblemalar ishlatilmagan.

## Tuzilma

```
index.html      tayyor garaj (GitHub Pages shu faylni ko'rsatadi)
models/         realistik 3D model (konsept.glb)
garaj/          garaj manba kodi: cd garaj && npm i && npm run build
shop/           Proacademy kiyim do'koni (/shop/ manzilida)
tekshiruv/      sayt xavfsizligi tekshiruvchisi (/tekshiruv/)
street/         shahar bo'limi: Amir Temur ko'chasi 3D, mashina haydash (/street/)
```
