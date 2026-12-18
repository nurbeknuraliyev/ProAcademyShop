// ====== Sozlamalar ======
// Server (Cloudflare Worker) manzili. Bo'sh bo'lsa sayt "namuna rejimi"da ishlaydi: hamma ma'lumot shu brauzerda saqlanadi.
// Manzilni bu yerga yozish yoki saytni bir marta ?api=https://... bilan ochish mumkin.
const DEFAULT_API = '';
const SHOP_TELEGRAM = ''; // buyurtma matni yuboriladigan Telegram username (ixtiyoriy)
const DEMO_ADMIN_PASSWORD = 'admin123'; // faqat namuna rejimi uchun

const RAR = {
  oddiy:     { n: 'Oddiy',        c: '#b0c3d9', o: 1 },
  talaba:    { n: 'Talaba',       c: '#4b69ff', o: 2 },
  magistr:   { n: 'Magistr',      c: '#8847ff', o: 3 },
  professor: { n: 'Professor',    c: '#d32ce6', o: 4 },
  akademik:  { n: 'Akademik',     c: '#eb4b4b', o: 5 },
  oltin:     { n: 'Oltin seriya', c: '#e4ae39', o: 6 },
};
const CATS = { all: 'Hammasi', rasmiy: 'Pidjak va rasmiy', futbolka: 'Futbolka va polo', xudi: 'Xudi va sviterlar', kurtka: 'Kurtkalar', shim: 'Shimlar', aksessuar: 'Aksessuarlar' };
const STATUS = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', tayyor: 'Tayyor', yetkazildi: 'Yetkazildi', bekor: 'Bekor qilindi' };

// Akademiya ranglari: to'q ko'k, qirollik ko'ki (sayt rangi), qalqon kumushi, oltin hoshiya, grafit, oq, bordo
const C = {
  cream: { n: 'Krem', body: '#e9e2d0', trim: '#13224a', ink: '#13224a', acc: '#5a1a26' },
  charcoal: { n: "Ko'mir", body: '#33373f', trim: '#1d2027', ink: '#e7eaf0', acc: '#c9a54a' },
  navy:  { n: "To'q ko'k", body: '#13224a', trim: '#0b1530', ink: '#eef1f7', acc: '#c9a54a' },
  royal: { n: "Qirollik ko'ki", body: '#1e4fd8', trim: '#113064', ink: '#ffffff', acc: '#e6c66d' },
  white: { n: 'Oq', body: '#f1f3f7', trim: '#13224a', ink: '#13224a', acc: '#1e4fd8' },
  silver:{ n: 'Kumush melanj', body: '#a9b0ba', trim: '#13224a', ink: '#13224a', acc: '#f1f3f7' },
  black: { n: 'Grafit', body: '#1d2027', trim: '#111318', ink: '#e7eaf0', acc: '#c9a54a' },
  gold:  { n: 'Qora-oltin', body: '#121316', trim: '#c9a54a', ink: '#e4b54a', acc: '#f3d27a' },
  bordo: { n: 'Bordo', body: '#5a1a26', trim: '#3a0f18', ink: '#f1e7d0', acc: '#c9a54a' },
  natural:{ n: 'Tabiiy kanop', body: '#e8dcc4', trim: '#13224a', ink: '#13224a', acc: '#1e4fd8' },
  varsity:{ n: "Ko'k-oq", body: '#13224a', sleeve: '#f1f3f7', trim: '#c9a54a', ink: '#f1f3f7', acc: '#c9a54a' },
  varsity2:{ n: 'Bordo-oq', body: '#5a1a26', sleeve: '#efe8da', trim: '#13224a', ink: '#efe8da', acc: '#c9a54a' },
};
const SZ = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

// Dizaynlar: kiyim shakli, logo va yozuv joylashuvi. Narx, nom, qoldiq va boshqalarni admin o'zgartiradi.
const DESIGNS = [
  { id: 'h03', type: 'hoodie', name: 'Oltin gerb xudi', rar: 'oltin', cat: 'xudi', price: 549000, limited: true,
    desc: "Cheklangan seriya. Ko'krakda oltin ip bilan tikilgan qalqon gerbi, kenguru cho'ntakda PROACADEMY yozuvi, orqada oltin arka.",
    mat: "80% paxta, 20% poliester · 380 g/m²", logo: "Ko'krak markazi, oltin kashta", front: ['monoBig', 'pocketWord'], back: ['backArch', 'limited'], colors: ['gold'] },
  { id: 't01', type: 'tee', name: 'Qalqon futbolka', rar: 'oddiy', cat: 'futbolka', price: 129000,
    desc: "Har kunlik futbolka: chap ko'krakda akademiya qalqoni yamog'i, orqada yelka bo'ylab PROACADEMY.",
    mat: '100% paxta · 200 g/m²', logo: "Chap ko'krak, rangli yamoq", front: ['patchLC'], back: ['backWord'], colors: ['navy', 'white', 'silver', 'black'] },
  { id: 't02', type: 'tee', name: 'Kollej arkasi', rar: 'talaba', cat: 'futbolka', price: 149000,
    desc: "Universitet uslubi: ko'krakda yoysimon PROACADEMY, ostida gerb va TOSHKENT. Orqada bo'yin ostida shior.",
    mat: '100% paxta · 220 g/m²', logo: "Ko'krak markazi, yoysimon", front: ['collegeArch'], back: ['neckMotto'], colors: ['white', 'navy', 'royal', 'silver'] },
  { id: 't03', type: 'longsleeve', name: 'Yeng lentasi', rar: 'talaba', cat: 'futbolka', price: 179000,
    desc: "Uzun yengli futbolka: PROACADEMY yozuvi chap yeng bo'ylab, ko'krakda kichik monogram qalqon, orqada katta gerb.",
    mat: '100% paxta · 220 g/m²', logo: "Chap yeng bo'ylab + ko'krak", front: ['sleeveWordL', 'monoChestS'], back: ['backEmblem'], colors: ['black', 'navy', 'white'] },
  { id: 't04', type: 'tee', name: 'Bitiruvchi 2027', rar: 'professor', cat: 'futbolka', price: 169000,
    desc: "Bitiruvchilar uchun: katta 2027 raqami, BITIRUVCHI yozuvi va gerb. Orqada kursdoshlar imzosi uchun ramka.",
    mat: '100% paxta · 220 g/m²', logo: "Ko'krak, raqam ostida", front: ['grad'], back: ['gradBack'], colors: ['white', 'navy', 'bordo'] },
  { id: 'p01', type: 'polo', name: 'Kursant polo', rar: 'magistr', cat: 'futbolka', price: 219000,
    desc: "Rasmiy tadbirlar uchun polo: chap ko'krakda kashta qilingan qalqon, ostida ingichka PROACADEMY. Yoqasida oltin chiziq.",
    mat: 'Pike paxta · 230 g/m²', logo: "Chap ko'krak, kashta", front: ['patchLCword'], back: ['yoke'], colors: ['white', 'navy', 'royal'] },
  { id: 's01', type: 'sweat', name: 'Klassik svitshot', rar: 'magistr', cat: 'xudi', price: 289000,
    desc: "Kampus klassikasi: Alfa Slab shriftida katta PROACADEMY, ostida gerb va lotincha shior lentasi.",
    mat: '80% paxta, 20% poliester · 320 g/m²', logo: "Ko'krak markazi, kollej shrifti", front: ['collegeBig'], back: ['neckMotto'], colors: ['silver', 'navy', 'bordo', 'white'] },
  { id: 'h01', type: 'hoodie', name: 'Gerb xudi', rar: 'magistr', cat: 'xudi', price: 349000,
    desc: "Ko'krak markazida rangli akademiya gerbi, o'ng yengda PROACADEMY, orqada qalpoq ostida QONUN · ADOLAT · JAMIYAT.",
    mat: '80% paxta, 20% poliester · 360 g/m²', logo: "Ko'krak markazi + o'ng yeng", front: ['patchCenter', 'sleeveWordR'], back: ['backTriad'], colors: ['navy', 'black', 'silver', 'royal'] },
  { id: 'h02', type: 'zip', name: 'Navbatchi zip-xudi', rar: 'professor', cat: 'xudi', price: 389000,
    desc: "Fermuarli xudi: chap ko'krakda monogram qalqon, orqada katta gerb va yoysimon PROACADEMY.",
    mat: '80% paxta, 20% poliester · 360 g/m²', logo: "Chap ko'krak + orqa", front: ['monoLC'], back: ['backArch', 'backEmblemS'], colors: ['black', 'navy', 'silver'] },
  { id: 'j01', type: 'varsity', name: 'Akademiya varsity', rar: 'akademik', cat: 'kurtka', price: 689000,
    desc: "Varsity kurtka: chap ko'krakda baxmal \"PA\" harflari, o'ngda rangli gerb, orqada yoysimon PROACADEMY va qalqon. Teri yenglar.",
    mat: "Jun aralash, sun'iy teri yeng", logo: "Ikki ko'krak + butun orqa", front: ['chenillePA', 'patchRC'], back: ['backArch', 'backEmblem'], colors: ['varsity', 'varsity2'] },
  { id: 'j02', type: 'bomber', name: 'Patrul bomber', rar: 'professor', cat: 'kurtka', price: 599000,
    desc: "Bomber kurtka: rangli gerb chap yeng yelkasida (forma uslubi), o'ng ko'krakda PROACADEMY, orqada katta yozuv.",
    mat: 'Neylon, ichi paxtali', logo: "Chap yelka yamog'i", front: ['shoulderPatch', 'wordRC'], back: ['backWordBig'], colors: ['navy', 'black', 'bordo'] },
  { id: 'n01', type: 'joggers', name: 'Sport shim', rar: 'talaba', cat: 'shim', price: 229000,
    desc: "Sport shim: chap oyoq bo'ylab vertikal PROACADEMY, o'ng sonda kichik qalqon.",
    mat: '70% paxta, 30% poliester · 300 g/m²', logo: "Chap oyoq bo'ylab", front: ['legWord', 'legMono'], back: ['backPocket'], colors: ['navy', 'black', 'silver'] },
  { id: 'c01', type: 'cap', name: 'Qalqon kepka', rar: 'talaba', cat: 'aksessuar', price: 109000, oneSize: true,
    desc: "Kepka: old tomonda rangli gerb yamog'i, orqada tasma ustida PROACADEMY.",
    mat: 'Paxta tvil, sozlanadigan tasma', logo: "Old panel, yamoq", front: ['capPatch'], back: ['capBack'], colors: ['navy', 'black', 'white', 'royal'] },
  { id: 'c02', type: 'beanie', name: 'Qishki shapka', rar: 'oddiy', cat: 'aksessuar', price: 89000, oneSize: true,
    desc: "To'qilgan shapka: qaytarmada to'qima yorliq, yorliqda qalqon va PROACADEMY.",
    mat: 'Akril, ikki qavat', logo: "Qaytarma, to'qima yorliq", front: ['beanieLabel'], back: [], colors: ['navy', 'black', 'bordo', 'silver'] },
  { id: 'c03', type: 'scarf', name: 'Akademiya sharfi', rar: 'talaba', cat: 'aksessuar', price: 129000, oneSize: true,
    desc: "Universitet sharfi: akademiya ranglaridagi chiziqlar, bir uchida gerb, ikkinchisida PROACADEMY.",
    mat: "Jun aralash, to'qilgan", logo: "Ikki uchida", front: ['scarfEnds'], back: ['scarfEnds'], colors: ['navy', 'bordo', 'black'] },
  { id: 'r01', type: 'blazer', name: 'Akademiya pidjagi', rar: 'akademik', cat: 'rasmiy', price: 890000,
    desc: "Klassik universitet blazeri: ko'krak cho'ntagida kashta qilingan gerb, oltin tugmalar, ichida oq ko'ylak va akademiya galstugi bilan.",
    mat: "Jun aralash gabardin, ipak astar", logo: "Ko'krak cho'ntagi, kashta nishon", front: ['blazerBadge'], back: [], colors: ['navy', 'bordo', 'charcoal'] },
  { id: 'r02', type: 'tie', name: 'Akademiya galstugi', rar: 'magistr', cat: 'rasmiy', price: 139000, oneSize: true,
    desc: "Diagonal chiziqli an'anaviy universitet galstugi, pastki qismida kichik qalqon.",
    mat: 'Ipak, 8 sm', logo: 'Pastki qism, kichik gerb', front: ['tieCrest'], back: ['tieLabel'], colors: ['navy', 'bordo', 'black'] },
  { id: 'r03', type: 'vest', name: 'Sviter-jilet', rar: 'professor', cat: 'rasmiy', price: 259000,
    desc: "Ko'ylak ustidan kiyiladigan V-yoqali to'qilgan jilet: o'rilgan naqsh, chap ko'krakda kichik qalqon.",
    mat: "Merinos jun aralash", logo: "Chap ko'krak, kashta", front: ['vestMono'], back: ['neckMotto'], colors: ['cream', 'navy', 'silver'] },
  { id: 'k01', type: 'cardigan', name: 'Kutubxona kardigani', rar: 'magistr', cat: 'xudi', price: 329000,
    desc: "Tugmali kardigan: chap ko'krakda monogram qalqon, ikki cho'ntak, orqada yoysimon PROACADEMY.",
    mat: "Paxta-jun aralash, to'qilgan", logo: "Chap ko'krak + orqa", front: ['monoLC'], back: ['backArch'], colors: ['cream', 'navy', 'charcoal'] },
  { id: 'k02', type: 'quarterzip', name: 'Yarim zamokli sviter', rar: 'talaba', cat: 'xudi', price: 279000,
    desc: "Tik yoqali, ko'krakkacha zamokli sviter: chap ko'krakda PROACADEMY yozuvi va qalqon, orqada yelka bo'ylab yozuv.",
    mat: "80% paxta, 20% poliester · 320 g/m²", logo: "Chap ko'krak, yozuv bilan", front: ['qzWord'], back: ['backWord'], colors: ['navy', 'silver', 'black'] },
  { id: 'k03', type: 'rugby', name: 'Regbi futbolka', rar: 'professor', cat: 'futbolka', price: 239000,
    desc: "Keng chiziqli regbi futbolka: oq yoqa, chap ko'krakda gerb, orqada katta 27 raqami.",
    mat: "Qalin paxta · 280 g/m²", logo: "Chap ko'krak + orqa raqam", front: ['patchLC'], back: ['backNumber'], colors: ['navy', 'bordo', 'royal'] },
  { id: 'j03', type: 'track', name: 'Sport kurtka', rar: 'talaba', cat: 'kurtka', price: 349000,
    desc: "Sport kurtka: yenglarda ikki oltin chiziq, chap ko'krakda qalqon, orqada katta PROACADEMY.",
    mat: 'Poliester trikotaj', logo: "Chap ko'krak + orqa", front: ['monoLC'], back: ['backWordBig'], colors: ['navy', 'black', 'bordo'] },
  { id: 'b02', type: 'backpack', name: 'Talaba ryukzagi', rar: 'magistr', cat: 'aksessuar', price: 299000, oneSize: true,
    desc: "Noutbuk bo'limli ryukzak: old cho'ntakda gerb, ostida PROACADEMY yozuvi.",
    mat: "Suv o'tkazmaydigan neylon, 22 l", logo: "Old cho'ntak", front: ['packFront'], back: [], colors: ['navy', 'black', 'charcoal'] },
  { id: 'b01', type: 'tote', name: 'Kutubxona sumkasi', rar: 'oddiy', cat: 'aksessuar', price: 79000, oneSize: true,
    desc: "Kitob va konspektlar uchun kanop sumka: katta monogram gerb, ostida PROACADEMY · KUTUBXONA.",
    mat: 'Kanop · 280 g/m²', logo: "Old tomon markazi", front: ['toteFront'], back: ['toteBack'], colors: ['natural', 'black', 'navy'] },
];
const DMAP = Object.fromEntries(DESIGNS.map(d => [d.id, d]));
const sizesOf = d => d.oneSize ? ['Universal'] : SZ;
function defaultProducts() {
  return DESIGNS.map(d => ({
    id: d.id, design: d.id, name: d.name, price: d.price, rar: d.rar, cat: d.cat, desc: d.desc, mat: d.mat, logo: d.logo,
    colors: [...d.colors], stock: Object.fromEntries(sizesOf(d).map(s => [s, d.limited ? 10 : 30])), active: true, limited: !!d.limited,
  }));
}
// mahsulot + dizayn = ko'rsatiladigan tovar
function hydrate(p) {
  const d = DMAP[p.design] || DESIGNS[0];
  return { ...p, type: d.type, front: d.front, back: d.back, oneSize: d.oneSize, vars: (p.colors.length ? p.colors : d.colors).filter(k => C[k]).map(k => ({ key: k, ...C[k] })) };
}

// ---------- yordamchilar ----------
const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + " so'm";
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function shade(hex, a) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const t = a < 0 ? 0 : 255, p = Math.abs(a);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function normPhone(s) {
  const d = String(s || '').replace(/\D/g, ''); const n = d.length === 9 ? '998' + d : d;
  return /^998\d{9}$/.test(n) ? '+' + n : null;
}
const prettyPhone = p => p ? p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4') : '';
let UID = 0;

// ---------- kiyim shakllari (viewBox 0 0 300 300) ----------
const SHAPES = {
  tee: 'M100 48 L128 38 Q150 56 172 38 L200 48 L252 82 L232 122 L208 110 L208 268 L92 268 L92 110 L68 122 L48 82 Z',
  sweat: 'M104 54 L130 44 Q150 58 170 44 L196 54 L238 80 L262 226 L234 234 L210 128 L210 262 L90 262 L90 128 L66 234 L38 226 L62 80 Z',
  joggers: 'M98 40 L202 40 L214 262 L170 262 L152 110 L148 110 L130 262 L86 262 Z',
  cap: 'M68 186 Q66 96 150 90 Q234 96 232 186 Z',
  beanie: 'M80 196 Q76 88 150 82 Q224 88 220 196 Z',
  scarf: 'M108 40 Q150 72 192 40 L198 74 L194 262 L166 262 L166 86 Q150 92 134 86 L134 262 L106 262 L102 74 Z',
  tote: 'M78 112 L222 112 L230 272 L70 272 Z',
};
SHAPES.blazer = 'M104 52 L130 42 L150 60 L170 42 L196 52 L238 80 L262 226 L234 234 L212 130 L214 268 L86 268 L88 130 L66 234 L38 226 L62 80 Z';
SHAPES.vest = 'M108 54 L130 44 L150 120 L170 44 L192 54 Q186 104 210 130 L210 262 L90 262 L90 130 Q114 104 108 54 Z';
SHAPES.tie = 'M141 30 L159 30 L162 52 L170 236 L150 270 L130 236 L138 52 Z';
SHAPES.backpack = 'M92 84 Q92 62 114 60 L186 60 Q208 62 208 84 L214 262 Q214 274 202 274 L98 274 Q86 274 86 262 Z';
SHAPES.longsleeve = SHAPES.sweat; SHAPES.cardigan = SHAPES.sweat; SHAPES.quarterzip = SHAPES.sweat; SHAPES.rugby = SHAPES.sweat; SHAPES.track = SHAPES.sweat; SHAPES.hoodie = SHAPES.sweat; SHAPES.zip = SHAPES.sweat;
SHAPES.bomber = SHAPES.sweat; SHAPES.varsity = SHAPES.sweat; SHAPES.polo = SHAPES.tee;
const SLEEVES = 'M104 54 L62 80 L38 226 L66 234 L90 128 Z M196 54 L238 80 L262 226 L234 234 L210 128 Z';

// ---------- logotip va yozuv elementlari (markaz 0,0) ----------
// Bir rangli gerb: qalqon, kesishgan qilichlar, doira ichida ochiq kitob — akademiya gerbining kashta/bosma uchun soddalashtirilgan talqini
function mono(ink, acc, bg) {
  return `<g>
    <g stroke="${ink}" stroke-width="3.2" stroke-linecap="round"><path d="M-36 -46 L34 42"/><path d="M36 -46 L-34 42"/></g>
    <g fill="${ink}"><path d="M-40 -50 l6 -2 l2 6 z"/><path d="M40 -50 l-6 -2 l-2 6 z"/></g>
    <path d="M-27 -36 Q0 -41 27 -36 L26 4 Q25 28 0 40 Q-25 28 -26 4 Z" fill="${bg}" stroke="${ink}" stroke-width="3"/>
    <path d="M-21 -30 Q0 -34 21 -30 L20 3 Q19 22 0 32 Q-19 22 -20 3 Z" fill="none" stroke="${acc}" stroke-width="1.4"/>
    <circle cx="0" cy="-2" r="14" fill="none" stroke="${ink}" stroke-width="1.8"/>
    <g fill="${ink}"><path d="M-10 -8 Q-5 -10 -1 -7 L-1 5 Q-5 2 -10 4 Z"/><path d="M10 -8 Q5 -10 1 -7 L1 5 Q5 2 10 4 Z"/></g>
    <path d="M-0.9 -11 h1.8 v6 l-.9 -1.2 l-.9 1.2 z" fill="${acc}"/>
    <path d="M0 18 l2.4 5 l5.4 .6 l-4 3.6 l1.1 5.3 l-4.9 -2.7 l-4.9 2.7 l1.1 -5.3 l-4 -3.6 l5.4 -.6 z" fill="${acc}"/>
  </g>`;
}
const patch = () => `<use href="#paLogo" x="-31" y="-37" width="62" height="74" filter="url(#patch)"/>`;
const T = (txt, o) => `<text x="${o.x || 0}" y="${o.y || 0}" text-anchor="middle" font-family="${o.f || 'Oswald, sans-serif'}" font-weight="${o.w || 700}" font-size="${o.s}" letter-spacing="${o.ls || 0}" fill="${o.c}"${o.st ? ` stroke="${o.st}" stroke-width="${o.sw || 2}" paint-order="stroke"` : ''}>${txt}</text>`;
function arch(txt, r, c, s, o = {}) {
  const id = 'a' + (UID++);
  const d = `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`;
  return `<path id="${id}" d="${d}" fill="none"/><text text-anchor="middle" font-family="${o.f || 'Alfa Slab One, Oswald, serif'}" font-size="${s}" letter-spacing="${o.ls || 1}" fill="${c}"${o.st ? ` stroke="${o.st}" stroke-width="${o.sw || 2.4}" paint-order="stroke"` : ''}><textPath href="#${id}" startOffset="50%">${txt}</textPath></text>`;
}
const at = (x, y, s, inner, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;

const PRINTS = {
  monoBig: (k) => at(150, 138, 1.05, mono(k.ink, k.acc, k.body)),
  pocketWord: (k) => T('PROACADEMY', { x: 150, y: 228, s: 15, ls: 3, c: k.ink }) + `<rect x="114" y="234" width="72" height="1.6" fill="${k.acc}"/>`,
  patchLC: () => at(180, 102, .42, patch()),
  patchRC: () => at(182, 112, .42, patch()),
  patchCenter: () => at(150, 140, .95, patch()),
  patchLCword: (k) => at(182, 100, .38, patch()) + T('PROACADEMY', { x: 182, y: 128, s: 6.5, ls: 1.4, c: k.ink }),
  shoulderPatch: () => at(80, 104, .36, patch(), -14),
  wordRC: (k) => T('PROACADEMY', { x: 120, y: 106, s: 9, ls: 1.6, c: k.ink }) + `<rect x="98" y="110" width="44" height="1.4" fill="${k.acc}"/>`,
  monoLC: (k) => at(182, 108, .42, mono(k.ink, k.acc, k.body)),
  monoChestS: (k) => at(150, 104, .42, mono(k.ink, k.acc, k.body)),
  collegeArch: (k) => `<g transform="translate(150 150)">${arch('PROACADEMY', 58, k.ink, 17, { st: k.acc, sw: 1.6 })}</g>` + at(150, 160, .58, mono(k.ink, k.acc, k.body)) + T('TOSHKENT', { x: 150, y: 196, s: 9, ls: 4, c: k.acc }),
  collegeBig: (k) => T('PROACADEMY', { x: 150, y: 126, s: 20, ls: .6, c: k.ink, f: 'Alfa Slab One, Oswald, serif', w: 400, st: k.acc, sw: 1.6 })
    + at(150, 166, .5, mono(k.ink, k.acc, k.body))
    + `<path d="M98 200 L202 200 L196 208 L202 216 L98 216 L104 208 Z" fill="${k.ink}"/>` + T('ET DOCERE ET DISCERE', { x: 150, y: 211, s: 7, ls: 1.4, c: k.body }),
  grad: (k) => T('BITIRUVCHI', { x: 150, y: 110, s: 13, ls: 5, c: k.ink }) + T('2027', { x: 150, y: 170, s: 60, ls: 1, c: k.body, st: k.ink, sw: 3, f: 'Alfa Slab One, serif', w: 400 })
    + at(150, 208, .4, mono(k.ink, k.acc, k.body)) + T('PROACADEMY', { x: 150, y: 240, s: 9, ls: 3, c: k.acc }),
  gradBack: (k) => T('PROACADEMY · 2027', { x: 150, y: 82, s: 10, ls: 2, c: k.ink }) + `<rect x="104" y="94" width="92" height="140" fill="none" stroke="${k.ink}" stroke-width="1.4" stroke-dasharray="3 3"/>`
    + Array.from({ length: 9 }, (_, i) => `<rect x="112" y="${104 + i * 14}" width="${60 + (i * 37) % 22}" height="3" rx="1.5" fill="${k.ink}" opacity=".45"/>`).join(''),
  chenillePA: (k) => T('PA', { x: 118, y: 140, s: 44, c: k.acc, st: k.ink, sw: 4, f: 'Alfa Slab One, serif', w: 400 }),
  sleeveWordL: (k) => at(66, 156, 1, T('PROACADEMY', { s: 13, ls: 2.6, c: k.ink }), -79),
  sleeveWordR: (k) => at(234, 156, 1, T('PROACADEMY', { s: 12, ls: 2.4, c: k.ink }), 79),
  legWord: (k) => at(112, 160, 1, T('PROACADEMY', { s: 13, ls: 3, c: k.ink }), -86),
  legMono: (k) => at(178, 84, .3, mono(k.ink, k.acc, k.body)),
  capPatch: () => at(150, 140, .58, patch()),
  capBack: (k) => T('PROACADEMY', { x: 150, y: 150, s: 12, ls: 2, c: k.ink }),
  beanieLabel: (k) => `<rect x="118" y="196" width="64" height="30" rx="2" fill="${k.ink}"/>` + at(132, 211, .22, mono(k.body, k.acc, k.ink)) + T('PROACADEMY', { x: 160, y: 214, s: 6.6, ls: .6, c: k.body }),
  scarfEnds: (k) => at(120, 226, .26, mono(k.ink, k.acc, k.body)) + at(180, 214, 1, T('PROACADEMY', { s: 8.5, ls: 1.4, c: k.ink }), -90),
  toteFront: (k) => at(150, 182, .9, mono(k.ink, k.acc, k.body)) + T('PROACADEMY', { x: 150, y: 248, s: 15, ls: 3, c: k.ink }) + T('KUTUBXONA', { x: 150, y: 262, s: 7, ls: 4, c: k.acc }),
  toteBack: (k) => T('ET DOCERE ET DISCERE', { x: 150, y: 196, s: 10, ls: 2, c: k.ink, f: 'Alfa Slab One, serif', w: 400 }),
  blazerBadge: (k) => at(181, 108, .3, patch()) + T('PROACADEMY', { x: 181, y: 133, s: 4.6, ls: 1, c: k.acc }),
  tieCrest: (k) => `<rect x="138" y="206" width="24" height="26" fill="${k.body}"/>` + at(150, 220, .2, mono(k.acc, k.ink, k.body)),
  tieLabel: (k) => `<rect x="140" y="170" width="20" height="40" rx="2" fill="#f1f3f7"/>` + at(150, 190, 1, T('PROACADEMY', { s: 3.4, ls: .3, c: k.body }), -90),
  vestMono: (k) => at(180, 104, .26, mono(k.ink, k.acc, k.body)),
  qzWord: (k) => at(182, 98, .26, mono(k.ink, k.acc, k.body)) + T('PROACADEMY', { x: 182, y: 124, s: 7.5, ls: 1.4, c: k.ink }),
  backNumber: (k) => T('PROACADEMY', { x: 150, y: 96, s: 12, ls: 3, c: '#f1f3f7', st: k.body, sw: 3 }) + T('27', { x: 150, y: 190, s: 84, c: '#f1f3f7', st: k.body, sw: 4, f: 'Alfa Slab One, serif', w: 400 }),
  packFront: (k) => at(150, 196, .55, mono(k.ink, k.acc, k.body)) + T('PROACADEMY', { x: 150, y: 248, s: 11, ls: 2.4, c: k.ink }),
  backWord: (k) => T('PROACADEMY', { x: 150, y: 86, s: 15, ls: 3, c: k.ink }) + T('QONUN · ADOLAT · JAMIYAT XAVFSIZLIGI', { x: 150, y: 99, s: 5.2, ls: 1, c: k.acc }),
  neckMotto: (k) => T('ET DOCERE ET DISCERE', { x: 150, y: 82, s: 6, ls: 1.6, c: k.ink }) + at(150, 98, .14, mono(k.ink, k.acc, k.body)),
  backEmblem: (k) => at(150, 150, 1.2, mono(k.ink, k.acc, k.body)),
  backEmblemS: (k) => at(150, 160, .9, mono(k.ink, k.acc, k.body)),
  backArch: (k) => `<g transform="translate(150 ${k._type === 'hoodie' || k._type === 'zip' ? 140 : 132})">${arch('PROACADEMY', 66, k.ink, 19, { st: k.acc, sw: 1.4 })}</g>`,
  backTriad: (k) => T('PROACADEMY', { x: 150, y: 116, s: 22, ls: 2, c: k.ink }) + `<rect x="96" y="124" width="108" height="2" fill="${k.acc}"/>` + T('QONUN · ADOLAT · JAMIYAT', { x: 150, y: 140, s: 8.5, ls: 2, c: k.ink }),
  limited: (k) => T('CHEKLANGAN SERIYA · 001/100', { x: 150, y: 236, s: 7, ls: 2, c: k.acc }),
  yoke: (k) => T('PROACADEMY', { x: 150, y: 78, s: 8, ls: 3, c: k.ink }),
  backWordBig: (k) => T('PRO', { x: 150, y: 128, s: 40, ls: 4, c: k.ink }) + T('ACADEMY', { x: 150, y: 164, s: 30, ls: 3, c: k.ink }) + `<rect x="104" y="174" width="92" height="3" fill="${k.acc}"/>` + T('TOSHKENT', { x: 150, y: 192, s: 9, ls: 5, c: k.acc }),
  backPocket: (k) => `<path d="M104 80 h34 v26 h-34z M162 80 h34 v26 h-34z" fill="none" stroke="${shade(k.body, -.35)}" stroke-width="1.5"/>` + at(179, 92, .16, mono(k.ink, k.acc, k.body)),
};

// ---------- realizm: burmalar, choklar, mato ----------
const TOPS = ['sweat', 'hoodie', 'zip', 'bomber', 'varsity', 'longsleeve', 'cardigan', 'quarterzip', 'rugby', 'track', 'blazer'];
function folds(t, side) {
  const D = (d, w = 11, o = .55) => `<path d="${d}" stroke="#000" stroke-opacity="${o}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const L = (d, w = 9, o = .22) => `<path d="${d}" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  let f = '';
  if (t === 'tee' || t === 'polo') f = D('M94 116 Q112 160 104 214') + D('M206 116 Q188 160 196 214') + D('M104 250 Q128 238 150 252 Q172 238 196 250', 7, .26)
    + D('M70 92 Q84 104 80 118', 6, .3) + D('M230 92 Q216 104 220 118', 6, .3) + L('M128 120 Q122 170 132 226', 14) + L('M176 128 Q182 170 172 220', 10, .1) + D('M150 140 Q146 190 152 240', 6, .12);
  if (TOPS.includes(t)) f = D('M94 134 Q112 176 104 230') + D('M206 134 Q188 176 196 230') + D('M100 240 Q126 228 150 242 Q174 228 200 240', 7, .26)
    + D('M64 120 Q78 136 68 160', 6, .3) + D('M236 120 Q222 136 232 160', 6, .3) + D('M48 190 Q62 200 74 186', 6, .32) + D('M252 190 Q238 200 226 186', 6, .32)
    + L('M128 120 Q120 170 130 222', 14) + L('M178 126 Q184 170 174 216', 10, .1) + L('M56 110 Q48 160 50 210', 6, .1) + L('M244 110 Q252 160 250 210', 6, .1);
  if (t === 'blazer') f += D('M118 160 Q122 200 112 250', 8, .3) + D('M182 160 Q178 200 188 250', 8, .3);
  if (t === 'vest') f = D('M100 140 Q112 190 104 240') + D('M200 140 Q188 190 196 240') + L('M126 140 Q120 190 128 240', 12);
  if (t === 'tie') f = L('M146 60 Q144 150 148 240', 6, .25);
  if (t === 'backpack') f = D('M92 240 Q150 266 208 240', 10, .35) + L('M120 100 Q130 96 160 98', 10, .2);
  if (t === 'joggers') f = D('M102 160 Q116 170 130 160', 7, .3) + D('M170 160 Q184 170 198 160', 7, .3) + D('M108 210 Q118 218 128 208', 6, .26) + D('M172 208 Q182 218 192 210', 6, .26)
    + D('M150 112 Q148 140 152 160', 8, .3) + L('M112 70 Q106 150 110 240', 10, .12) + L('M186 70 Q194 150 190 240', 10, .12);
  if (t === 'cap') f = D('M70 180 Q72 120 110 100', 12, .25) + L('M120 104 Q140 96 168 100', 12, .22) + D('M80 186 Q150 176 220 186', 6, .3);
  if (t === 'beanie') f = L('M110 100 Q130 92 160 96', 12, .2) + D('M82 180 Q150 170 218 180', 8, .3);
  if (t === 'tote') f = D('M80 260 Q150 250 222 262', 10, .3) + D('M96 140 Q106 200 94 262', 8, .22) + L('M150 120 Q160 190 150 262', 14, .1);
  if (t === 'scarf') f = D('M110 72 Q150 98 192 72', 10, .4) + D('M120 120 Q122 190 118 250', 6, .2) + D('M180 120 Q178 190 182 250', 6, .2);
  return `<g filter="url(#fold)">${f}</g>`;
}
function stitches(t, k) {
  const c = shade(k.body, k.body.match(/^#[ef]/i) ? -.25 : .28);
  const S = d => `<path d="${d}" stroke="${c}" stroke-opacity=".55" stroke-width=".9" stroke-dasharray="2.2 1.6" fill="none"/>`;
  if (t === 'tee' || t === 'polo') return S('M92 262 H208') + S('M51 87 L70 125') + S('M249 87 L230 125') + S('M93 110 L101 52') + S('M207 110 L199 52');
  if (TOPS.includes(t)) return S('M90 248 H210') + S('M39 223 L66 231') + S('M261 223 L234 231') + S('M91 128 L105 56') + S('M209 128 L195 56');
  if (t === 'joggers') return S('M98 58 H202') + S('M88 246 H130') + S('M170 246 H212') + S('M150 58 V108');
  if (t === 'cap') return S('M62 186 Q150 172 246 186') + S('M150 92 V184');
  if (t === 'backpack') return S('M96 100 L92 262') + S('M204 100 L208 262');
  if (t === 'tote') return S('M80 120 H220') + S('M74 262 H226');
  return '';
}
const realism = (t, k, side) => `${folds(t, side)}<rect width="300" height="300" fill="url(#weave)" opacity=".06" style="mix-blend-mode:overlay"/>${stitches(t, k)}<rect width="300" height="300" fill="url(#vol)"/>`;

// ---------- kiyimni chizish ----------
function garment(it, k, side = 'front') {
  const t = it.type, id = 'g' + (UID++), dark = shade(k.body, -.3), seam = shade(k.body, -.42);
  const kk = { ...k, _type: t };
  const body = SHAPES[t];
  let under = '', over = '', deco = '';
  const sleeveCol = k.sleeve;
  if ((t === 'hoodie' || t === 'zip') && side === 'front') under = `<path d="M112 58 Q110 14 150 12 Q190 14 188 58 Q150 74 112 58Z" fill="${dark}"/>`;
  if (t === 'cap') under = `<path d="${side === 'front' ? 'M58 186 Q150 170 250 186 Q262 210 150 214 Q42 210 58 186Z' : 'M70 180 Q150 168 230 180 L232 186 L68 186Z'}" fill="${shade(k.trim, -.1)}"/>`;
  if (t === 'tote') under = `<path d="M108 114 Q108 36 150 36 Q192 36 192 114" fill="none" stroke="${k.trim}" stroke-width="9"/>`;
  if (t === 'beanie') under = `<circle cx="150" cy="80" r="20" fill="${k.trim}"/><circle cx="150" cy="80" r="20" fill="url(#knit)"/>`;

  if (sleeveCol) deco += `<path d="${SLEEVES}" fill="${sleeveCol}"/>`;
  if (t === 'scarf') deco += [118, 142, 214, 238].map(y => `<rect x="90" y="${y}" width="120" height="9" fill="${k.trim}"/><rect x="90" y="${y + 11}" width="120" height="3" fill="${k.acc}"/>`).join('') + `<rect x="90" y="40" width="120" height="50" fill="url(#knit)"/>`;
  if (t === 'tee' || t === 'polo') {
    deco += `<path d="M92 110 L100 50 M208 110 L200 50" stroke="${seam}" stroke-width="1.2" fill="none"/><path d="M48 82 L68 122 M252 82 L232 122" stroke="${k.trim}" stroke-width="5"/>`;
    if (side === 'front' && t === 'tee') deco += `<path d="M128 38 Q150 56 172 38 Q150 64 128 38Z" fill="${k.trim}"/>`;
    if (side === 'back' && t === 'tee') deco += `<path d="M128 38 Q150 46 172 38 Q150 52 128 38Z" fill="${k.trim}"/>`;
  }
  if (['sweat', 'hoodie', 'zip', 'bomber', 'varsity', 'longsleeve', 'cardigan', 'quarterzip', 'rugby', 'track'].includes(t)) {
    const rib = t === 'varsity' || t === 'bomber' ? k.trim : shade(k.body, -.18);
    deco += `<path d="M90 128 L104 54 M210 128 L196 54" stroke="${seam}" stroke-width="1.2" fill="none"/>`;
    deco += `<path d="M90 250 L210 250 L210 262 L90 262Z M38 226 L66 234 L64 246 L36 238Z M262 226 L234 234 L236 246 L264 238Z" fill="${rib}"/>`;
    if (t === 'varsity' || t === 'bomber') deco += `<path d="M90 254 H210 M90 258 H210" stroke="${k.acc}" stroke-width="1.2"/><path d="M37 233 L65 241 M263 233 L235 241" stroke="${k.acc}" stroke-width="1.2"/>`;
    if (side === 'front') {
      if (t === 'sweat' || t === 'longsleeve' || t === 'bomber' || t === 'varsity') deco += `<path d="M130 44 Q150 58 170 44 Q150 68 130 44Z" fill="${rib}"/>`;
      if (t === 'zip' || t === 'varsity' || t === 'bomber') deco += `<path d="M150 ${t === 'zip' ? 62 : 58} V250" stroke="${seam}" stroke-width="2.2"/><path d="M150 ${t === 'zip' ? 62 : 58} V250" stroke="#c8ccd3" stroke-width=".8" stroke-dasharray="1.5 1.5"/>`;
      if (t === 'varsity') deco += [80, 104, 128, 152, 176, 200, 224].map(y => `<circle cx="150" cy="${y}" r="2.2" fill="${k.acc}"/>`).join('');
      if (t === 'hoodie') deco += `<path d="M112 192 L188 192 L200 244 L100 244Z" fill="none" stroke="${seam}" stroke-width="1.4"/>`;
      if (t === 'zip') deco += `<path d="M112 200 L132 244 M188 200 L168 244" stroke="${seam}" stroke-width="1.4"/>`;
      if (t === 'hoodie' || t === 'zip') over = `<path d="M118 54 Q150 30 182 54 Q150 72 118 54Z" fill="${shade(k.body, -.5)}"/><path d="M142 62 L139 104 M158 62 L161 104" stroke="${k.acc}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else {
      if (t === 'hoodie' || t === 'zip') over = `<path d="M108 72 Q102 12 150 10 Q198 12 192 72 Q150 86 108 72Z" fill="${shade(k.body, -.06)}" stroke="${seam}" stroke-width="1.2"/><path d="M150 12 V80" stroke="${seam}" stroke-width="1.2"/>`;
      else if (t !== 'quarterzip' && t !== 'track') deco += `<path d="M130 44 Q150 52 170 44 Q150 58 130 44Z" fill="${rib}"/>`;
    }
  }
  if (t === 'polo') {
    if (side === 'front') deco += `<path d="M126 38 L150 72 L174 38 L186 46 L160 80 L150 70 L140 80 L114 46Z" fill="${k.trim}"/><path d="M114 46 L140 80 M186 46 L160 80" stroke="${k.acc}" stroke-width="1.6"/><rect x="145" y="70" width="10" height="38" fill="${shade(k.body, -.08)}"/><circle cx="150" cy="82" r="2" fill="${seam}"/><circle cx="150" cy="96" r="2" fill="${seam}"/>`;
    else deco += `<path d="M120 36 Q150 30 180 36 L182 48 Q150 44 118 48Z" fill="${k.trim}"/><path d="M118 47 Q150 43 182 47" stroke="${k.acc}" stroke-width="1.4" fill="none"/>`;
  }
  if (t === 'joggers') deco += `<rect x="98" y="40" width="104" height="16" fill="${shade(k.body, -.15)}"/><path d="M86 250 H130 M170 250 H214" stroke="${shade(k.body, -.2)}" stroke-width="12"/><path d="M150 56 V110" stroke="${seam}" stroke-width="1.2"/>` + (side === 'front' ? `<path d="M144 56 L140 86 M156 56 L160 86" stroke="${k.acc}" stroke-width="2" stroke-linecap="round"/><path d="M102 60 Q114 80 108 96 M198 60 Q186 80 192 96" stroke="${seam}" stroke-width="1.2" fill="none"/>` : '');
  if (t === 'cap') deco += `<path d="M150 90 L150 186 M106 100 Q98 140 102 186 M194 100 Q202 140 198 186" stroke="${seam}" stroke-width="1.2" fill="none"/><circle cx="150" cy="91" r="5" fill="${k.trim}"/>` + (side === 'back' ? `<path d="M126 186 Q150 158 174 186Z" fill="${shade(k.body, -.55)}"/><rect x="124" y="178" width="52" height="7" rx="2" fill="${k.trim}"/>` : '');
  if (t === 'beanie') deco += `<rect x="72" y="182" width="156" height="56" rx="6" fill="${shade(k.body, -.12)}"/><rect x="72" y="182" width="156" height="56" rx="6" fill="url(#knit)"/>` + Array.from({ length: 25 }, (_, i) => `<path d="M${78 + i * 6} 186 V234" stroke="${seam}" stroke-width=".8"/>`).join('') + `<rect x="80" y="88" width="140" height="94" fill="url(#knit)"/>`;
  if (t === 'scarf') deco += Array.from({ length: 10 }, (_, i) => `<path d="M${109 + i * 2.6} 262 v10 M${169 + i * 2.6} 262 v10" stroke="${k.trim}" stroke-width="1.4"/>`).join('');
  if (t === 'tote') deco += `<path d="M78 128 H222" stroke="${seam}" stroke-width="1" stroke-dasharray="2 2"/>`;

  if (t === 'rugby') deco = [70, 118, 166, 214].map(y => `<rect x="0" y="${y}" width="300" height="24" fill="${k.acc}" opacity=".95"/>`).join('') + deco
    + (side === 'front' ? `<path d="M126 42 L150 70 L174 42 L188 50 L160 78 L150 70 L140 78 L112 50Z" fill="#f1f3f7"/><rect x="145" y="64" width="10" height="40" fill="#f1f3f7"/><circle cx="150" cy="78" r="2" fill="#9aa0a8"/><circle cx="150" cy="94" r="2" fill="#9aa0a8"/>`
      : `<path d="M122 42 Q150 36 178 42 L180 54 Q150 50 120 54Z" fill="#f1f3f7"/>`);
  if (t === 'cardigan') {
    deco += `<rect x="0" y="0" width="300" height="300" fill="url(#knit)"/><path d="M100 196 h34 v34 h-34z M166 196 h34 v34 h-34z" fill="none" stroke="${seam}" stroke-width="1.4"/>`;
    if (side === 'front') deco += `<path d="M130 44 L150 150 L170 44 Q150 56 130 44Z" fill="#e9ecf1"/><path d="M130 44 L148 150 L148 262 M170 44 L152 150 L152 262" stroke="${shade(k.body, -.2)}" stroke-width="7" fill="none"/>` + [168, 192, 216, 240].map(y => `<circle cx="150" cy="${y}" r="3" fill="${k.acc}" stroke="${seam}" stroke-width=".8"/>`).join('');
  }
  if (t === 'quarterzip' || t === 'track') {
    if (side === 'front') deco += `<path d="M128 38 L172 38 L174 56 Q150 62 126 56Z" fill="${shade(k.body, -.12)}"/><path d="M150 40 V${t === 'track' ? 250 : 112}" stroke="${seam}" stroke-width="2.4"/><path d="M150 40 V${t === 'track' ? 250 : 112}" stroke="#c8ccd3" stroke-width=".8" stroke-dasharray="1.5 1.5"/><rect x="147" y="${t === 'track' ? 70 : 104}" width="6" height="12" rx="2" fill="#c8ccd3"/>`;
    else deco += `<path d="M128 38 L172 38 L174 56 Q150 52 126 56Z" fill="${shade(k.body, -.12)}"/>`;
  }
  if (t === 'track') deco += `<path d="M98 58 L72 230 M106 60 L80 232 M202 58 L228 230 M194 60 L220 232" stroke="${k.acc}" stroke-width="4"/>`;
  if (t === 'blazer') {
    deco += `<path d="M88 130 L104 54 M212 130 L196 54" stroke="${seam}" stroke-width="1.2" fill="none"/>`;
    if (side === 'front') {
      deco += `<path d="M132 44 L150 62 L168 44 L156 150 L150 154 L144 150 Z" fill="#f4f5f7"/>`
        + `<path d="M146 60 L154 60 L156 70 L153 140 L150 146 L147 140 L144 70Z" fill="${k.trim}"/><path d="M145 80 L155 74 M145 96 L155 90 M145 112 L155 106 M146 128 L154 122" stroke="${k.acc}" stroke-width="2.4"/><path d="M146 60 L154 60 L155 68 L145 68Z" fill="${shade(k.trim, -.2)}"/>`
        + `<path d="M130 42 L110 66 L124 80 L114 92 L148 158 L144 64 Z" fill="${shade(k.body, -.28)}" stroke="${shade(k.body, .25)}" stroke-width="1.2"/><path d="M170 42 L190 66 L176 80 L186 92 L152 158 L156 64 Z" fill="${shade(k.body, -.28)}" stroke="${shade(k.body, .25)}" stroke-width="1.2"/>`
        + `<path d="M150 158 L150 268" stroke="${seam}" stroke-width="1.2"/>` + [182, 214].map(y => `<circle cx="158" cy="${y}" r="3.6" fill="${k.acc}" stroke="${shade(k.acc, -.4)}" stroke-width="1"/>`).join('')
        + `<path d="M98 206 h40 l-1 7 h-38z M162 206 h40 l-1 7 h-38z" fill="${shade(k.body, -.12)}" stroke="${seam}" stroke-width="1"/><path d="M166 124 h30 v3 h-30z" fill="${seam}"/>`
        + `<path d="M38 226 L66 234 M262 226 L234 234" stroke="${seam}" stroke-width="1.2"/>` + [40, 46, 52].map(x => `<circle cx="${x + 10}" cy="${222 + (x - 40) / 3}" r="1.6" fill="${k.acc}"/>`).join('');
    } else deco += `<path d="M150 46 V268 M150 200 L150 268" stroke="${seam}" stroke-width="1.2"/><path d="M128 44 Q150 50 172 44 L172 52 Q150 58 128 52Z" fill="${shade(k.body, -.12)}"/>`;
  }
  if (t === 'vest') {
    deco += `<rect x="0" y="0" width="300" height="300" fill="url(#knit)"/>`
      + [100, 130, 160, 190, 220].map(x => `<path d="M${x} 130 q6 10 0 20 q-6 10 0 20 q6 10 0 20 q-6 10 0 20 q6 10 0 20 q-6 10 0 20" stroke="${shade(k.body, -.22)}" stroke-width="3" fill="none"/>`).join('')
      + `<path d="M90 250 H210 V262 H90Z" fill="${shade(k.body, -.15)}"/><path d="M108 54 Q114 104 90 130 M192 54 Q186 104 210 130" stroke="${shade(k.body, -.15)}" stroke-width="8" fill="none"/>`
      + (side === 'front' ? `<path d="M130 44 L150 120 L170 44 Q150 50 130 44Z" fill="#f1f3f7"/><path d="M130 44 L150 120 L170 44" stroke="${k.trim}" stroke-width="7" fill="none"/><path d="M130 44 L150 120 L170 44" stroke="${k.acc}" stroke-width="1.4" fill="none"/>`
        : `<path d="M130 44 Q150 52 170 44" stroke="${shade(k.body, -.15)}" stroke-width="7" fill="none"/>`);
  }
  if (t === 'tie') deco += Array.from({ length: 14 }, (_, i) => `<path d="M100 ${20 + i * 20} L210 ${80 + i * 20}" stroke="${k.acc}" stroke-width="5"/><path d="M100 ${28 + i * 20} L210 ${88 + i * 20}" stroke="${k.ink}" stroke-width="1.4" opacity=".7"/>`).join('')
    + `<path d="M141 30 L159 30 L161 50 L139 50Z" fill="${shade(k.body, -.25)}"/>`;
  if (t === 'backpack') {
    under = `<path d="M126 60 Q126 36 150 36 Q174 36 174 60" fill="none" stroke="${k.trim}" stroke-width="7"/>` + (side === 'back' ? '' : `<path d="M100 70 Q86 150 98 270 M200 70 Q214 150 202 270" stroke="${shade(k.trim, -.2)}" stroke-width="12" fill="none"/>`);
    if (side === 'front') deco += `<path d="M104 150 Q104 138 116 138 L184 138 Q196 138 196 150 L198 252 Q198 262 188 262 L112 262 Q102 262 102 252 Z" fill="${shade(k.body, -.08)}" stroke="${seam}" stroke-width="1.4"/><path d="M106 150 Q150 142 194 150" stroke="${k.acc}" stroke-width="2"/><path d="M96 92 Q150 80 204 92" stroke="${seam}" stroke-width="2.4" fill="none"/><path d="M96 92 Q150 80 204 92" stroke="#c8ccd3" stroke-width=".8" stroke-dasharray="1.5 1.5" fill="none"/>`;
    else deco += `<path d="M110 70 Q104 160 112 262 M190 70 Q196 160 188 262" stroke="${shade(k.trim, -.1)}" stroke-width="16" fill="none"/><rect x="112" y="96" width="76" height="120" rx="10" fill="${shade(k.body, -.15)}" stroke="${seam}"/>`;
  }

  // shapka qaytarmasi tanadan tashqariga chiqadi, shuning uchun uni kesmasdan chizamiz
  let outside = '';
  if (t === 'beanie') { outside = deco + (side === 'front' ? it.front : it.back).map(p => PRINTS[p](kk)).join(''); deco = ''; }
  const prints = t === 'beanie' ? '' : `<g filter="url(#ink)">${(side === 'front' ? it.front : it.back).map(p => PRINTS[p](kk)).join('')}</g>`;
  const sh = t === 'cap' || t === 'beanie' ? '' : `<rect x="0" y="0" width="300" height="300" fill="url(#shadeY)"/>`;
  return `<svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><clipPath id="${id}"><path d="${body}"/>${sleeveCol ? `<path d="${SLEEVES}"/>` : ''}</clipPath></defs>
    ${under}
    <path d="${body}" fill="${k.body}"/>
    <g clip-path="url(#${id})">${deco}${prints}${realism(t, k, side)}<rect x="0" y="0" width="300" height="300" fill="url(#shadeX)"/>${sh}</g>
    ${outside}${over}
    <path d="${body}" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="1.2" stroke-linejoin="round"/><path d="${body}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="4" stroke-linejoin="round" filter="url(#foldS)"/>
  </svg>`;
}
function silhouette(it, k, z) {
  return `<div style="transform:translateZ(${z}px)"><svg viewBox="0 0 300 300" aria-hidden="true"><path d="${SHAPES[it.type]}" fill="${shade(k.body, -.45)}"/></svg></div>`;
}
const img = (src, alt = '') => `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" draggable="false">`;
function turntable(it, k, { dur = 9, delay = 0, depth = 5 } = {}) {
  const ph = it.photos || {};
  if (ph.front) return `<div class="spin" style="--d:${dur}s;--delay:${delay}s;--t:2px">
    <div class="face front">${img(ph.front, it.name)}</div><div class="face back">${img(ph.back || ph.front, it.name)}</div></div><div class="floor" style="--d:${dur}s;--delay:${delay}s"></div>`;
  const layers = [-depth * .6, 0, depth * .6].map(z => silhouette(it, k, z)).join('');
  return `<div class="spin" style="--d:${dur}s;--delay:${delay}s;--t:${depth}px">
    <div class="face front">${garment(it, k, 'front')}</div>${layers}
    <div class="face back">${garment(it, k, 'back')}</div></div><div class="floor" style="--d:${dur}s;--delay:${delay}s"></div>`;
}

// ================== MA'LUMOTLAR QATLAMI ==================
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
(() => { const q = new URLSearchParams(location.search).get('api'); if (q !== null) { store.set('pa_api', q.replace(/\/+$/, '')); history.replaceState(null, '', location.pathname + location.hash); } })();
const API = store.get('pa_api', DEFAULT_API) || '';
const REMOTE = !!API;
let session = store.get('pa_session', null); // { token, user }

class ApiError extends Error {}
async function req(path, opts = {}) {
  const r = await fetch(API + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', ...(session?.token ? { Authorization: 'Bearer ' + session.token } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && session) { logout(true); }
  if (!r.ok) throw new ApiError(j.error || 'Server bilan bog\'lanib bo\'lmadi');
  return j;
}
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }

// Namuna rejimi: shu brauzerdagi "server"
const local = {
  products: () => store.get('pa_db_products', null) || defaultProducts(),
  users: () => store.get('pa_db_users', {}),
  orders: () => store.get('pa_db_orders', []),
};
const DELIV = { pickup: ['Akademiyadan olib ketish', 0], courier: ["Toshkent bo'ylab kuryer", 25000], region: ['Viloyatlarga pochta', 35000] };
const PAY = { cash: 'Naqd (olishda)', click: 'Click', payme: 'Payme', card: 'Uzcard / Humo karta' };

const api = {
  async products() {
    if (!REMOTE) return local.products();
    const j = await req('/api/products');
    return j.products || defaultProducts();
  },
  async saveProducts(list) {
    if (!REMOTE) {
      try { localStorage.setItem('pa_db_products', JSON.stringify(list)); } catch { throw new ApiError("Brauzer xotirasi to'ldi: namuna rejimida ko'p rasm sig'maydi. Serverni ulang yoki rasmlar sonini kamaytiring"); }
      return list;
    }
    return (await req('/api/products', { method: 'PUT', body: { products: list } })).products;
  },
  async uploadPhoto(data) {
    if (!REMOTE) return data;
    return (await req('/api/photos', { method: 'POST', body: { data } })).url;
  },
  async register(b) {
    if (REMOTE) return req('/api/register', { method: 'POST', body: b });
    const phone = normPhone(b.phone), us = local.users();
    if (!phone) throw new ApiError("Telefon raqamini +998 XX XXX XX XX ko'rinishida kiriting");
    if ((b.name || '').trim().length < 3) throw new ApiError('Ism va familiyani kiriting');
    if ((b.password || '').length < 6) throw new ApiError("Parol kamida 6 belgidan iborat bo'lsin");
    if (us[phone]) throw new ApiError("Bu raqam bilan akkaunt bor. Kirish bo'limidan foydalaning");
    us[phone] = { phone, name: b.name.trim(), group: (b.group || '').trim(), hash: await sha(phone + b.password) };
    store.set('pa_db_users', us);
    return { token: 'local', user: { phone, name: us[phone].name, group: us[phone].group } };
  },
  async login(b) {
    if (REMOTE) return req('/api/login', { method: 'POST', body: b });
    const phone = normPhone(b.phone), u = phone && local.users()[phone];
    if (!u || u.hash !== await sha(phone + b.password)) throw new ApiError("Telefon yoki parol noto'g'ri");
    return { token: 'local', user: { phone, name: u.name, group: u.group } };
  },
  async adminLogin(b) {
    if (REMOTE) return req('/api/admin/login', { method: 'POST', body: b });
    if (b.password !== DEMO_ADMIN_PASSWORD) throw new ApiError("Admin paroli noto'g'ri");
    return { token: 'local', user: { name: 'Admin', admin: true } };
  },
  async createOrder(b) {
    if (REMOTE) return req('/api/orders', { method: 'POST', body: b });
    const products = local.products(), d = DELIV[b.deliv] || DELIV.pickup;
    const lines = [];
    for (const l of b.lines) {
      const pr = products.find(x => x.id === l.id && x.active !== false);
      if (!pr) throw new ApiError('Tovar topilmadi yoki sotuvda emas');
      if ((pr.stock[l.size] ?? 0) < l.qty) throw new ApiError(`${pr.name} (${l.size}) omborda yetarli emas: ${pr.stock[l.size] ?? 0} ta qoldi`);
      pr.stock[l.size] -= l.qty;
      lines.push({ id: pr.id, name: pr.name, vk: l.vk, color: l.color, size: l.size, qty: l.qty, price: pr.price });
    }
    const sub = lines.reduce((s, l) => s + l.price * l.qty, 0), now = new Date(), u = session.user;
    const order = { no: 'PA-' + now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000), at: now.toISOString(), status: 'yangi',
      phone: u.phone, name: u.name, group: u.group, deliv: d[0], ship: d[1], addr: b.addr, pay: PAY[b.pay] || PAY.cash, note: b.note, lines, total: sub + d[1] };
    store.set('pa_db_products', products);
    store.set('pa_db_orders', [order, ...local.orders()]);
    return { order, products };
  },
  async myOrders() {
    if (REMOTE) return (await req('/api/orders/mine')).orders;
    return local.orders().filter(o => o.phone === session?.user?.phone);
  },
  async allOrders() {
    if (REMOTE) return (await req('/api/orders')).orders;
    return local.orders();
  },
  async setStatus(no, status) {
    if (REMOTE) return (await req('/api/orders/' + no, { method: 'PATCH', body: { status } })).order;
    const os = local.orders(), o = os.find(x => x.no === no), products = local.products();
    if (o.status !== status && (o.status === 'bekor' || status === 'bekor')) {
      const sg = status === 'bekor' ? 1 : -1;
      for (const l of o.lines) { const pr = products.find(x => x.id === l.id); if (pr && l.size in pr.stock) pr.stock[l.size] = Math.max(0, pr.stock[l.size] + sg * l.qty); }
      store.set('pa_db_products', products);
    }
    o.status = status; store.set('pa_db_orders', os); return o;
  },
};

// ================== HOLAT ==================
let PRODUCTS = [];   // admin boshqaradigan xom ro'yxat
let CATALOG = [];    // ko'rsatish uchun (dizayn bilan birlashtirilgan)
let cart = store.get('pa_cart', []);
let filt = { cat: 'all', rars: new Set(Object.keys(RAR)), sort: 'rar' };
let afterLogin = null;
const byId = id => CATALOG.find(i => i.id === id);
const isAdmin = () => !!session?.user?.admin;
const stockTotal = p => Object.values(p.stock || {}).reduce((a, b) => a + b, 0);
function setProducts(list) {
  PRODUCTS = list;
  CATALOG = list.map(hydrate);
  cart = cart.filter(l => { const p = byId(l.id); return p && p.active !== false; });
  store.set('pa_cart', cart);
}

// ---------- katalog ----------
function renderFilters() {
  const vis = CATALOG.filter(i => i.active !== false);
  $('#cats').innerHTML = Object.entries(CATS).map(([k, n]) => {
    const c = k === 'all' ? vis.length : vis.filter(i => i.cat === k).length;
    return `<button aria-pressed="${filt.cat === k}" data-cat="${k}">${n} <small>${c}</small></button>`;
  }).join('');
  $('#rars').innerHTML = Object.entries(RAR).map(([k, r]) => `<label><input type="checkbox" data-rar="${k}" ${filt.rars.has(k) ? 'checked' : ''}><i style="background:${r.c}"></i>${r.n}</label>`).join('');
}
function renderGrid() {
  let list = CATALOG.filter(i => i.active !== false && (filt.cat === 'all' || i.cat === filt.cat) && filt.rars.has(i.rar));
  const s = filt.sort;
  list.sort((a, b) => s === 'pa' ? a.price - b.price : s === 'pd' ? b.price - a.price : s === 'nm' ? a.name.localeCompare(b.name) : (RAR[b.rar]?.o || 0) - (RAR[a.rar]?.o || 0) || a.price - b.price);
  $('#gridTitle').textContent = filt.cat === 'all' ? 'Barcha kiyimlar' : CATS[filt.cat];
  $('#gridCount').textContent = list.length + ' ta';
  $('#grid').innerHTML = list.map((it, i) => {
    const r = RAR[it.rar] || RAR.oddiy, k = it.vars[0], out = stockTotal(it) === 0;
    return `<button class="card" style="--rc:${r.c}" data-id="${it.id}" aria-label="${esc(it.name)}, ${r.n}, ${fmt(it.price)}">
      <div class="top"><span>${(CATS[it.cat] || '').split(' ')[0]}</span><span class="price">${fmt(it.price)}</span></div>
      ${out ? '<span class="ribbon out">TUGAGAN</span>' : it.limited ? '<span class="ribbon">CHEKLANGAN</span>' : ''}
      ${it.photos?.model ? `<div class="photo">${img(it.photos.model, it.name)}</div>` : `<div class="stage">${turntable(it, k, { dur: 10, delay: -(i * 1.7) % 10 })}</div>`}
      <div class="dots">${it.vars.map(x => `<i style="background:${x.body}"></i>`).join('')}</div>
      <div class="info"><div class="name">${esc(it.name)}</div><div class="sub">${r.n}</div></div>
      <div class="strip"></div></button>`;
  }).join('') || '<p class="empty">Bu filtr bo\'yicha kiyim topilmadi.</p>';
}
function renderHero() {
  const it = CATALOG.find(i => i.active !== false && i.limited) || CATALOG.find(i => i.active !== false);
  if (!it) return;
  $('#heroStage').innerHTML = turntable(it, it.vars[0], { dur: 12, depth: 8 });
  $('#heroBtn').dataset.id = it.id;
}

// ---------- ko'rib chiqish ----------
let cur = null;
function openInspect(id) {
  const it = byId(id); if (!it) return;
  const sizes = Object.keys(it.stock);
  const first = sizes.find(s => s === 'M' && it.stock[s] > 0) || sizes.find(s => it.stock[s] > 0) || sizes[0];
  cur = { it, vi: 0, size: first, qty: 1 };
  const r = RAR[it.rar] || RAR.oddiy;
  $('#iRar').textContent = r.n; $('#iRar').style.background = r.c;
  $('#iName').textContent = it.name;
  $('#iColl').textContent = 'Akademiya kolleksiyasi · 2027';
  $('#iDesc').textContent = it.desc;
  $('#iPrice').textContent = fmt(it.price);
  $('#iAdd').style.background = r.c; $('#iAdd').style.color = r.o >= 5 || r.o === 1 ? '#0b0f17' : '#fff';
  $('#iSizes').innerHTML = sizes.map(s => `<button aria-pressed="${s === cur.size}" data-size="${s}" ${it.stock[s] > 0 ? '' : 'disabled'} title="${it.stock[s]} ta qoldi">${s}</button>`).join('')
    + `<div class="stockinfo" id="iStock" style="grid-column:1/-1"></div>`;
  $('#qVal').textContent = 1;
  drawInspect(); updStock();
  $('#overlay').classList.add('open'); document.body.style.overflow = 'hidden';
  $('#iClose').focus();
}
function updStock() {
  const n = cur.it.stock[cur.size] ?? 0;
  $('#iStock').innerHTML = n > 0 ? `Omborda: <b>${n} ta</b>` : '<b style="color:var(--r-akademik)">Tugagan</b>';
  cur.qty = Math.min(cur.qty, Math.max(1, n)); $('#qVal').textContent = cur.qty;
  $('#iAdd').disabled = $('#iBuy').disabled = n <= 0;
}
function drawInspect() {
  const { it, vi } = cur, k = it.vars[vi], r = RAR[it.rar] || RAR.oddiy;
  $('#iStage').innerHTML = turntable(it, k, { dur: 12, depth: 8 });
  $('#iModel').innerHTML = it.photos?.model ? `<div class="modelshot">${img(it.photos.model, it.name + ' modelda')}</div>` : '';
  $('#iSpec').innerHTML = [['Rang', k.n], ['Logo joyi', it.logo], ['Mato', it.mat], ['Turkum', CATS[it.cat]]].map(([a, b]) => `<div><span>${a}</span><span>${esc(b)}</span></div>`).join('');
  $('#iSkins').innerHTML = it.vars.map((x, i) => `<button class="skin" style="--rc:${r.c}" aria-pressed="${i === vi}" data-vi="${i}">${garment(it, x, 'front')}<span>${x.n}</span></button>`).join('');
}
function closeInspect() { $('#overlay').classList.remove('open'); document.body.style.overflow = ''; }

function enableDrag(stage) {
  let sx = 0, a0 = 0, ang = 0, spin = null, dur = 12;
  stage.addEventListener('pointerdown', e => {
    spin = stage.querySelector('.spin'); if (!spin) return;
    const m = new DOMMatrix(getComputedStyle(spin).transform);
    a0 = Math.atan2(-m.m13, m.m11) * 180 / Math.PI; ang = a0; sx = e.clientX;
    dur = parseFloat(spin.style.getPropertyValue('--d')) || 12;
    stage.classList.add('drag'); spin.style.animation = 'none'; spin.style.transform = `rotateY(${a0}deg)`;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!stage.classList.contains('drag') || !spin) return;
    ang = a0 + (e.clientX - sx) * .6; spin.style.transform = `rotateY(${ang}deg)`;
  });
  const end = () => {
    if (!stage.classList.contains('drag') || !spin) return;
    stage.classList.remove('drag');
    const n = ((ang % 360) + 360) % 360, delay = -(n / 360) * dur + 's';
    spin.style.transform = ''; spin.style.animation = '';
    stage.querySelectorAll('.spin, .face svg, .floor').forEach(el => el.style.setProperty('--delay', delay));
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
}

// ---------- savat ----------
function saveCart() { store.set('pa_cart', cart); renderCart(); }
function addToCart(goCheckout) {
  const { it, vi, size, qty } = cur, key = `${it.id}|${it.vars[vi].key}|${size}`;
  const ex = cart.find(l => l.key === key), max = it.stock[size] ?? 0;
  if (ex) ex.qty = Math.min(max, 20, ex.qty + qty); else cart.push({ key, id: it.id, vk: it.vars[vi].key, size, qty: Math.min(qty, max) });
  saveCart(); closeInspect();
  toast(`${it.name} (${it.vars[vi].n}, ${size}) savatga qo'shildi`, (RAR[it.rar] || RAR.oddiy).c);
  if (goCheckout) openCheckout();
}
const lineItem = l => { const it = byId(l.id); return { it, k: it.vars.find(x => x.key === l.vk) || it.vars[0] }; };
const cartTotal = () => cart.reduce((s, l) => s + (byId(l.id)?.price || 0) * l.qty, 0);
function renderCart() {
  const n = cart.reduce((s, l) => s + l.qty, 0);
  $('#cartN').textContent = n; $('#cartSum').textContent = fmt(cartTotal()); $('#dTotal').textContent = fmt(cartTotal());
  $('#checkout').disabled = !cart.length;
  $('#checkout').textContent = session && !isAdmin() ? 'Buyurtma berish' : 'Kirish va buyurtma berish';
  $('#dBody').innerHTML = cart.length ? cart.map((l, i) => {
    const { it, k } = lineItem(l);
    return `<div class="line"><div class="thumb" style="--rc:${(RAR[it.rar] || RAR.oddiy).c}">${garment(it, k, 'front')}</div>
      <div><b>${esc(it.name)}</b><small>${k.n} · ${l.size} · omborda ${it.stock[l.size] ?? 0}</small>
        <div class="qty" style="margin-top:6px"><button data-dq="${i}" data-d="-1" aria-label="Kamaytirish">−</button><output>${l.qty}</output><button data-dq="${i}" data-d="1" aria-label="Ko'paytirish">+</button></div></div>
      <div class="lp">${fmt(it.price * l.qty)}<br><button class="rm" data-rm="${i}">O'chirish</button></div></div>`;
  }).join('') : '<p class="empty">Savat bo\'sh. Do\'kondan kiyim tanlang.</p>';
}
function openDrawer() { $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); }

// ---------- buyurtma ----------
function openCheckout() {
  if (!cart.length) return;
  closeDrawer();
  if (!session || isAdmin()) { afterLogin = openCheckout; showView('auth'); setAuthMode('login'); toast('Buyurtma berish uchun akkauntingizga kiring'); return; }
  const sub = cartTotal(), u = session.user;
  $('#mBox').innerHTML = `<button class="xbtn" data-close aria-label="Yopish">×</button><h3 id="mTitle">Buyurtma berish</h3>
  <p class="note" style="margin:6px 0 0">Buyurtmachi: <b style="color:var(--ink)">${esc(u.name)}</b>, ${prettyPhone(u.phone)}${u.group ? ' · ' + esc(u.group) : ''}</p>
  <form class="order" id="orderForm" novalidate>
    <fieldset class="full"><legend>Yetkazish</legend>${Object.entries(DELIV).map(([k, [n, p]], i) => `<label><input type="radio" name="deliv" value="${k}" ${i ? '' : 'checked'}> ${n} — ${p ? fmt(p) : 'bepul'}</label>`).join('')}</fieldset>
    <label class="full" id="addrWrap" hidden>Manzil<input name="addr" placeholder="Shahar, ko'cha, uy"></label>
    <fieldset class="full"><legend>To'lov usuli</legend>${Object.entries(PAY).map(([k, n], i) => `<label><input type="radio" name="pay" value="${k}" ${i ? '' : 'checked'}> ${n}</label>`).join('')}</fieldset>
    <label class="full">Izoh<textarea name="note" rows="2" placeholder="Qo'shimcha istaklar"></textarea></label>
    <div class="summary full" id="sumBox"></div>
    <p class="err full" id="formErr" role="alert"></p>
    <button class="btn full" type="submit">Buyurtmani tasdiqlash</button>
  </form>`;
  const f = $('#orderForm');
  const upd = () => {
    const d = DELIV[f.deliv.value];
    $('#addrWrap').hidden = f.deliv.value === 'pickup';
    $('#sumBox').innerHTML = `<div><span>Kiyimlar (${cart.reduce((s, l) => s + l.qty, 0)} dona)</span><span>${fmt(sub)}</span></div><div><span>${d[0]}</span><span>${d[1] ? fmt(d[1]) : 'bepul'}</span></div><div class="t"><span>Jami</span><span>${fmt(sub + d[1])}</span></div>`;
  };
  f.addEventListener('change', upd); upd();
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (f.deliv.value !== 'pickup' && f.addr.value.trim().length < 5) { $('#formErr').textContent = 'Yetkazish manzilini kiriting.'; f.addr.focus(); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const { order, products } = await api.createOrder({
        deliv: f.deliv.value, pay: f.pay.value, addr: f.addr.value.trim(), note: f.note.value.trim(),
        lines: cart.map(l => { const { it, k } = lineItem(l); return { id: it.id, vk: k.key, color: k.n, size: l.size, qty: l.qty }; }),
      });
      cart = []; setProducts(products); saveCart(); renderAll(); showDone(order);
    } catch (x) { $('#formErr').textContent = x.message; btn.disabled = false; }
  });
  $('#modal').classList.add('open');
}
function orderText(o) {
  return `Proacademy Merch buyurtmasi ${o.no}\n` + o.lines.map(l => `• ${l.name} — ${l.color}, ${l.size} × ${l.qty} = ${fmt(l.price * l.qty)}`).join('\n')
    + `\nYetkazish: ${o.deliv}${o.ship ? ' (' + fmt(o.ship) + ')' : ''}${o.addr ? '\nManzil: ' + o.addr : ''}\nTo'lov: ${o.pay}\nJami: ${fmt(o.total)}\n\nMijoz: ${o.name}, ${prettyPhone(o.phone)}${o.group ? '\nGuruh: ' + o.group : ''}${o.note ? '\nIzoh: ' + o.note : ''}`;
}
function tgLink(o) {
  const t = encodeURIComponent(orderText(o));
  return SHOP_TELEGRAM ? `https://t.me/${SHOP_TELEGRAM}?text=${t}` : `https://t.me/share/url?url=${encodeURIComponent(location.href.split('#')[0])}&text=${t}`;
}
function showDone(o) {
  $('#mBox').innerHTML = `<button class="xbtn" data-close aria-label="Yopish">×</button><div class="done">
    <svg class="seal" viewBox="0 0 400 480"><use href="#paLogo" width="400" height="480"/></svg>
    <h3 id="mTitle">Buyurtma <span>${o.no}</span> qabul qilindi</h3>
    <p class="note">${REMOTE ? "Buyurtma adminga yetib bordi. Holatini \"Buyurtmalarim\" bo'limida kuzatib boring." : 'Namuna rejimi: buyurtma shu brauzerda saqlandi.'}</p>
    <pre>${esc(orderText(o))}</pre>
    <div class="row"><button class="btn" data-close data-go="orders">Buyurtmalarim</button><a class="btn ghost" href="${tgLink(o)}" target="_blank" rel="noopener">Telegramda ulashish</a></div></div>`;
}
function closeModal() { $('#modal').classList.remove('open'); }
const stBadge = s => `<span class="status st-${s}">${STATUS[s] || s}</span>`;
async function renderOrders() {
  const box = $('#ordersList');
  if (!session || isAdmin()) { $('#ordersSub').textContent = ''; box.innerHTML = `<p class="empty">Buyurtmalaringizni ko'rish uchun <button class="btn ghost" data-go="auth" style="min-height:38px">akkauntga kiring</button></p>`; return; }
  $('#ordersSub').textContent = session.user.name + ' · ' + prettyPhone(session.user.phone);
  box.innerHTML = '<p class="empty">Yuklanmoqda…</p>';
  try {
    const os = await api.myOrders();
    box.innerHTML = os.length ? os.map(o => `<div class="o"><header><span>${o.no}</span>${stBadge(o.status || 'yangi')}<small>${new Date(o.at).toLocaleString('uz-UZ')}</small><b>${fmt(o.total)}</b></header>
      <ul>${o.lines.map(l => `<li>${esc(l.name)} — ${esc(l.color)}, ${esc(l.size)} × ${l.qty}</li>`).join('')}</ul>
      <div class="note">${esc(o.deliv)} · ${esc(o.pay)}${o.addr ? ' · ' + esc(o.addr) : ''}</div></div>`).join('')
      : '<p class="empty">Hali buyurtma yo\'q.</p>';
  } catch (x) { box.innerHTML = `<p class="empty">${esc(x.message)}</p>`; }
}

// ================== KIRISH / RO'YXATDAN O'TISH ==================
let authMode = 'login';
function setAuthMode(m) {
  authMode = m;
  document.querySelectorAll('[data-auth]').forEach(b => b.setAttribute('aria-selected', b.dataset.auth === m));
  const f = $('#authForm');
  const phone = `<label class="fld">Telefon raqam<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67"></label>`;
  if (m === 'login') f.innerHTML = phone + `<label class="fld">Parol<input name="password" type="password" required autocomplete="current-password"></label>
    <p class="err" id="authErr" role="alert"></p><button class="btn" type="submit">Kirish</button><p class="hint">Akkauntingiz yo'qmi? <a href="#" data-authlink="register" style="color:var(--gold)">Ro'yxatdan o'ting</a></p>`;
  else if (m === 'register') f.innerHTML = `<label class="fld">Ism va familiya<input name="name" required autocomplete="name" placeholder="Masalan, Aziz Karimov"></label>` + phone
    + `<label class="fld">Fakultet / guruh (ixtiyoriy)<input name="group" placeholder="Masalan, 2-kurs, 204-guruh"></label>
    <label class="fld">Parol (kamida 6 belgi)<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
    <label class="fld">Parolni takrorlang<input name="password2" type="password" required autocomplete="new-password"></label>
    <p class="err" id="authErr" role="alert"></p><button class="btn" type="submit">Akkaunt ochish</button>`;
  else f.innerHTML = `<label class="fld">Admin paroli<input name="password" type="password" required autocomplete="current-password"></label>
    <p class="err" id="authErr" role="alert"></p><button class="btn gold" type="submit">Admin sifatida kirish</button>
    ${REMOTE ? '' : `<p class="hint">Namuna rejimida admin paroli: <b>${DEMO_ADMIN_PASSWORD}</b>. Serverga ulanganda parol Worker sozlamasidan olinadi.</p>`}`;
}
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]'), errEl = $('#authErr');
  const val = n => f[n]?.value?.trim() ?? '';
  errEl.textContent = '';
  if (authMode !== 'admin' && !normPhone(val('phone'))) { errEl.textContent = "Telefon raqamini +998 XX XXX XX XX ko'rinishida kiriting"; f.phone.focus(); return; }
  if (authMode === 'register' && f.password.value !== f.password2.value) { errEl.textContent = 'Parollar bir xil emas'; f.password2.focus(); return; }
  btn.disabled = true;
  try {
    const r = authMode === 'login' ? await api.login({ phone: val('phone'), password: f.password.value })
      : authMode === 'register' ? await api.register({ name: val('name'), phone: val('phone'), group: val('group'), password: f.password.value })
      : await api.adminLogin({ password: f.password.value });
    session = r; store.set('pa_session', session);
    renderUser(); renderCart();
    toast(r.user.admin ? 'Admin panelga xush kelibsiz' : `Xush kelibsiz, ${r.user.name}!`);
    if (r.user.admin) showView('admin');
    else if (afterLogin) { const fn = afterLogin; afterLogin = null; showView('shop'); fn(); }
    else showView('shop');
  } catch (x) { errEl.textContent = x.message; }
  btn.disabled = false;
});
function logout(silent) {
  session = null; store.del('pa_session'); renderUser(); renderCart();
  if (!silent) toast('Tizimdan chiqdingiz');
  if (!$('#view-admin').hidden || !$('#view-orders').hidden) showView('shop');
}
function renderUser() {
  const b = $('#userBtn');
  if (!session) b.innerHTML = `<span class="av">→</span><span class="nm">Kirish</span>`;
  else b.innerHTML = `<span class="av" style="${isAdmin() ? 'background:var(--gold);color:#1a1205' : ''}">${esc(session.user.name[0] || '?')}</span><span class="nm">${esc(session.user.name.split(' ')[0])} · Chiqish</span>`;
  b.setAttribute('aria-label', session ? 'Tizimdan chiqish' : 'Kirish');
  $('#adminTab').hidden = !isAdmin();
}

// ================== ADMIN PANEL ==================
let atab = 'orders', aOrders = [], aFilter = { q: '', st: 'all' }, draft = null;
async function renderAdmin() {
  document.querySelectorAll('[data-atab]').forEach(b => b.setAttribute('aria-selected', b.dataset.atab === atab));
  if (!isAdmin()) { $('#adminBody').innerHTML = '<p class="empty">Faqat admin uchun.</p>'; return; }
  if (atab === 'orders') {
    $('#adminBody').innerHTML = '<p class="empty">Yuklanmoqda…</p>';
    try { aOrders = await api.allOrders(); } catch (x) { $('#adminBody').innerHTML = `<p class="empty">${esc(x.message)}</p>`; return; }
    drawAdminOrders();
  } else { draft = draft || structuredClone(PRODUCTS); drawAdminMenu(); }
}
function drawAdminOrders() {
  const act = aOrders.filter(o => o.status !== 'bekor');
  const today = new Date().toISOString().slice(0, 10);
  const stats = [
    ['Yangi buyurtmalar', aOrders.filter(o => o.status === 'yangi').length, '#4b69ff'],
    ['Bugun', aOrders.filter(o => o.at.slice(0, 10) === today).length, '#8847ff'],
    ['Jami tushum', fmt(act.reduce((s, o) => s + o.total, 0)), 'var(--gold)'],
    ['Sotilgan dona', act.reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty, 0), 0), '#3fb871'],
  ];
  const q = aFilter.q.toLowerCase();
  const list = aOrders.filter(o => (aFilter.st === 'all' || o.status === aFilter.st) && (!q || [o.no, o.name, o.phone, o.group].join(' ').toLowerCase().includes(q)));
  $('#adminBody').innerHTML = `<div class="stats">${stats.map(([a, b, c]) => `<div class="stat" style="--rc:${c}"><b>${b}</b><span>${a}</span></div>`).join('')}</div>
    <div class="toolbar"><input class="ainput" id="aq" placeholder="Qidirish: raqam, ism, telefon" value="${esc(aFilter.q)}">
      <select id="ast"><option value="all">Barcha holatlar</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${aFilter.st === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button class="mini" data-arefresh>Yangilash</button></div>
    <div class="orders">${list.map(o => `<div class="o"><header><span>${o.no}</span>${stBadge(o.status)}<small>${new Date(o.at).toLocaleString('uz-UZ')}</small><b>${fmt(o.total)}</b></header>
      <div style="margin-top:4px"><b>${esc(o.name)}</b> · <a href="tel:${esc(o.phone)}" style="color:var(--gold)">${prettyPhone(o.phone)}</a>${o.group ? ' · ' + esc(o.group) : ''}</div>
      <ul>${o.lines.map(l => `<li>${esc(l.name)} — ${esc(l.color)}, ${esc(l.size)} × ${l.qty} = ${fmt(l.price * l.qty)}</li>`).join('')}</ul>
      <div class="note">${esc(o.deliv)}${o.addr ? ': ' + esc(o.addr) : ''} · ${esc(o.pay)}${o.note ? ' · Izoh: ' + esc(o.note) : ''}</div>
      <div class="ctrl"><label class="note" for="s-${o.no}">Holat:</label><select id="s-${o.no}" data-ost="${o.no}">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>`).join('') || '<p class="empty">Buyurtma topilmadi.</p>'}</div>`;
  $('#aq').oninput = e => { aFilter.q = e.target.value; const pos = e.target.selectionStart; drawAdminOrders(); const n = $('#aq'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#ast').onchange = e => { aFilter.st = e.target.value; drawAdminOrders(); };
}
function drawAdminMenu() {
  const rows = draft.map((p, i) => {
    const h = hydrate(p), r = RAR[p.rar] || RAR.oddiy, d = DMAP[p.design] || DESIGNS[0];
    return `<div class="prow ${p.active === false ? 'off' : ''}" style="--rc:${r.c}" data-pi="${i}">
      <div class="thumb">${garment(h, h.vars[0] || { key: 'navy', ...C.navy }, 'front')}</div>
      <div>
        <div class="pgrid">
          <label>Nomi<input class="ainput" data-f="name" value="${esc(p.name)}"></label>
          <label>Narx (so'm)<input class="ainput" data-f="price" type="number" min="0" step="1000" value="${p.price}"></label>
          <label>Daraja<select class="ainput" data-f="rar">${Object.entries(RAR).map(([k, x]) => `<option value="${k}" ${p.rar === k ? 'selected' : ''}>${x.n}</option>`).join('')}</select></label>
          <label>Turkum<select class="ainput" data-f="cat">${Object.entries(CATS).filter(([k]) => k !== 'all').map(([k, x]) => `<option value="${k}" ${p.cat === k ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        </div>
        <label class="fld" style="margin-top:8px;font-size:12px;text-transform:uppercase">Tavsif<textarea class="ainput" data-f="desc" rows="2">${esc(p.desc)}</textarea></label>
        <div class="stockrow">${Object.keys(p.stock).map(s => `<label>${s}<input class="ainput" type="number" min="0" data-stock="${s}" value="${p.stock[s]}"></label>`).join('')}
          <span class="note" style="padding-bottom:10px">Jami: <b>${stockTotal(p)}</b> ta</span></div>
        <div class="pcolors">${d.colors.concat(Object.keys(C).filter(k => !d.colors.includes(k) && !C[k].sleeve === !C[d.colors[0]].sleeve)).map(k => `<label><input type="checkbox" data-color="${k}" ${p.colors.includes(k) ? 'checked' : ''}><i style="background:${C[k].body}"></i>${C[k].n}</label>`).join('')}</div>
        <div class="pphotos">${[['model', 'Modelda'], ['front', 'Old tomon'], ['back', 'Orqa tomon']].map(([sl, n]) => `<div class="pslot">${n}
          <label class="pv">${p.photos?.[sl] ? img(p.photos[sl]) : '<span>+</span>'}<input type="file" accept="image/jpeg,image/png,image/webp" data-photo="${sl}" aria-label="${n} rasmini yuklash"></label>
          ${p.photos?.[sl] ? `<button data-phdel="${sl}">Olib tashlash</button>` : ''}</div>`).join('')}</div>
        <div class="pacts">
          <label class="mini" style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-f="active" ${p.active !== false ? 'checked' : ''}> Menyuda ko'rinadi</label>
          <label class="mini" style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-f="limited" ${p.limited ? 'checked' : ''}> Cheklangan</label>
          <button class="mini" data-pm="-1" ${i ? '' : 'disabled'}>↑ Yuqoriga</button><button class="mini" data-pm="1" ${i < draft.length - 1 ? '' : 'disabled'}>↓ Pastga</button>
          <button class="mini" data-pdup>Nusxa</button><button class="mini danger" data-pdel>O'chirish</button>
        </div>
      </div></div>`;
  }).join('');
  $('#adminBody').innerHTML = `<div class="toolbar"><span class="note" style="flex:1">Narx, nom, qoldiq, ranglar va tartibni o'zgartiring, so'ng "Saqlash"ni bosing. Yangi tovar dizayn shablonidan yaratiladi.</span>
    <select id="newDesign">${DESIGNS.map(d => `<option value="${d.id}">${esc(d.name)} shabloni</option>`).join('')}</select><button class="mini" data-padd>+ Yangi tovar</button></div>
    ${rows}<div class="savebar"><span class="note" id="saveNote"></span><button class="btn ghost" data-preset>Bekor qilish</button><button class="btn gold" data-psave>Saqlash</button></div>`;
}
function onAdminInput(e) {
  const row = e.target.closest('[data-pi]'); if (!row || !draft) return;
  const p = draft[+row.dataset.pi], t = e.target;
  if (t.dataset.f) {
    const f = t.dataset.f;
    p[f] = t.type === 'checkbox' ? t.checked : f === 'price' ? Math.max(0, Math.round(+t.value || 0)) : t.value;
    if (f === 'rar' || f === 'active') drawAdminMenu();
  } else if (t.dataset.stock) { p.stock[t.dataset.stock] = Math.max(0, Math.round(+t.value || 0)); }
  else if (t.dataset.color) {
    const k = t.dataset.color; p.colors = t.checked ? [...p.colors, k] : p.colors.filter(x => x !== k);
    if (!p.colors.length) { p.colors = [k]; t.checked = true; toast('Kamida bitta rang qolishi kerak'); }
    drawAdminMenu();
  }
  $('#saveNote').textContent = 'Saqlanmagan o\'zgarishlar bor';
}
document.addEventListener('change', e => { if (e.target.dataset.photo) return onPhoto(e); if (e.target.closest('#adminBody .prow')) onAdminInput(e); if (e.target.dataset.ost) changeStatus(e.target.dataset.ost, e.target.value); });
document.addEventListener('input', e => { const t = e.target; if (t.closest('#adminBody .prow') && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'checkbox'))) onAdminInput(e); });
function compress(file, max = 1100) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const r = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', REMOTE ? .86 : .72));
    };
    im.onerror = () => rej(new Error("Rasmni o'qib bo'lmadi"));
    im.src = u;
  });
}
async function onPhoto(e) {
  const t = e.target, row = t.closest('[data-pi]'), f = t.files?.[0]; if (!row || !f) return;
  const p = draft[+row.dataset.pi];
  try {
    toast('Rasm yuklanmoqda…');
    const url = await api.uploadPhoto(await compress(f, t.dataset.photo === 'model' ? 1400 : 1000));
    p.photos = { ...(p.photos || {}), [t.dataset.photo]: url };
    drawAdminMenu(); $('#saveNote').textContent = 'Saqlanmagan o\'zgarishlar bor'; toast('Rasm qo\'shildi. "Saqlash"ni bosing', '#3fb871');
  } catch (x) { toast(x.message); }
}
async function changeStatus(no, st) {
  try { const o = await api.setStatus(no, st); const i = aOrders.findIndex(x => x.no === no); aOrders[i] = o; drawAdminOrders(); setProducts(await api.products()); renderAll(); toast(`${no}: ${STATUS[st]}`); }
  catch (x) { toast(x.message); }
}

let tt; function toast(m, c) { const t = $('#toast'); t.textContent = m; t.style.setProperty('--rc', c || 'var(--brand)'); t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800); }

// ---------- bo'limlar ----------
function showView(v) {
  if (v === 'admin' && !isAdmin()) v = 'auth';
  document.querySelectorAll('nav.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.view === v));
  document.querySelectorAll('.view').forEach(x => x.hidden = x.id !== 'view-' + v);
  if (v === 'orders') renderOrders();
  if (v === 'admin') { draft = null; renderAdmin(); }
  if (v === 'auth' && !$('#authForm').innerHTML) setAuthMode('login');
  scrollTo({ top: 0 });
}
function renderAll() { renderFilters(); renderGrid(); renderHero(); renderCart(); }

// ---------- hodisalar ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('button, a'); if (!t) return;
  if (t.dataset.cat) { filt.cat = t.dataset.cat; renderFilters(); renderGrid(); }
  else if (t.classList.contains('card')) openInspect(t.dataset.id);
  else if (t.dataset.vi) { cur.vi = +t.dataset.vi; drawInspect(); }
  else if (t.dataset.size) { cur.size = t.dataset.size; $('#iSizes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === t)); updStock(); }
  else if (t.dataset.dq) { const l = cart[+t.dataset.dq], max = byId(l.id)?.stock[l.size] ?? 0; l.qty = Math.max(1, Math.min(20, max, l.qty + +t.dataset.d)); saveCart(); }
  else if (t.dataset.rm) { cart.splice(+t.dataset.rm, 1); saveCart(); }
  else if (t.dataset.view) showView(t.dataset.view);
  else if (t.dataset.auth) setAuthMode(t.dataset.auth);
  else if (t.dataset.authlink) { e.preventDefault(); setAuthMode(t.dataset.authlink); }
  else if (t.dataset.atab) { atab = t.dataset.atab; renderAdmin(); }
  else if (t.hasAttribute('data-arefresh')) renderAdmin();
  else if (t.hasAttribute('data-close')) { closeModal(); if (t.dataset.go) showView(t.dataset.go); }
  else if (t.dataset.go) showView(t.dataset.go);
  else if (t.closest('#adminBody') && draft) {
    const row = t.closest('[data-pi]'), i = row ? +row.dataset.pi : -1;
    if (t.dataset.phdel) { const p = draft[i]; delete p.photos[t.dataset.phdel]; drawAdminMenu(); $('#saveNote').textContent = 'Saqlanmagan o\'zgarishlar bor'; }
    else if (t.dataset.pm) { const j = i + +t.dataset.pm; [draft[i], draft[j]] = [draft[j], draft[i]]; drawAdminMenu(); $('#saveNote').textContent = 'Saqlanmagan o\'zgarishlar bor'; }
    else if (t.hasAttribute('data-pdup')) { const c = structuredClone(draft[i]); c.id = draft[i].design + '-' + Date.now().toString(36); c.name += ' (nusxa)'; draft.splice(i + 1, 0, c); drawAdminMenu(); }
    else if (t.hasAttribute('data-pdel')) { if (confirmDel(draft[i].name)) { draft.splice(i, 1); drawAdminMenu(); $('#saveNote').textContent = 'Saqlanmagan o\'zgarishlar bor'; } }
    else if (t.hasAttribute('data-padd')) {
      const d = DMAP[$('#newDesign').value];
      draft.unshift({ id: d.id + '-' + Date.now().toString(36), design: d.id, name: 'Yangi ' + d.name.toLowerCase(), price: d.price, rar: d.rar, cat: d.cat, desc: d.desc, mat: d.mat, logo: d.logo, colors: [...d.colors], stock: Object.fromEntries(sizesOf(d).map(s => [s, 0])), active: false, limited: false });
      drawAdminMenu(); toast('Yangi tovar qo\'shildi: ma\'lumotlarini to\'ldirib, "Menyuda ko\'rinadi"ni yoqing');
    }
    else if (t.hasAttribute('data-preset')) { draft = structuredClone(PRODUCTS); drawAdminMenu(); }
    else if (t.hasAttribute('data-psave')) {
      t.disabled = true;
      try { setProducts(await api.saveProducts(draft)); draft = structuredClone(PRODUCTS); renderAll(); drawAdminMenu(); toast('Menyu saqlandi', '#3fb871'); }
      catch (x) { toast(x.message); t.disabled = false; }
    }
  }
});
// O'chirishni tasdiqlash: brauzer dialogi o'rniga ikki bosqichli tugma
let delArm = null;
function confirmDel(name) {
  if (delArm === name) { delArm = null; return true; }
  delArm = name; toast(`"${name}" o'chiriladi: tasdiqlash uchun yana bir marta bosing`); setTimeout(() => { if (delArm === name) delArm = null; }, 4000);
  return false;
}
$('#rars').addEventListener('change', e => { const k = e.target.dataset.rar; e.target.checked ? filt.rars.add(k) : filt.rars.delete(k); renderGrid(); });
$('#sort').addEventListener('change', e => { filt.sort = e.target.value; renderGrid(); });
$('#iClose').onclick = closeInspect;
$('#overlay').addEventListener('click', e => { if (e.target.classList.contains('inspect')) closeInspect(); });
$('#qMinus').onclick = () => { cur.qty = Math.max(1, cur.qty - 1); $('#qVal').textContent = cur.qty; };
$('#qPlus').onclick = () => { cur.qty = Math.min(20, cur.it.stock[cur.size] ?? 0, cur.qty + 1); $('#qVal').textContent = cur.qty; };
$('#iAdd').onclick = () => addToCart(false);
$('#iBuy').onclick = () => addToCart(true);
$('#cartBtn').onclick = openDrawer; $('#dClose').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
$('#checkout').onclick = openCheckout;
$('#heroBtn').onclick = e => openInspect(e.currentTarget.dataset.id);
$('#userBtn').onclick = () => session ? logout() : showView('auth');
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#modal').classList.contains('open')) closeModal(); else if ($('#overlay').classList.contains('open')) closeInspect(); else closeDrawer(); } });

// ---------- ishga tushirish ----------
(async () => {
  $('#modeNote').textContent = REMOTE ? 'Server ulangan: buyurtmalar adminga yetib boradi.' : "Namuna rejimi: ma'lumotlar shu brauzerda saqlanadi. Server ulash uchun README'ga qarang.";
  enableDrag($('#heroStage')); enableDrag($('#iStage'));
  setAuthMode('login'); renderUser();
  setProducts(defaultProducts()); renderAll();
  try { setProducts(await api.products()); renderAll(); }
  catch (x) { toast("Serverdan tovarlarni olib bo'lmadi: " + x.message); }
})();
