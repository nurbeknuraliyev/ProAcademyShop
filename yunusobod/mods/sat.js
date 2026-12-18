// sat.js – optional keyless satellite ground layer (EOX Sentinel-2 cloudless 2016, CC BY 4.0)
// Toggle "Sun'iy yo'ldosh" in the control bar (off by default). Drapes one composited
// canvas texture per 500 m core tile at y=0.01 (under grass/roads), blended with ground colour.
// Test override: window.SAT_URL = 'http://host/faketiles/{z}/{x}/{y}.png'; window.SAT_ZOOM = 16.
export default async function (ctx) {
  const { THREE, scene, renderer, TS } = ctx;
  const URL_T = window.SAT_URL ||
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg';
  const Z = window.SAT_ZOOM || 16;           // 10 m data: z16 ≈ 1.8 m/px here, already oversampled
  const CS = 512;                            // canvas px per 500 m tile (~1 m/px)
  const MAXC = 4;                            // concurrent fetches
  const CACHE = 160;                         // decoded web tiles kept (LRU)
  const GROUND = '#8c8571';                  // blend colour (dry Tashkent ground)
  const ATTR = `Sun'iy yo'ldosh tasviri: <a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless – https://s2maps.eu</a> by <a href="https://maps.eox.at" target="_blank" rel="noopener">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017), CC BY 4.0`;

  let on = false, okCount = 0, failCount = 0;
  const root = new THREE.Group(); root.name = 'satRoot'; scene.add(root);
  const geo = new THREE.PlaneGeometry(TS, TS, 16, 16); geo.rotateX(-Math.PI / 2); // v=1 edge -> north (-z); subdivided: huge quads lose depth precision with logDepth
  const jobs = new Map();                    // key -> {alive, mesh, tex, mat}
  const imgCache = new Map();                // url -> Promise<Image|null>  (LRU by insertion)
  const pending = [];                        // {url, cx, cz, resolve, waiters:Set<job>}
  let active = 0;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);

  // ---------- mercator helpers ----------
  const merc = (lat, lon) => {
    const n = 256 * 2 ** Z, s = Math.sin(lat * Math.PI / 180);
    return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
  };
  const urlFor = (x, y) => URL_T.replace('{z}', Z).replace('{x}', x).replace('{y}', y);

  // ---------- fetch queue (priority = distance to current focus) ----------
  const focusPos = () => ctx.drive ? ctx.car.position : (ctx.focusOverride || ctx.controls.target);
  function pump() {
    while (active < MAXC && pending.length) {
      const f = focusPos();
      let bi = -1, bd = Infinity;
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        if (![...p.waiters].some(j => j.alive)) { pending.splice(i, 1); p.resolve(null); imgCache.delete(p.url); i--; continue; }
        const d = Math.hypot(p.cx - f.x, p.cz - f.z); if (d < bd) { bd = d; bi = i; }
      }
      if (bi < 0) break;
      const p = pending.splice(bi, 1)[0]; active++;
      const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
      let done = false;
      const fin = ok => {
        if (done) return; done = true; clearTimeout(to); active--;
        if (ok) okCount++; else { failCount++; imgCache.delete(p.url); }
        updateBtn(); p.resolve(ok ? img : null); pump();
      };
      const to = setTimeout(() => { img.src = ''; fin(false); }, 15000);
      img.onload = () => fin(true); img.onerror = () => fin(false);
      img.src = p.url;
    }
  }
  function getImg(url, job, cx, cz) {
    let pr = imgCache.get(url);
    if (pr) { imgCache.delete(url); imgCache.set(url, pr); // LRU touch
      const p = pending.find(q => q.url === url); if (p) p.waiters.add(job);
      return pr; }
    let p; pr = new Promise(res => { p = { url, cx, cz, resolve: res, waiters: new Set([job]) }; });
    pending.push(p); imgCache.set(url, pr);
    while (imgCache.size > CACHE) imgCache.delete(imgCache.keys().next().value);
    pump(); return pr;
  }

  // ---------- per core tile ----------
  async function build(key) {
    if (!on || jobs.has(key)) return;
    const [i, j] = key.split('_').map(Number);
    const job = { alive: true }; jobs.set(key, job);
    try {
      const x0 = i * TS, z0 = j * TS, x1 = x0 + TS, z1 = z0 + TS;
      const [la0, lo0] = ctx.toLatLon(x0, z0), [la1, lo1] = ctx.toLatLon(x1, z1); // NW, SE
      const [px0, py0] = merc(la0, lo0), [px1, py1] = merc(la1, lo1);
      const tx0 = Math.floor(px0 / 256), tx1 = Math.floor((px1 - 1e-6) / 256);
      const ty0 = Math.floor(py0 / 256), ty1 = Math.floor((py1 - 1e-6) / 256);
      const reqs = [];
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++)
        reqs.push(getImg(urlFor(tx, ty), job, x0 + TS / 2, z0 + TS / 2).then(img => [tx, ty, img]));
      const res = await Promise.all(reqs);
      if (!job.alive || !on) return;
      if (res.some(r => !r[2])) { jobs.delete(key); return; }  // any failure: keep normal ground
      const cv = document.createElement('canvas'); cv.width = cv.height = CS;
      const g = cv.getContext('2d');
      const sx = CS / (px1 - px0), sy = CS / (py1 - py0);
      g.filter = 'saturate(0.78) contrast(1.06) brightness(0.97)';
      for (const [tx, ty, img] of res)
        g.drawImage(img, (tx * 256 - px0) * sx, (ty * 256 - py0) * sy, 256 * sx + 0.5, 256 * sy + 0.5);
      g.filter = 'none';
      g.globalAlpha = 0.18; g.fillStyle = GROUND; g.fillRect(0, 0, CS, CS); g.globalAlpha = 1;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x0 + TS / 2, 0.01, z0 + TS / 2); mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      root.add(mesh); Object.assign(job, { mesh, tex, mat });
    } catch (e) { jobs.delete(key); }
  }
  function drop(key) {
    const job = jobs.get(key); if (!job) return;
    job.alive = false; jobs.delete(key);
    if (job.mesh) { root.remove(job.mesh); job.tex.dispose(); job.mat.dispose(); }
  }

  // ---------- grass tint ----------
  const grass = ctx.mat && ctx.mat.grass, grass0 = grass ? grass.color.clone() : null;
  const setGrass = s => { if (grass) { s ? grass.color.setRGB(0.86, 0.86, 0.78) : grass.color.copy(grass0); } };

  // ---------- attribution ----------
  const src = document.getElementById('src');
  let attrEl = null;
  const setAttr = s => {
    if (!src) return;
    if (s && !attrEl) { attrEl = document.createElement('div'); attrEl.id = 'srcSat'; attrEl.innerHTML = ATTR; src.appendChild(attrEl); }
    if (!s && attrEl) { attrEl.remove(); attrEl = null; }
  };

  // ---------- UI ----------
  const btn = document.createElement('button');
  btn.id = 'sat'; btn.textContent = "Sun'iy yo'ldosh";
  btn.title = "Yer yuzasiga Sentinel-2 sun'iy yo'ldosh tasvirini yoyish (10 m aniqlik)";
  function updateBtn() {
    if (on && okCount === 0 && failCount >= 6) btn.title = "Sun'iy yo'ldosh tasviri hozir mavjud emas (tarmoq xatosi)";
  }
  function setOn(s) {
    on = s; btn.classList.toggle('on', s); setGrass(s); setAttr(s);
    if (s) { for (const k of ctx.loaded.keys()) build(k); }
    else { for (const k of [...jobs.keys()]) drop(k); for (const p of pending.splice(0)) { p.resolve(null); imgCache.delete(p.url); } }
  }
  btn.addEventListener('click', () => { try { setOn(!on); } catch (e) { console.warn('sat', e); } });
  const before = document.getElementById('sh');
  if (before && before.parentNode === ctx.ui) ctx.ui.insertBefore(btn, before.nextSibling); else ctx.ui.appendChild(btn);

  // ---------- hooks ----------
  ctx.hooks.tileBuilt.push(tile => { if (on) build(tile.key); });
  ctx.hooks.tileDisposed.push(tile => drop(tile.key));
  ctx.hooks.frame.push(() => { root.visible = on && !ctx.gmode && ctx.tileRoot.visible; });
  ctx.sat = { setOn, get on() { return on; }, jobs };
}
