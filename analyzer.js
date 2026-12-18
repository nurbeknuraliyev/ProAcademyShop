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
    uzcard: 'uzcard.uz', humo: 'humocard.uz', kapitalbank: 'kapitalbank.uz', github: 'github.com',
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
      if (inHost && !trusted && !endsWithDomain(host, official)) {
        add(35, `"${brand}" brendiga taqlid`, `Rasmiy sayt ${official}, bu esa ${host}.`);
        break;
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

  const api = { analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SiteSafety = api;
})(typeof window !== 'undefined' ? window : globalThis);
