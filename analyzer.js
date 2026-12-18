// Sayt xavfsizligi tahlilchisi: URL ni evristik tekshiradi va 0-100 xavf ballini qaytaradi.
(function (root) {
  const SUSPICIOUS_TLDS = [
    'zip', 'mov', 'xyz', 'top', 'tk', 'ml', 'ga', 'cf', 'gq', 'work', 'click',
    'link', 'country', 'kim', 'loan', 'men', 'review', 'party', 'racing', 'win',
    'download', 'stream', 'gdn', 'bid', 'icu', 'cyou', 'rest', 'monster', 'buzz', 'sbs', 'cfd'
  ];
  const SHORTENERS = [
    'bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly',
    'rebrand.ly', 'shorturl.at', 'rb.gy', 'tiny.cc', 'v.gd', 'clck.ru'
  ];
  const BRANDS = {
    paypal: 'paypal.com', google: 'google.com', facebook: 'facebook.com', instagram: 'instagram.com',
    apple: 'apple.com', microsoft: 'microsoft.com', amazon: 'amazon.com', netflix: 'netflix.com',
    telegram: 'telegram.org', whatsapp: 'whatsapp.com', payme: 'payme.uz',
    uzcard: 'uzcard.uz', humo: 'humocard.uz', kapitalbank: 'kapitalbank.uz', github: ['github.com', 'github.io', 'githubusercontent.com'],
    binance: 'binance.com', olx: 'olx.uz'
  };
  const PHISHING_WORDS = [
    'login', 'signin', 'sign-in', 'verify', 'verification', 'account', 'update', 'secure',
    'security', 'banking', 'confirm', 'password', 'wallet', 'bonus', 'free', 'gift', 'prize',
    'airdrop', 'unlock', 'suspend', 'recover', 'support'
  ];
  const TRUSTED = [
    'google.com', 'youtube.com', 'wikipedia.org', 'github.com', 'microsoft.com', 'apple.com',
    'amazon.com', 'facebook.com', 'instagram.com', 'telegram.org', 'gov.uz', 'my.gov.uz',
    'kun.uz', 'daryo.uz', 'click.uz', 'payme.uz', 'olx.uz', 'uzum.uz', 'linkedin.com', 'x.com'
  ];
  const DANGEROUS_EXT = ['exe', 'scr', 'bat', 'cmd', 'msi', 'apk', 'js', 'vbs', 'jar', 'ps1', 'dll', 'iso'];

  function normalize(input) {
    let s = String(input || '').trim();
    if (!s) throw new Error('URL kiritilmadi');
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'http://' + s;
    return new URL(s);
  }

  function endsWithDomain(host, domain) {
    return host === domain || host.endsWith('.' + domain);
  }


  function levenshtein(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // gomoglif: o'xshash harflarni bir xil ko'rinishga keltirish
  function skeleton(s) {
    return s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[0]/g, 'o').replace(/[1!|]/g, 'l').replace(/i/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/-/g, '');
  }

  function analyze(input) {
    let url;
    try { url = normalize(input); }
    catch (e) {
      return { ok: false, error: "Noto'g'ri URL formati" };
    }
    const checks = [];
    const add = (points, title, detail) => checks.push({ points, title, detail });

    const raw = String(input).trim();
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const labels = host.split('.');
    const tld = labels[labels.length - 1];
    const trusted = TRUSTED.some(d => endsWithDomain(host, d));

    if (url.protocol === 'javascript:' || url.protocol === 'data:') {
      add(90, 'Xavfli protokol', `"${url.protocol}" havolalari kod ishga tushirishi mumkin.`);
    } else if (url.protocol === 'http:') {
      add(15, 'HTTPS yo\'q', "Ulanish shifrlanmagan, ma'lumotlaringizni ushlab olish mumkin.");
    } else if (url.protocol === 'https:') {
      add(-5, 'HTTPS bor', 'Ulanish shifrlangan.');
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
      add(30, 'Domen o\'rniga IP manzil', 'Ishonchli saytlar odatda IP manzil bilan ochilmaydi.');
    }
    if (labels.some(l => l.startsWith('xn--'))) {
      add(45, 'Punycode domen', "Domen boshqa alifbo harflari bilan taniqli saytga o'xshatilgan bo'lishi mumkin.");
    }
    if (url.username || url.password || /^[^/]*\/\/[^/]*@/.test(raw)) {
      add(40, "URL ichida '@' belgisi", "'@' dan oldingi qism aldash uchun ishlatiladi, haqiqiy manzil undan keyin.");
    }
    if (SUSPICIOUS_TLDS.includes(tld)) {
      add(20, `Shubhali domen zonasi (.${tld})`, "Bu zonalar ko'pincha firibgarlar tomonidan ishlatiladi.");
    }
    if (SHORTENERS.some(d => endsWithDomain(host, d))) {
      add(15, 'Qisqartirilgan havola', "Haqiqiy manzil yashirilgan. Ochishdan oldin uni kengaytirib ko'ring.");
    }
    if (labels.length > 4) {
      add(15, "Juda ko'p subdomen", `${labels.length - 2} ta subdomen bor, bu aldash belgisi bo'lishi mumkin.`);
    }
    const hyphens = (host.match(/-/g) || []).length;
    if (hyphens >= 3) add(15, "Domenda ko'p tire", `${hyphens} ta tire bor.`);
    else if (hyphens === 2) add(5, 'Domenda tirelar', '2 ta tire bor.');

    if (raw.length > 120) add(10, 'Juda uzun URL', `${raw.length} belgi.`);
    const digits = (host.match(/\d/g) || []).length;
    if (digits >= 4 && !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      add(10, "Domenda ko'p raqam", `${digits} ta raqam bor.`);
    }
    if (url.port && !['80', '443'].includes(url.port)) {
      add(10, 'Nostandart port', `Port: ${url.port}.`);
    }

    // Brend taqlidi: brend nomi bor, lekin rasmiy domen emas
    const lowerAll = (host + url.pathname).toLowerCase();
    for (const [brand, official] of Object.entries(BRANDS)) {
      const leet = brand.replace(/o/g, '0').replace(/l/g, '1').replace(/i/g, '1').replace(/a/g, '4').replace(/e/g, '3');
      const inHost = host.includes(brand) || (leet !== brand && host.includes(leet));
      if (inHost && !trusted && ![].concat(official).some(o => endsWithDomain(host, o))) {
        add(35, `"${brand}" brendiga taqlid`, `Rasmiy sayt ${[].concat(official)[0]}, bu esa ${host}.`);
        break;
      }
    }


    // Taniqli domenlarga yozilishi o'xshash (typosquatting)
    if (!trusted && !checks.some(c => /taqlid/.test(c.title))) {
      const reg = (host.split('.').slice(-2).join('.'));
      const name = reg.split('.')[0];
      const officials = [...new Set([...TRUSTED, ...Object.values(BRANDS).flat()])];
      for (const off of officials) {
        const oname = off.split('.')[0];
        if (oname.length < 4 || name === oname) continue;
        const dist = levenshtein(name, oname);
        if ((dist === 1 && oname.length >= 5) || (dist <= 2 && oname.length >= 8) || (skeleton(name) === skeleton(oname))) {
          add(40, 'Taniqli saytga o\'xshatilgan domen', `"${reg}" deyarli "${off}" kabi yozilgan, lekin u emas.`);
          break;
        }
      }
    }

    const words = PHISHING_WORDS.filter(w => lowerAll.includes(w));
    if (words.length && !trusted) {
      add(Math.min(5 * words.length, 20), 'Phishing kalit so\'zlari', words.join(', '));
    }

    const ext = (url.pathname.split('.').pop() || '').toLowerCase();
    if (url.pathname.includes('.') && DANGEROUS_EXT.includes(ext)) {
      add(25, `Bajariladigan fayl (.${ext})`, "Havola dastur yuklab beradi, u virus bo'lishi mumkin.");
    }
    if (/(redirect|url|next|goto|dest)=https?/i.test(url.search)) {
      add(10, "Boshqa saytga yo'naltirish", "URL parametri ichida boshqa manzil bor.");
    }

    if (trusted) add(-30, "Ma'lum ishonchli sayt", `${host} taniqli domenlar ro'yxatida.`);

    let score = checks.reduce((s, c) => s + c.points, 0);
    score = Math.max(0, Math.min(100, score));
    let level, label;
    if (score >= 60) { level = 'high'; label = 'Xavfli'; }
    else if (score >= 30) { level = 'medium'; label = 'Shubhali'; }
    else { level = 'low'; label = 'Xavfsiz'; }

    return { ok: true, url: url.href, host, score, level, label, checks };
  }


  // ---------- Haqiqiy ma'lumotlar tahlili ----------

  // Taxminiy ro'yxatdan o'tgan domen (eTLD+1)
  const SECOND_LEVEL = ['co', 'com', 'net', 'org', 'gov', 'edu', 'ac', 'uz', 'msk', 'spb'];
  function registrableDomain(host) {
    const l = host.split('.');
    if (l.length <= 2) return host;
    const sld = l[l.length - 2];
    if (SECOND_LEVEL.includes(sld) && l[l.length - 1].length === 2) return l.slice(-3).join('.');
    return l.slice(-2).join('.');
  }

  function levelOf(score) {
    if (score >= 60) return { level: 'high', label: 'Xavfli' };
    if (score >= 30) return { level: 'medium', label: 'Shubhali' };
    return { level: 'low', label: 'Xavfsiz' };
  }

  function isTrusted(host) { return TRUSTED.some(d => endsWithDomain(host, d)); }

  // Sahifa HTML kodini tahlil qiladi. html: sahifa matni, pageUrl: so'ralgan URL, finalUrl: yo'naltirishlardan keyingi URL
  function analyzeContent(html, pageUrl, finalUrl) {
    const checks = [];
    const add = (points, title, detail) => checks.push({ points, title, detail });
    const page = new URL(pageUrl);
    const host = page.hostname.toLowerCase();
    const base = registrableDomain(host);
    const trusted = isTrusted(host);
    const h = String(html || '');
    const lower = h.toLowerCase();

    if (finalUrl) {
      try {
        const f = new URL(finalUrl);
        if (registrableDomain(f.hostname.toLowerCase()) !== base) {
          add(20, 'Boshqa domenga yo\'naltiradi', `Sahifa ${f.hostname} manziliga olib boradi.`);
        }
      } catch (e) {}
    }
    if (!h.trim()) {
      add(10, 'Sahifa bo\'sh', 'Server hech qanday kontent qaytarmadi.');
      return { checks };
    }

    const title = ((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim().replace(/\s+/g, ' ');

    const pw = (lower.match(/<input[^>]+type\s*=\s*["']?password/g) || []).length;
    if (pw && !trusted) {
      add(page.protocol === 'http:' ? 30 : 15, 'Parol so\'raydi',
        page.protocol === 'http:' ? 'Parol shifrlanmagan (HTTP) sahifada so\'ralmoqda.' : `${pw} ta parol maydoni bor.`);
    }
    if (/<input[^>]+(name|id|autocomplete|placeholder)\s*=\s*["'][^"']*(card.?num|cc-?num|cardnumber|cvv|cvc|karta raqam|expir)/i.test(h) && !trusted) {
      add(25, 'Karta ma\'lumotlarini so\'raydi', 'Sahifada bank karta raqami yoki CVV maydoni bor.');
    }

    // Formalar qayerga yuboriladi
    const actions = [...h.matchAll(/<form[^>]*action\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
    const external = [];
    for (const a of actions) {
      try {
        const u = new URL(a, page);
        if (/^https?:$/.test(u.protocol) && registrableDomain(u.hostname.toLowerCase()) !== base) external.push(u.hostname);
        if (u.protocol === 'mailto:') external.push(a);
      } catch (e) {}
    }
    if (external.length) add(25, 'Forma boshqa saytga yuboriladi', [...new Set(external)].join(', '));
    if (/(api\.telegram\.org\/bot|discord(app)?\.com\/api\/webhooks)/i.test(h)) {
      add(35, 'Ma\'lumot Telegram/Discord botga yuboriladi', 'Phishing saytlar o\'g\'irlangan parollarni ko\'pincha shu yo\'l bilan yuboradi.');
    }

    // Brend taqlidi sarlavha yoki matnda
    if (!trusted) {
      const text = (title + ' ' + lower.slice(0, 20000)).toLowerCase();
      for (const [brand, official] of Object.entries(BRANDS)) {
        if (new RegExp('\\b' + brand + '\\b').test(title.toLowerCase()) && ![].concat(official).some(o => endsWithDomain(host, o)) && pw) {
          add(35, `"${brand}" kirish sahifasiga o'xshatilgan`, `Sarlavha: "${title.slice(0, 80)}", lekin domen ${[].concat(official)[0]} emas.`);
          break;
        }
      }
      if (/(you have won|siz yutdingiz|claim your (prize|reward)|bonus olish|sovg'a|airdrop|seed phrase|recovery phrase|connect wallet)/i.test(text)) {
        add(20, 'Firibgarlik iboralari', 'Yutuq, sovg\'a yoki kripto hamyon so\'rovi matnlari topildi.');
      }
    }

    // Yo'naltirishlar
    const meta = h.match(/<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"'>\s]+)/i);
    if (meta) {
      try {
        const u = new URL(meta[1], page);
        if (registrableDomain(u.hostname.toLowerCase()) !== base) add(15, 'Avtomatik yo\'naltirish', `meta refresh: ${u.hostname}`);
      } catch (e) {}
    }
    if (/(window\.)?location(\.href)?\s*=\s*["']https?:/i.test(h) || /location\.replace\s*\(/i.test(h)) {
      add(5, 'JavaScript yo\'naltirish', 'Sahifa skript orqali boshqa manzilga o\'tkazadi.');
    }

    // Yashirin / chalkashtirilgan kod
    let obf = 0;
    if (/eval\s*\(\s*(unescape|atob|function\s*\(p,\s*a,\s*c,\s*k)/i.test(h)) obf += 2;
    if (/document\.write\s*\(\s*unescape/i.test(h)) obf += 2;
    if (/String\.fromCharCode\s*\((\s*\d+\s*,){20,}/.test(h)) obf += 1;
    if (/[A-Za-z0-9+/]{2000,}={0,2}/.test(h.replace(/data:[^"')\s]+/g, ''))) obf += 1;
    if ((h.match(/\\x[0-9a-f]{2}/gi) || []).length > 200) obf += 1;
    if (obf >= 2) add(20, 'Yashirilgan (obfuskatsiya qilingan) kod', 'Skriptlar o\'qib bo\'lmaydigan qilib shifrlangan, bu zararli kod belgisi bo\'lishi mumkin.');
    else if (obf === 1) add(8, 'Shubhali skript', 'Kodda shifrlangan qismlar bor.');

    if (/(coinhive|cryptonight|coin-hive|webminepool|cryptoloot|minero\.cc)/i.test(h)) {
      add(40, 'Kripto-mayner', 'Sahifa kompyuteringiz resursidan yashirincha kriptovalyuta qazishi mumkin.');
    }
    const hiddenFrames = (h.match(/<iframe[^>]*(width\s*=\s*["']?[01]["'\s>]|height\s*=\s*["']?[01]["'\s>]|display\s*:\s*none|visibility\s*:\s*hidden)/gi) || []).length;
    if (hiddenFrames) add(20, 'Yashirin iframe', `${hiddenFrames} ta ko'rinmas iframe bor.`);

    const dl = [...h.matchAll(/href\s*=\s*["']([^"']+\.(exe|apk|scr|msi|bat|vbs|jar))["']/gi)].map(m => m[1]);
    if (dl.length && !trusted) add(15, 'Dastur yuklab berish havolalari', dl.slice(0, 3).join(', '));

    if (/(disable.{0,20}right.?click|oncontextmenu\s*=\s*["']return false|event\.button\s*==\s*2)/i.test(h)) {
      add(5, 'O\'ng tugma bloklangan', 'Sahifa kodini ko\'rishni qiyinlashtiradi.');
    }

    const textLen = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ').trim().length;
    if (pw && textLen < 400 && !trusted) add(10, 'Faqat kirish formasi', 'Sahifada deyarli boshqa ma\'lumot yo\'q.');

    if (!checks.length) add(0, 'Kontentda xavf belgisi topilmadi', title ? `Sarlavha: "${title.slice(0, 80)}"` : 'Sahifa oddiy ko\'rinadi.');
    return { checks, title };
  }

  // Domen yoshi (RDAP javobidan)
  function analyzeDomainAge(rdap, now) {
    const checks = [];
    const ev = (rdap && rdap.events) || [];
    const reg = ev.find(e => /registration/i.test(e.eventAction));
    if (!reg) return { checks, created: null };
    const created = new Date(reg.eventDate);
    const days = Math.floor(((now || new Date()) - created) / 86400000);
    const when = created.toISOString().slice(0, 10);
    if (days < 30) checks.push({ points: 35, title: 'Juda yangi domen', detail: `${days} kun oldin ro'yxatdan o'tgan (${when}). Firibgar saytlar odatda yangi bo'ladi.` });
    else if (days < 180) checks.push({ points: 15, title: 'Yangi domen', detail: `${days} kun oldin ro'yxatdan o'tgan (${when}).` });
    else if (days > 730) checks.push({ points: -10, title: 'Eski domen', detail: `${Math.floor(days / 365)} yildan beri mavjud (${when}).` });
    else checks.push({ points: 0, title: 'Domen yoshi', detail: `${days} kun (${when}).` });
    return { checks, created: when, days };
  }

  // Tashqi xavfsizlik bazalari natijalari: VirusTotal, Google Safe Browsing, URLhaus
  function analyzeReputation(rep) {
    const checks = [];
    const add = (points, title, detail) => checks.push({ points, title, detail });
    const vt = rep && rep.vt;
    if (vt && vt.stats) {
      const m = vt.stats.malicious || 0, sus = vt.stats.suspicious || 0, ok = (vt.stats.harmless || 0);
      const total = Object.values(vt.stats).reduce((a, b) => a + b, 0);
      const who = (vt.flagged || []).slice(0, 6).join(', ');
      if (m >= 3) add(80, `VirusTotal: ${m} ta antivirus xavfli deb topdi`, `${total} ta dvigateldan. ${who}`);
      else if (m >= 1) add(40, `VirusTotal: ${m} ta antivirus xavfli deb topdi`, `${total} ta dvigateldan. ${who}`);
      if (sus) add(Math.min(10 * sus, 30), `VirusTotal: ${sus} ta shubhali belgi`, who);
      if (!m && !sus && ok >= 10) add(-10, 'VirusTotal: toza', `${total} ta antivirus dvigatelidan hech biri xavf topmadi.`);
      else if (!m && !sus) add(0, 'VirusTotal: xavf topilmadi', `${total} ta dvigatel tekshirdi.`);
    } else if (vt && vt.pending) {
      add(0, 'VirusTotal: tahlil boshlandi', 'Bu URL bazada yo\'q edi, tekshiruvga yuborildi. Bir daqiqadan keyin qayta tekshiring.');
    }
    const gsb = rep && rep.gsb;
    if (gsb && gsb.matches && gsb.matches.length) {
      const types = [...new Set(gsb.matches.map(x => x.threatType))].join(', ');
      add(100, 'Google Safe Browsing: xavfli sayt', `Google bu saytni qora ro'yxatga kiritgan (${types}).`);
    } else if (gsb && gsb.checked) {
      add(0, 'Google Safe Browsing: ro\'yxatda yo\'q', 'Google qora ro\'yxatida topilmadi.');
    }
    const uh = rep && rep.urlhaus;
    if (uh && uh.query_status === 'ok') {
      add(100, 'URLhaus: zararli dastur tarqatuvchi', `abuse.ch bazasida (${uh.threat || 'malware'}, holati: ${uh.url_status || 'noma\'lum'}).`);
    } else if (uh && uh.query_status === 'no_results') {
      add(0, 'URLhaus: ro\'yxatda yo\'q', 'Zararli dasturlar bazasida topilmadi.');
    }
    return { checks };
  }

  // DNS javobi (DNS-over-HTTPS JSON)
  function analyzeDns(dns) {
    const checks = [];
    if (!dns) return { checks };
    if (dns.Status === 3) checks.push({ points: 40, title: 'Domen mavjud emas', detail: 'DNS bu domenni topmadi (NXDOMAIN).' });
    else if (dns.Status === 0 && !(dns.Answer || []).length) checks.push({ points: 15, title: 'Domenning IP manzili yo\'q', detail: 'DNS javobida manzil topilmadi.' });
    return { checks };
  }

  // ---------- Fayl tahlili ----------
  const SIGNATURES = [
    { type: 'exe', name: 'Windows dasturi (PE)', test: b => b[0] === 0x4d && b[1] === 0x5a },
    { type: 'elf', name: 'Linux dasturi (ELF)', test: b => b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46 },
    { type: 'macho', name: 'macOS dasturi (Mach-O)', test: b => (b[0] === 0xcf || b[0] === 0xce) && b[1] === 0xfa && b[2] === 0xed && b[3] === 0xfe },
    { type: 'pdf', name: 'PDF hujjat', test: b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
    { type: 'zip', name: 'ZIP arxiv (yoki docx/xlsx/apk/jar)', test: b => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) },
    { type: 'rar', name: 'RAR arxiv', test: b => b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21 },
    { type: '7z', name: '7-Zip arxiv', test: b => b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf },
    { type: 'ole', name: 'Eski Office hujjati (doc/xls)', test: b => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0 },
    { type: 'png', name: 'PNG rasm', test: b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
    { type: 'jpg', name: 'JPEG rasm', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { type: 'gif', name: 'GIF rasm', test: b => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 },
    { type: 'lnk', name: 'Windows yorlig\'i (LNK)', test: b => b[0] === 0x4c && b[1] === 0 && b[2] === 0 && b[3] === 0 && b[4] === 0x01 && b[5] === 0x14 },
    { type: 'iso', name: 'Disk obrazi (ISO)', test: b => b.length > 0x8006 && String.fromCharCode(b[0x8001], b[0x8002], b[0x8003], b[0x8004], b[0x8005]) === 'CD001' },
  ];
  const EXT_GROUP = {
    exe: ['exe', 'dll', 'scr', 'com', 'cpl', 'sys', 'msi'], pdf: ['pdf'], zip: ['zip', 'docx', 'xlsx', 'pptx', 'docm', 'xlsm', 'pptm', 'apk', 'jar', 'odt', 'ods', 'epub'],
    rar: ['rar'], '7z': ['7z'], ole: ['doc', 'xls', 'ppt', 'msi'], png: ['png'], jpg: ['jpg', 'jpeg'], gif: ['gif'], lnk: ['lnk'], iso: ['iso', 'img'],
    elf: ['', 'so', 'bin', 'elf'], macho: ['', 'dylib', 'bin']
  };
  const RISKY_EXT = {
    exe: 45, scr: 60, com: 50, pif: 60, cpl: 45, msi: 40, bat: 45, cmd: 45, ps1: 50, vbs: 55, vbe: 60, js: 40, jse: 55, wsf: 55, hta: 60,
    jar: 35, apk: 40, lnk: 45, iso: 30, img: 30, reg: 35, dll: 40, docm: 30, xlsm: 30, pptm: 30, sh: 25
  };
  const SUSPICIOUS_STRINGS = [
    [/powershell[^\n]{0,40}(-enc|-encodedcommand|-e\s+[A-Za-z0-9+/=]{20,}|-w(indowstyle)?\s+hidden|-nop)/i, 25, 'Yashirin PowerShell buyrug\'i'],
    [/(IEX|Invoke-Expression)\s*\(?\s*\(?New-Object\s+Net\.WebClient/i, 30, 'Internetdan kod yuklab ishga tushirish (PowerShell)'],
    [/URLDownloadToFile|DownloadString|DownloadFile\s*\(/i, 20, 'Internetdan fayl yuklab olish funksiyasi'],
    [/CreateRemoteThread|WriteProcessMemory|VirtualAllocEx|NtUnmapViewOfSection/, 25, 'Boshqa jarayonlarga kod kiritish (process injection)'],
    [/SetWindowsHookEx|GetAsyncKeyState/, 20, 'Klaviatura bosishlarini kuzatish (keylogger belgisi)'],
    [/(WScript\.Shell|Shell\.Application)/i, 15, 'Tizim buyruqlarini ishga tushiradi (WScript.Shell)'],
    [/cmd(\.exe)?\s+\/c\s/i, 10, 'cmd.exe buyrug\'ini ishga tushiradi'],
    [/(vssadmin[^\n]{0,20}delete\s+shadows|bcdedit[^\n]{0,30}recoveryenabled\s+no|wbadmin\s+delete)/i, 40, 'Zaxira nusxalarni o\'chirish (ransomware belgisi)'],
    [/(your files (have been|are) encrypted|bitcoin[^\n]{0,40}(wallet|address)|\.onion\b)/i, 30, 'To\'lov talab qiluvchi matn (ransomware belgisi)'],
    [/\\(Login Data|Local State|Cookies)\b|wallet\.dat|Telegram Desktop\\tdata/i, 30, 'Brauzer parollari yoki hamyonlarni o\'g\'irlash belgisi'],
    [/api\.telegram\.org\/bot|discord(app)?\.com\/api\/webhooks/i, 25, 'Ma\'lumotni Telegram/Discord botga yuboradi'],
    [/HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run|CurrentVersion\\Run\b/i, 20, 'Windows ishga tushganda avtomatik yoqilishni o\'rnatadi'],
    [/schtasks\s+\/create/i, 15, 'Rejalashtirilgan vazifa yaratadi'],
    [/eval\s*\(\s*(atob|unescape|String\.fromCharCode)/i, 20, 'Yashirilgan JavaScript kod'],
    [/AutoOpen|Document_Open|Workbook_Open|Auto_Open/, 25, 'Ochilganda avtomatik ishlaydigan makros'],
  ];

  function latin1(bytes, max) {
    const n = Math.min(bytes.length, max || bytes.length);
    let out = '';
    for (let i = 0; i < n; i += 8192) out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 8192, n)));
    return out;
  }

  function entropy(bytes) {
    const n = Math.min(bytes.length, 4 * 1024 * 1024);
    if (!n) return 0;
    const f = new Array(256).fill(0);
    for (let i = 0; i < n; i++) f[bytes[i]]++;
    let e = 0;
    for (const c of f) if (c) { const p = c / n; e -= p * Math.log2(p); }
    return e;
  }

  // bytes: Uint8Array, name: fayl nomi
  function analyzeFile(bytes, name) {
    const checks = [];
    const add = (points, title, detail) => checks.push({ points, title, detail });
    const fname = String(name || 'fayl');
    const parts = fname.toLowerCase().split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    const sig = SIGNATURES.find(s => s.test(bytes)) || null;
    const text = latin1(bytes, 16 * 1024 * 1024);

    if (RISKY_EXT[ext]) add(RISKY_EXT[ext], `Xavfli fayl turi (.${ext})`, 'Bu turdagi fayl ochilganda kompyuteringizda kod ishga tushiradi.');

    if (parts.length > 2) {
      const prev = parts[parts.length - 2];
      if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'txt', 'mp4', 'mp3', 'zip'].includes(prev) && RISKY_EXT[ext]) {
        add(40, 'Ikki kengaytmali nom', `"${fname}" o'zini .${prev} qilib ko'rsatadi, aslida .${ext}.`);
      }
    }
    if (/\u202e/.test(fname)) add(50, 'Teskari yozuv belgisi (RLO)', 'Fayl nomi kengaytmani yashirish uchun maxsus belgi ishlatadi.');
    if (/\s{5,}\.[a-z0-9]+$/i.test(fname)) add(25, 'Nomda ko\'p bo\'sh joy', 'Haqiqiy kengaytma ko\'rinmasligi uchun bo\'sh joylar qo\'shilgan.');

    if (sig) {
      const allowed = EXT_GROUP[sig.type] || [];
      if (!allowed.includes(ext)) {
        const danger = ['exe', 'elf', 'macho', 'lnk'].includes(sig.type);
        add(danger ? 65 : 15, 'Kengaytma haqiqiy turga mos emas', `Nomi .${ext || '(yo\'q)'}, lekin ichida: ${sig.name}.`);
      }
    }

    // PDF
    if (sig && sig.type === 'pdf') {
      if (/\/JavaScript|\/JS\s*[(<\/]/.test(text)) add(25, 'PDF ichida JavaScript', 'Hujjat ochilganda skript ishlashi mumkin.');
      if (/\/OpenAction|\/AA\s*<</.test(text)) add(10, 'PDF avtomatik amal', 'Ochilganda avtomatik bajariladigan amal bor.');
      if (/\/Launch/.test(text)) add(35, 'PDF dastur ishga tushiradi', '/Launch amali tashqi dasturni ochadi.');
      if (/\/EmbeddedFile/.test(text)) add(15, 'PDF ichiga fayl joylangan', 'Hujjat ichida boshqa fayl yashirilgan.');
      if (/\/URI\s*\(/.test(text) && /\/OpenAction/.test(text)) add(10, 'PDF havolani avtomatik ochadi', '');
    }

    // ZIP / Office / APK
    if (sig && sig.type === 'zip') {
      const names = [...text.matchAll(/PK\x01\x02[\s\S]{42}/g)].length;
      if (/vbaProject\.bin/.test(text)) add(35, 'Office hujjatida makros bor', 'Makroslar orqali virus tarqatish juda keng tarqalgan.');
      if (/AndroidManifest\.xml/.test(text) && /classes\.dex/.test(text)) {
        if (ext !== 'apk') add(30, 'Yashirilgan Android ilova (APK)', 'Fayl aslida Android dasturi.');
        const perms = ['SEND_SMS', 'READ_SMS', 'RECEIVE_SMS', 'BIND_ACCESSIBILITY_SERVICE', 'SYSTEM_ALERT_WINDOW', 'READ_CONTACTS', 'REQUEST_INSTALL_PACKAGES', 'BIND_DEVICE_ADMIN'];
        const found = perms.filter(p => text.includes(p) || text.includes(p.split('').join('\0')));
        if (found.length) add(Math.min(10 * found.length, 40), 'APK xavfli ruxsatlar so\'raydi', found.join(', '));
      }
      const inner = [...text.matchAll(/PK\x01\x02[\s\S]{42}([^\x00-\x1f]{1,200}?)(?=PK|\x00|$)/g)].map(m => m[1]);
      const innerRisky = inner.filter(n => /\.(exe|scr|bat|cmd|vbs|vbe|js|jse|hta|ps1|lnk|msi|com|pif)$/i.test(n));
      if (innerRisky.length && !['docx', 'xlsx', 'pptx', 'docm', 'xlsm', 'pptm', 'apk', 'jar'].includes(ext)) {
        add(35, 'Arxiv ichida dastur bor', innerRisky.slice(0, 5).join(', '));
      }
      // shifrlangan arxiv (umumiy bit flag, 0-bit)
      let enc = false;
      for (let i = 0; i + 8 < bytes.length && i < 1e7; i++) {
        if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 3 && bytes[i + 3] === 4) { if (bytes[i + 6] & 1) { enc = true; break; } i += 29; }
      }
      if (enc) add(20, 'Parolli arxiv', 'Antiviruslar ichini tekshira olmaydi. Viruslar ko\'pincha shunday yuboriladi.');
      if (!names) add(5, 'Arxiv tuzilishi buzilgan', '');
    }

    if (sig && sig.type === 'ole' && /(_VBA_PROJECT|VBA\x00|Attribute VB_)/.test(text)) add(35, 'Office hujjatida makros bor', 'Makroslar orqali virus tarqatish juda keng tarqalgan.');

    // Windows dasturi
    if (sig && sig.type === 'exe') {
      if (/UPX0|UPX1|\.aspack|\.themida|\.vmp0|MPRESS1/.test(text)) add(20, 'Siqilgan/himoyalangan dastur', 'Kod tahlildan yashirish uchun qadoqlangan (UPX, Themida va h.k.).');
      if (/\.NET|mscoree\.dll/.test(text) && /ConfuserEx|Confuser|SmartAssembly|Dotfuscator/.test(text)) add(15, 'Chalkashtirilgan .NET dastur', '');
    }

    // HTML / SVG / skriptlar
    if (/^(html?|svg|xml|xhtml|shtml)$/.test(ext) || /^\s*<(\?xml|!doctype html|html|svg)/i.test(text.slice(0, 500))) {
      if (/<script/i.test(text)) add(ext === 'svg' ? 30 : 10, ext === 'svg' ? 'SVG rasm ichida skript' : 'HTML faylda skript', 'Ochilganda brauzerda kod ishlaydi.');
      if (/<input[^>]+type\s*=\s*["']?password/i.test(text)) add(35, 'Faylda parol so\'rovchi forma', 'HTML ilova orqali phishing juda keng tarqalgan.');
    }

    for (const [re, pts, title] of SUSPICIOUS_STRINGS) if (re.test(text)) add(pts, title, '');

    const e = entropy(bytes);
    if (e > 7.6 && sig && ['exe', 'elf'].includes(sig.type)) add(15, 'Juda yuqori entropiya', `${e.toFixed(2)} / 8: dastur shifrlangan yoki siqilgan.`);

    if (!checks.length) add(0, 'Xavf belgisi topilmadi', sig ? `Turi: ${sig.name}.` : 'Oddiy fayl.');
    return { checks, type: sig ? sig.name : (ext ? `.${ext} fayl` : 'noma\'lum'), entropy: e };
  }

  // VirusTotal fayl hisobotini baholash
  function analyzeFileReputation(vt, mb) {
    const checks = [];
    if (mb && mb.query_status === 'ok') checks.push({ points: 100, title: 'MalwareBazaar: ma\'lum virus', detail: `${mb.signature || 'Zararli dastur'}${mb.tags && mb.tags.length ? ' (' + mb.tags.slice(0, 5).join(', ') + ')' : ''}` });
    else if (mb && mb.query_status === 'hash_not_found') checks.push({ points: 0, title: 'MalwareBazaar: bazada yo\'q', detail: 'Ma\'lum viruslar bazasida topilmadi.' });
    if (vt && vt.stats) {
      const m = vt.stats.malicious || 0, sus = vt.stats.suspicious || 0;
      const total = Object.values(vt.stats).reduce((a, b) => a + b, 0);
      const who = (vt.flagged || []).slice(0, 6).join(', ');
      if (m >= 5) checks.push({ points: 100, title: `VirusTotal: ${m} ta antivirus virus topdi`, detail: `${total} ta dvigateldan. ${vt.label ? 'Nomi: ' + vt.label + '. ' : ''}${who}` });
      else if (m >= 1) checks.push({ points: 30 + 15 * m, title: `VirusTotal: ${m} ta antivirus virus topdi`, detail: `${total} ta dvigateldan. ${who}` });
      if (sus) checks.push({ points: Math.min(10 * sus, 30), title: `VirusTotal: ${sus} ta shubhali`, detail: who });
      if (!m && !sus) checks.push({ points: total >= 20 ? -15 : 0, title: 'VirusTotal: toza', detail: `${total} ta antivirus dvigatelidan hech biri xavf topmadi.` });
    } else if (vt && vt.notFound) {
      checks.push({ points: 0, title: 'VirusTotal: bu fayl bazada yo\'q', detail: 'Hech kim bu faylni avval tekshirmagan. Uni VirusTotal\'ga yuborib tekshirishingiz mumkin.' });
    } else if (vt && vt.pending) {
      checks.push({ points: 0, title: 'VirusTotal: tahlil qilinmoqda', detail: 'Fayl yuborildi. Bir daqiqadan keyin natija chiqadi.' });
    }
    return { checks };
  }

  // Texnik ma'lumotlardan xavf belgilari
  function analyzeTech(scan, now) {
    const checks = [];
    const page = scan && scan.page;
    if (page && page.chain) {
      const hops = page.chain.length - 1;
      const hosts = new Set(page.chain.map(c => registrableDomain(c.host)));
      if (hops >= 3) checks.push({ points: 10, title: `${hops} marta yo'naltirish`, detail: 'Ko\'p bosqichli yo\'naltirish izni yashirish uchun ishlatiladi.' });
      if (hosts.size >= 3) checks.push({ points: 10, title: `${hosts.size} xil domen orqali o'tadi`, detail: [...hosts].join(' → ') });
      const last = page.chain[page.chain.length - 1];
      if (last && last.status >= 400) checks.push({ points: 5, title: `Server xatosi (${last.status})`, detail: 'Sahifa ochilmadi yoki o\'chirilgan.' });
      if (last && /^https:/.test(last.url) && last.headers && !last.headers['strict-transport-security'] && !last.headers['content-security-policy'] && !last.headers['x-frame-options']) {
        checks.push({ points: 3, title: 'Xavfsizlik sarlavhalari yo\'q', detail: 'HSTS, CSP va X-Frame-Options sozlanmagan.' });
      }
    }
    const cert = scan && scan.cert;
    if (cert && cert.firstSeen) {
      const days = Math.floor(((now || new Date()) - new Date(cert.firstSeen + 'Z')) / 86400000);
      if (days < 7) checks.push({ points: 15, title: 'Birinchi SSL sertifikati juda yangi', detail: `${days} kun oldin chiqarilgan. Sayt yaqinda paydo bo'lgan.` });
    }
    return { checks };
  }

  function combine(groups) {
    const checks = groups.flat();
    const score = Math.max(0, Math.min(100, checks.reduce((s, c) => s + c.points, 0)));
    return Object.assign({ score, checks }, levelOf(score));
  }

  const api = { analyze, analyzeContent, analyzeDomainAge, analyzeReputation, analyzeDns, analyzeFile, analyzeFileReputation, analyzeTech, combine, registrableDomain, levelOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SiteSafety = api;
})(typeof window !== 'undefined' ? window : globalThis);
