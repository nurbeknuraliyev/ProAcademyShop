// facades.js – realistic procedural facade textures for Yunusobod (Tashkent)
// Replaces map / emissiveMap of the 5 shared facade materials and adds normal + roughness/metalness maps.
// Texture atlas per style: 4 bays x 4 upper floors (top 2/3 of the atlas) + two ground-floor
// variants (residential entrance / shops) in the bottom third. A small shader patch picks the
// ground-floor strip for v<0.25 (first 3.1 m) and shuffles bays/floors per wall and per texture repeat
// (by whole bays/floors, so it stays seamless) to break visible repetition; lit windows at night
// are additionally thinned out per window with a hash.
export default async function (ctx) {
  try { build(ctx); } catch (e) { console.warn('facades', e); }
}

function build(ctx) {
  const THREE = ctx.THREE;
  const t0 = performance.now();

  // ---------- tiny utils ----------
  let s = 1;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const rr = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (r, g, b, a) => a === undefined ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
  const shade = (base, k) => rgb(base[0] * k, base[1] * k, base[2] * k);
  const hsl = (h, sat, l) => `hsl(${h},${sat}%,${l}%)`;

  // ---------- atlas with 4 parallel layers ----------
  function Atlas(W) {
    const H = W * 1.5, B = W / 4, lo = W > 512 ? 0.5 : 1;
    const mk = k => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d', { willReadFrequently: true }); g.scale(k, k); return [c, g]; };
    const [cc, gc] = mk(1), [ch, gh] = mk(1), [co, go] = mk(lo), [ce, ge] = mk(lo);
    const A = { W, H, B, cc, ch, co, ce, gc, gh, go, ge };
    gh.fillStyle = 'rgb(128,128,128)'; gh.fillRect(0, 0, W, H);
    go.fillStyle = rgb(255, 235, 0); go.fillRect(0, 0, W, H);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
    // cell: bx 0..3, row 0..3 upper floors (0 = lowest), 'A' ground residential, 'B' ground shops
    A.cell = (bx, row) => {
      const top = row === 'A' ? 5 * B : row === 'B' ? 4 * B : (3 - row) * B, x0 = bx * B, sx = B / 3.6, sy = B / 3.1;
      const C = { bx, row, sx, sy };
      C.px = x => x0 + x * sx; C.py = y => top + B - y * sy;
      // R: rect in metres (x,y = bottom-left inside cell, y up)
      C.R = (x, y, w, h, p) => {
        const X = x0 + x * sx, Y = top + B - (y + h) * sy, Wd = w * sx, Hd = h * sy;
        const draw = (g, st, alpha) => {
          g.globalAlpha = alpha === undefined ? 1 : alpha;
          g.fillStyle = typeof st === 'function' ? st(g, X, Y, Wd, Hd) : st;
          if (p.shape === 'ell') { g.beginPath(); g.ellipse(X + Wd / 2, Y + Hd / 2, Wd / 2, Hd / 2, p.rot || 0, 0, 7); g.fill(); }
          else g.fillRect(X, Y, Wd, Hd);
          g.globalAlpha = 1;
        };
        if (p.c !== undefined) draw(gc, p.c, p.a);
        if (p.h !== undefined) draw(gh, `rgb(${p.h},${p.h},${p.h})`, p.ha);
        if (p.o !== undefined) draw(go, rgb(255, p.o[0] * 255, p.o[1] * 255), p.oa);
        if (p.e !== undefined) draw(ge, p.e, p.ea);
      };
      return C;
    };
    A.cells = rows => { const out = []; for (const r of rows) for (let b = 0; b < 4; b++) out.push(A.cell(b, r)); return out; };
    return A;
  }

  // base wall: neutral, near white, with subtle blotches / grime / grain
  function wallBase(A, base, grain, blotch) {
    const { gc, W, H } = A;
    gc.fillStyle = rgb(...base); gc.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H, r = rr(20, 110) * W / 1024, d = rnd() < .6;
      const gr = gc.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, d ? `rgba(70,62,52,${blotch * rnd()})` : `rgba(255,255,250,${blotch * rnd()})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      gc.fillStyle = gr; gc.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const id = gc.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * grain; d[i] += n; d[i + 1] += n; d[i + 2] += n * .95; }
    gc.putImageData(id, 0, 0);
  }

  // ---------- common elements ----------
  const FRAMES = {
    pvc: { c: '#ecebe7', o: [.45, 0] },
    pvc2: { c: '#f4f3f0', o: [.4, 0] },
    woodw: { c: '#d9d5ca', o: [.7, 0] },       // old painted wood
    woodb: { c: '#6b4b33', o: [.7, 0] },       // brown wood / laminated
    alu: { c: '#8e9396', o: [.35, .7] },
    bronze: { c: '#5c4733', o: [.35, .6] },
    dark: { c: '#3a3d40', o: [.4, .5] },
  };
  const CUR = ['#d9cdb8', '#b9a587', '#8e6f5a', '#7d8a72', '#a35e4f', '#c9b28a', '#6f7d8f', '#d8d2c4', '#9a8c74'];
  function litColor() {
    const r = rnd();
    if (r < .62) return hsl(rr(28, 42), rr(55, 85), rr(52, 70)); // warm incandescent / warm LED
    if (r < .9) return hsl(rr(40, 55), rr(10, 30), rr(68, 82));  // cool white LED
    return hsl(rr(200, 225), rr(25, 45), rr(38, 52));             // TV glow
  }
  // single glazed pane with interior / curtains / reflection
  function pane(C, x, y, w, h, o) {
    const t = o.tint || 0, k = o.dark || 1;
    const top = [86 + t, 96 + t, 104 + t].map(v => v * k), bot = [30, 35, 40].map(v => v * k);
    C.R(x, y, w, h, { c: (g, X, Y, Wd, Hd) => { const gr = g.createLinearGradient(X, Y, X + Wd * .35, Y + Hd); gr.addColorStop(0, rgb(...top)); gr.addColorStop(.55, rgb(...bot.map((v, i) => (v + top[i]) / 2))); gr.addColorStop(1, rgb(...bot)); return gr; }, h: 58, o: o.ro || [.07, .25] });
    const cur = o.cur === undefined ? Math.floor(rnd() * 6) : o.cur;
    const lit = o.lit, L = lit ? (o.lc || litColor()) : null;
    if (lit) C.R(x, y, w, h, { e: L });
    if (cur === 1) { // tulle / sheer
      C.R(x, y, w, h, { c: '#dedad0', a: rr(.35, .55) });
      for (let fx = x; fx < x + w; fx += rr(.07, .14)) C.R(fx, y, .03, h, { c: '#ffffff', a: .18, e: lit ? '#000' : undefined, ea: .25 });
    } else if (cur === 2 || cur === 5) { // side curtains + sheer
      const cc = pick(CUR), sw = w * rr(.18, .35);
      C.R(x, y, w, h, { c: '#d8d4ca', a: .25 });
      C.R(x, y, sw, h, { c: cc, a: .85, e: lit ? '#000' : undefined, ea: .6 });
      C.R(x + w - sw * rr(.7, 1.1), y, sw, h, { c: cc, a: .85, e: lit ? '#000' : undefined, ea: .6 });
    } else if (cur === 3) { // blinds
      const bc = pick(['#e7e3da', '#cfc6b4', '#b9c0c6']); const bh = h * rr(.3, 1);
      for (let fy = y + h - bh; fy < y + h; fy += .06) C.R(x, fy, w, .035, { c: bc, a: .75, e: lit ? '#000' : undefined, ea: .35 });
    } else if (cur === 4) { // heavy closed curtain
      const cc = pick(CUR); C.R(x, y, w, h, { c: cc, a: .8 });
      for (let fx = x; fx < x + w; fx += .1) C.R(fx, y, .04, h, { c: '#000', a: .12 });
      if (lit) C.R(x, y, w, h, { e: '#000', ea: .55 });
    } else if (cur === 0 && !lit) { // dark interior: hint of furniture / ceiling
      C.R(x, y + h * .75, w, h * .25, { c: '#000', a: .15 });
    }
    // sky reflection streak
    if (rnd() < .5) { const rx = x + rnd() * w * .6; C.R(rx, y, w * rr(.08, .25), h, { c: '#c9d3da', a: rr(.05, .14) }); }
  }
  // window with reveal, frame, leaves, sill
  function win(C, x, y, w, h, o = {}) {
    const F = FRAMES[o.frame || pick(['pvc', 'pvc', 'pvc', 'pvc2', 'woodw', 'woodb', 'woodw'])];
    const ft = o.ft || .065;
    // reveal (recess)
    C.R(x - .06, y - .03, w + .12, h + .09, { c: o.reveal || '#a9a69f', h: 70, o: [.92, 0] });
    C.R(x - .06, y + h - .02, w + .12, .08, { c: '#77746e', h: 66 });            // shadow under lintel
    C.R(x - .06, y - .03, .05, h + .09, { c: '#8d8a84', h: 66 });                  // side shadow
    C.R(x, y, w, h, { c: F.c, h: 92, o: F.o });
    const n = o.leaves || (w > 1.3 ? 2 : w > .8 ? 2 : 1);
    const lit = o.lit === undefined ? false : o.lit, lc = lit ? litColor() : null;
    const cur = o.cur === undefined ? (rnd() < .12 ? 0 : 1 + Math.floor(rnd() * 5)) : o.cur;
    const tint = rr(-12, 12);
    const isWood = (o.frame || '').startsWith('wood') || F === FRAMES.woodw || F === FRAMES.woodb;
    const lw = (w - ft * (n + 1)) / n;
    for (let i = 0; i < n; i++) {
      const lx = x + ft + i * (lw + ft);
      if (isWood && h > 1) { // fortochka + transom
        const th = h * .27;
        pane(C, lx, y + ft, lw, h - 2 * ft - th - ft, { lit, lc, cur, tint });
        pane(C, lx, y + h - ft - th, lw, th, { lit, lc, cur: cur === 4 ? 4 : 0, tint });
      } else pane(C, lx, y + ft, lw, h - 2 * ft, { lit, lc, cur, tint });
    }
    // sash shading lines
    C.R(x, y + h - ft, w, .02, { c: '#000', a: .12 });
    // sill
    if (!o.nosill) { C.R(x - .07, y - .07, w + .14, .06, { c: o.sillc || '#c9cbca', h: 185, o: [.4, .55] }); C.R(x - .07, y - .11, w + .14, .04, { c: '#000', a: .12 }); }
    if (o.grille) grille(C, x - .02, y - .02, w + .04, h + .04, o.grille);
    if (o.stain) C.R(x + rr(0, w * .7), y - .7, rr(.05, .3), .62, { c: '#3a3530', a: rr(.04, .1) });
  }
  function grille(C, x, y, w, h, col) {
    const c = col === true ? pick(['#2c2b2a', '#2c2b2a', '#e6e4de', '#3c4b3f', '#5a2f24']) : col;
    const n = Math.round(w / .13);
    for (let i = 0; i <= n; i++) C.R(x + i * w / n - .012, y, .024, h, { c, h: 160, o: [.6, .3], e: '#000', ea: .8 });
    for (const f of [.02, .5, .97]) C.R(x, y + h * f - .015, w, .03, { c, h: 160, o: [.6, .3], e: '#000', ea: .8 });
    if (rnd() < .6) { // decorative arcs
      for (let i = 0; i < n; i += 2) C.R(x + (i + .5) * w / n - .05, y + h * .72, .1, .1, { c, h: 160, shape: 'ell' });
    }
  }
  function acUnit(C, x, y) {
    C.R(x + .03, y - .05, .78, .55, { c: '#000', a: .18 });
    C.R(x, y, .78, .55, { c: pick(['#e9e9e5', '#dcdcd6', '#f2f2ee']), h: 238, o: [.5, .05] });
    for (let i = 0; i < 7; i++) C.R(x + .05, y + .06 + i * .065, .5, .018, { c: '#9a9a96', h: 205 });
    C.R(x + .58, y + .08, .16, .4, { c: '#5a5a58', h: 215, shape: 'ell' });
    C.R(x + .1, y - .85, .02, .85, { c: '#555', a: .6 }); // drain hose
    C.R(x + .05, y - 1.2, .25, 1.1, { c: '#2c2722', a: .07 });
  }
  function dish(C, x, y, r) {
    C.R(x - r, y - r * .9, 2 * r, 1.8 * r, { c: '#000', a: .15, shape: 'ell' });
    C.R(x - r, y - r, 2 * r, 2 * r, { c: pick(['#d9d9d6', '#cfd2d4', '#bfbfbb', '#3c3c3c']), h: 245, o: [.45, .3], shape: 'ell', rot: .3 });
    C.R(x - .02, y - r * 1.5, .04, r * 1.2, { c: '#555', h: 230 });
    C.R(x - r * .2, y - r * .2, r * .4, r * .4, { c: '#888', h: 250, shape: 'ell' });
  }
  function gasPipe(C, y) {
    C.R(0, y - .04, 3.6, .04, { c: '#000', a: .15 });
    C.R(0, y, 3.6, .075, { c: '#d6a51e', h: 240, o: [.45, .3] });
    C.R(0, y + .055, 3.6, .015, { c: '#f3d36a', a: .6 });
    for (const bx of [.9, 2.7]) C.R(bx, y - .1, .04, .14, { c: '#7d6a3a', h: 235 });
  }
  function laundry(C, x0, x1, y) {
    C.R(x0, y, x1 - x0, .012, { c: '#555', a: .6 });
    for (let x = x0 + rr(0, .2); x < x1 - .25; x += rr(.25, .5)) {
      const w = rr(.18, .4), h = rr(.25, .6);
      C.R(x, y - h, w, h, { c: pick(['#e8e6e0', '#d2d6dc', '#8a9bb5', '#b55a54', '#e2c768', '#6e8f6a', '#efefef', '#c79db2']), h: 175, o: [.95, 0] });
    }
  }
  function corrugated(C, x, y, w, h, col) {
    C.R(x, y, w, h, { c: col, h: 205, o: [.5, .45] });
    for (let fx = x; fx < x + w; fx += .1) { C.R(fx, y, .035, h, { c: '#000', a: .12, h: 190 }); C.R(fx + .05, y, .02, h, { c: '#fff', a: .1 }); }
  }

  // ---------- STYLE 1: Soviet panel block (Yunusobod 4/5/9 storey) ----------
  function balcony(C, lit) {
    const v = rnd();
    const slabC = '#cac7c0';
    // back wall seen through: shadowed
    const enclosed = v > .3;
    // slab edge (front of the balcony slab)
    C.R(.2, 0, 3.2, .17, { c: slabC, h: 225, o: [.9, 0] });
    C.R(.2, 0, 3.2, .03, { c: '#000', a: .25 });
    if (!enclosed) {
      C.R(.28, .17, 3.04, 2.93, { c: '#4a4641', h: 105 });
      C.R(.28, 2.75, 3.04, .35, { c: '#2b2926', h: 100 });           // shadow under slab above
      // balcony door + window on back wall
      win(C, .55, .2, .8, 2.15, { lit, cur: 1 + (rnd() * 4 | 0), nosill: true, reveal: '#3e3b37' });
      win(C, 1.6, 1.0, 1.45, 1.35, { lit, nosill: true, reveal: '#3e3b37' });
      if (rnd() < .6) laundry(C, .4, 3.2, rr(2.2, 2.5));
      if (v < .15) { // concrete parapet panel with ribs
        C.R(.2, .17, 3.2, 1.0, { c: '#d3d0c9', h: 215, o: [.9, 0] });
        for (let x = .35; x < 3.3; x += .3) C.R(x, .2, .04, .95, { c: '#000', a: .08, h: 200 });
      } else { // metal railing with sheet
        const rc = pick(['#3b3a38', '#e3e1db', '#4a5a4e', '#7a3b2c']);
        C.R(.2, 1.08, 3.2, .06, { c: rc, h: 220, o: [.5, .4] });
        for (let x = .25; x < 3.38; x += .12) C.R(x, .17, .025, .95, { c: rc, h: 210, o: [.5, .4] });
        if (rnd() < .5) corrugated(C, .2, .17, 3.2, .9, pick(['#8f4a3e', '#4d6a8c', '#b9a27a', '#d8d8d4', '#7b8a6e', '#c9c0b0']));
      }
      if (rnd() < .3) dish(C, rr(.7, 2.9), rr(1.5, 1.9), .3);
    } else {
      // lower part: original parapet panel, painted sheet or siding
      const lowT = rnd();
      if (lowT < .4) { C.R(.2, .17, 3.2, 1.0, { c: '#d6d3cc', h: 218, o: [.9, 0] }); for (let x = .35; x < 3.3; x += .3) C.R(x, .2, .04, .95, { c: '#000', a: .07 }); }
      else if (lowT < .75) corrugated(C, .2, .17, 3.2, 1.0, pick(['#8f4a3e', '#4d6a8c', '#b9a27a', '#d8d8d4', '#7b8a6e', '#c9c0b0', '#7d5a3c', '#e2ddd2']));
      else { C.R(.2, .17, 3.2, 1.0, { c: pick(['#eeeae2', '#e7e1d2', '#dfe3e3']), h: 218, o: [.6, 0] }); for (let y = .25; y < 1.15; y += .15) C.R(.2, y, 3.2, .015, { c: '#000', a: .1 }); }
      // glazing
      const fr = pick(['pvc', 'pvc', 'pvc', 'pvc2', 'woodw', 'woodb', 'alu', 'bronze']);
      const F = FRAMES[fr], n = 4 + (rnd() * 2 | 0), gy0 = 1.17, gh = 1.85;
      C.R(.2, gy0, 3.2, gh, { c: F.c, h: 222, o: F.o });
      const fw = .07, pw = (3.2 - fw * (n + 1)) / n, cur = rnd() < .3 ? 0 : 1 + (rnd() * 5 | 0), tint = rr(-10, 10);
      const dark = fr === 'bronze' ? .75 : 1;
      const transom = rnd() < .5 ? rr(.35, .5) : 0;
      const llc = lit ? litColor() : null;
      for (let i = 0; i < n; i++) {
        const px = .2 + fw + i * (pw + fw);
        const mixedCur = rnd() < .5 ? cur : 1 + (rnd() * 5 | 0);
        if (transom) { pane(C, px, gy0 + fw, pw, gh - 3 * fw - transom, { lit, lc: llc, cur: mixedCur, tint, dark, ro: [.07, .3] }); pane(C, px, gy0 + gh - fw - transom, pw, transom, { lit, lc: llc, cur: 0, tint, dark }); }
        else pane(C, px, gy0 + fw, pw, gh - 2 * fw, { lit, lc: llc, cur: mixedCur, tint, dark, ro: [.07, .3] });
      }
      if (lit) C.R(.2, gy0, 3.2, gh, { e: '#000', ea: .3 });
      // roof cap / gap under the slab above
      C.R(.2, gy0 + gh, 3.2, .06, { c: '#3a3733', h: 190 });
      // returns (side faces) -> darker edges
      C.R(.2, .17, .06, 2.9, { c: '#000', a: .12 }); C.R(3.34, .17, .06, 2.9, { c: '#fff', a: .1 });
      if (rnd() < .22) dish(C, rr(.6, 3.0), rr(.45, .8), .28);
      if (rnd() < .25) acUnit(C, rr(.4, 2.3), .35);
    }
  }
  function panelWall(A) {
    wallBase(A, [238, 236, 231], 14, .08);
    const { B } = A;
    // per-panel tone, joints (dark sealant) and edge bevels; every cell = one panel (3.6 x 3.1)
    for (const r of [0, 1, 2, 3, 'A', 'B']) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r);
      C.R(0, 0, 3.6, 3.1, { c: rnd() < .5 ? '#000' : '#fff', a: rr(.0, .05) });
      // vertical streak (rain run-off)
      for (let i = 0; i < 2; i++) C.R(rr(0, 3.4), rr(0, 1), rr(.05, .25), rr(1, 2.1), { c: '#4a4338', a: rr(.02, .06) });
      // joints
      C.R(0, 0, 3.6, .035, { c: '#55524d', h: 95, o: [.8, 0] }); C.R(0, .035, 3.6, .02, { c: '#fff', a: .25, h: 140 });
      C.R(0, 0, .035, 3.1, { c: '#5c5954', h: 95, o: [.8, 0] }); C.R(.035, 0, .02, 3.1, { c: '#fff', a: .2, h: 140 });
      // mastic patches on joints (repairs)
      if (rnd() < .3) C.R(-.03, rr(0, 2.5), .1, rr(.3, 1), { c: '#3d3b38', a: .7, h: 110 });
    }
  }
  function makePanel() {
    s = 4242; const A = Atlas(1024);
    panelWall(A);
    const colType = ['win', 'bal', 'kit', 'bal'];
    for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r), lit = rnd() < .62;
      if (colType[b] === 'bal') { balcony(C, lit); continue; }
      const w = colType[b] === 'win' ? 1.5 : 1.2;
      win(C, (3.6 - w) / 2 + (colType[b] === 'kit' ? -.3 : 0), .85, w, 1.45, { lit, stain: rnd() < .5 });
      if (rnd() < .3) acUnit(C, colType[b] === 'kit' ? 2.55 : (rnd() < .5 ? .08 : 2.75), rr(1.0, 1.6));
    }
    // ground A: entrance (podyezd) + grilled windows + gas pipe
    for (let b = 0; b < 4; b++) {
      const C = A.cell(b, 'A');
      C.R(0, 0, 3.6, .8, { c: '#a8a39a', h: 150, o: [.95, 0] });
      for (let x = 0; x < 3.6; x += .6) C.R(x, 0, .02, .8, { c: '#000', a: .1 });
      C.R(0, .8, 3.6, .04, { c: '#000', a: .2 });
      if (b === 0) {
        C.R(.6, 0, 2.4, .16, { c: '#bdbab4', h: 175 }); C.R(.75, .16, 2.1, .14, { c: '#c4c1bb', h: 185 });
        C.R(1.15, .3, 1.15, 2.0, { c: '#2f2a26', h: 60 });
        C.R(1.2, .3, 1.05, 1.95, { c: pick(['#4b3a2d', '#3d4a3e', '#5b2d26', '#3b3b3d']), h: 80, o: [.45, .55] });
        for (const yy of [.6, 1.25, 1.85]) C.R(1.3, .3 + yy, .85, .02, { c: '#000', a: .3 });
        C.R(2.05, 1.2, .08, .15, { c: '#999', h: 120 });
        C.R(2.42, 1.3, .14, .22, { c: '#888', h: 140 });                      // intercom
        C.R(.85, 2.4, 1.9, .2, { c: '#c8c5be', h: 245, o: [.9, 0] });            // canopy slab
        C.R(.9, 2.22, 1.8, .18, { c: '#000', a: .35 });
        C.R(1.62, 2.62, .22, .14, { c: '#f0e7cf', h: 200, e: '#ffd9a0' });        // lamp
        win(C, 1.25, 2.8, .95, .3, { nosill: true, lit: false, cur: 0 });          // stair window (half-level)
      } else {
        win(C, .9 + (b === 2 ? -.2 : 0), 1.25, b === 2 ? 1.2 : 1.5, 1.4, { lit: rnd() < .4, grille: rnd() < .8 ? true : null });
        if (rnd() < .4) C.R(rr(.3, 3), .82, .25, .12, { c: '#222', h: 90 }); // basement vent
      }
      gasPipe(C, 2.95);
    }
    // ground B: shops built into the ground floor
    const signs = ['#8c1f1f', '#1f5f3a', '#1d3f73', '#e8e6e0', '#b85c1a', '#5d2a6b', '#1e6a72'];
    const shopSpan = [[0, 2], [2, 4]];
    for (const [a, e] of shopSpan) {
      const sc = pick(signs), lc = rnd() < .6 ? hsl(rr(32, 42), 55, 52) : hsl(45, 12, 60), door = a + (rnd() * (e - a) | 0);
      for (let b = a; b < e; b++) {
        const C = A.cell(b, 'B');
        C.R(0, 0, 3.6, .45, { c: '#8e8a84', h: 155 });
        C.R(0, .45, 3.6, 2.1, { c: '#3a3d40', h: 95, o: [.4, .5] });
        if (b === door) {
          C.R(.9, 0, 1.8, .12, { c: '#bbb', h: 170 });
          pane(C, .25, .6, .55, 1.85, { lit: true, lc, cur: 0 }); pane(C, 2.8, .6, .55, 1.85, { lit: true, lc, cur: 0 });
          C.R(1.0, .12, 1.6, 2.3, { c: '#2c2f31', h: 85, o: [.4, .5] });
          pane(C, 1.07, .15, .7, 2.2, { lit: true, lc, cur: 0 }); pane(C, 1.83, .15, .7, 2.2, { lit: true, lc, cur: 0 });
          C.R(1.74, 1.0, .12, .03, { c: '#ccc', h: 200 });
        } else {
          for (let i = 0; i < 2; i++) {
            pane(C, .1 + i * 1.75, .52, 1.65, 1.95, { lit: true, lc, cur: 0, tint: 15 });
            // goods / shelves seen through
            for (let k = 0; k < 4; k++) C.R(.15 + i * 1.75, .6 + k * .42, 1.55, .3, { c: pick(['#c9b48c', '#9fb3c1', '#b56a5a', '#e1dccf', '#7f9b6e']), a: .25, e: '#000', ea: .25 });
          }
          if (rnd() < .3) { C.R(.1, .52, 3.4, 1.95, { c: '#9ea2a3', a: .85, h: 120, o: [.5, .6], e: '#000', ea: .9 }); for (let y = .55; y < 2.45; y += .08) C.R(.1, y, 3.4, .02, { c: '#000', a: .2 }); } // roller shutter
        }
        // sign band
        C.R(0, 2.55, 3.6, .5, { c: sc, h: 215, o: [.35, .1], e: sc, ea: .55 });
        C.R(0, 2.55, 3.6, .03, { c: '#000', a: .3 });
        if (b === a) for (let k = 0, x = .4; k < 6; k++, x += rr(.35, .7)) C.R(x, 2.66, rr(.2, .45), .26, { c: sc === '#e8e6e0' ? '#9b1c1c' : '#f7f3e6', h: 225, e: sc === '#e8e6e0' ? '#e03a2a' : '#fff6dc' });
        if (b === a) C.R(.1, 2.2, .3, .3, { c: pick(['#2a7a3b', '#c41f1f']), h: 230, e: '#4fe07a', ea: .7 });
      }
    }
    return A;
  }

  // ---------- STYLE 0: Soviet-era public building, light stone, tall windows ----------
  function makeStone() {
    s = 777; const A = Atlas(512);
    wallBase(A, [240, 238, 232], 12, .07);
    const all = [0, 1, 2, 3, 'A', 'B'];
    for (const r of all) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r);
      // stone slabs: 1.2 x 0.62 staggered
      for (let i = 0; i < 5; i++) {
        const y = i * .62, off = (i % 2) * .6;
        for (let x = -off; x < 3.6; x += 1.2) C.R(Math.max(0, x), y, Math.min(1.2, 3.6 - Math.max(0, x)), .62, { c: rnd() < .5 ? '#000' : '#fff', a: rr(0, .06) });
        C.R(0, y, 3.6, .015, { c: '#8f8a80', h: 108 });
        for (let x = -off; x < 3.6; x += 1.2) if (x > 0) C.R(x, y, .015, .62, { c: '#8f8a80', h: 108 });
      }
      // pilasters
      C.R(0, 0, .3, 3.1, { c: '#f5f3ee', h: 165, o: [.85, 0] }); C.R(.3, 0, .03, 3.1, { c: '#000', a: .12 });
      C.R(3.3, 0, .3, 3.1, { c: '#f5f3ee', h: 165, o: [.85, 0] }); C.R(3.27, 0, .03, 3.1, { c: '#fff', a: .2 });
      // floor cornice band
      C.R(0, 0, 3.6, .14, { c: '#e9e6df', h: 175 }); C.R(0, -.0, 3.6, .03, { c: '#000', a: .15 });
    }
    for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r), lit = rnd() < .5;
      win(C, .85, .55, 1.9, 2.2, { lit, frame: pick(['woodw', 'woodw', 'pvc', 'woodb', 'alu']), leaves: rnd() < .5 ? 3 : 2, sillc: '#dedbd3', stain: rnd() < .4, reveal: '#bcb8af' });
      if (rnd() < .12) acUnit(C, rr(.9, 2), .2);
    }
    for (let b = 0; b < 4; b++) {
      const C = A.cell(b, 'A');
      C.R(0, 0, 3.6, .7, { c: '#8c8780', h: 160, o: [.6, 0] });
      if (b === 1 || b === 2) {
        C.R(0, 0, 3.6, .15, { c: '#cfccc5', h: 170 }); C.R(0, .15, 3.6, .15, { c: '#d6d3cc', h: 180 }); C.R(0, .3, 3.6, .12, { c: '#dcd9d2', h: 190 });
        C.R(.3, .42, 3.0, 2.3, { c: '#2d3033', h: 80, o: [.4, .5] });
        for (let i = 0; i < 3; i++) pane(C, .37 + i * .99, .48, .92, 2.18, { lit: true, lc: '#fff0d0', cur: 0 });
        C.R(0, 2.8, 3.6, .25, { c: '#dcd8cf', h: 245 }); C.R(0, 2.62, 3.6, .18, { c: '#000', a: .3 });
      } else win(C, .85, 1.0, 1.9, 1.7, { lit: rnd() < .5, grille: rnd() < .4 ? true : null, reveal: '#bcb8af' });
    }
    for (let b = 0; b < 4; b++) {
      const C = A.cell(b, 'B');
      C.R(0, 0, 3.6, .7, { c: '#8c8780', h: 160, o: [.6, 0] });
      win(C, .75, .85, 2.1, 1.95, { lit: rnd() < .55, frame: pick(['alu', 'pvc', 'woodw']), leaves: 3, reveal: '#bcb8af' });
    }
    return A;
  }

  // ---------- STYLE 2: modern office curtain wall ----------
  function makeGlass() {
    s = 99; const A = Atlas(1024);
    wallBase(A, [200, 204, 207], 6, .03);
    const vision = (C, x, y, w, h, lit, lc) => {
      const t = rnd() < .2 ? rr(-45, -25) : rr(-16, 16);
      C.R(x, y, w, h, { c: (g, X, Y, Wd, Hd) => { const gr = g.createLinearGradient(X, Y, X + Wd * .5, Y + Hd); gr.addColorStop(0, rgb(178 + t, 186 + t, 190 + t)); gr.addColorStop(.55, rgb(120 + t, 130 + t, 136 + t)); gr.addColorStop(1, rgb(92 + t, 100 + t, 106 + t)); return gr; }, h: 120, o: [.04, .3] });
      if (lit) C.R(x, y, w, h, { e: (g, X, Y, Wd, Hd) => { const gr = g.createLinearGradient(X, Y, X, Y + Hd); gr.addColorStop(0, lc); gr.addColorStop(.35, lc); gr.addColorStop(1, 'rgb(40,36,30)'); return gr; } });
      const it = rnd();
      if (it < .25) for (let fy = y + h * rr(.3, .8); fy < y + h; fy += .07) C.R(x, fy, w, .04, { c: '#e6e6e2', a: .35, e: lit ? '#000' : undefined, ea: .3 });
      else if (it < .5) C.R(x, y + h - .35, w, .35, { c: '#000', a: .2 });
      if (lit) C.R(x, y + h - .25, w, .08, { e: '#ffffff', ea: .9 }); // ceiling lights
      if (rnd() < .5) C.R(x + rr(0, w * .5), y, w * rr(.1, .4), h, { c: '#d8e2e8', a: rr(.05, .15) });
    };
    const cellCW = (C, lit, lobby) => {
      const lc = rnd() < .7 ? hsl(rr(40, 50), rr(10, 25), rr(50, 64)) : hsl(rr(30, 40), rr(40, 60), rr(45, 58));
      const sp = lobby ? 0 : .95;
      if (sp) { C.R(0, 0, 3.6, sp, { c: (g, X, Y, Wd, Hd) => { const gr = g.createLinearGradient(X, Y, X, Y + Hd); gr.addColorStop(0, '#5d676d'); gr.addColorStop(1, '#434b50'); return gr; }, h: 125, o: [.15, .35] }); }
      for (let i = 0; i < 3; i++) vision(C, i * 1.2, sp, 1.2, 3.1 - sp, lit && (lobby || rnd() < .9), lc);
      // mullions + transoms
      for (let i = 0; i <= 3; i++) C.R(i * 1.2 - .035, 0, .07, 3.1, { c: '#9aa1a6', h: 175, o: [.3, .85], e: '#000' });
      C.R(0, 0, 3.6, .06, { c: '#9aa1a6', h: 175, o: [.3, .85], e: '#000' }); if (sp) C.R(0, sp - .03, 3.6, .05, { c: '#8d949a', h: 165, o: [.3, .85], e: '#000' });
      for (let i = 0; i <= 3; i++) C.R(i * 1.2 + .035, 0, .02, 3.1, { c: '#000', a: .2 });
    };
    for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) cellCW(A.cell(b, r), rnd() < .6, false);
    for (const g of ['A', 'B']) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, g);
      cellCW(C, true, true);
      if (g === 'A' && b === 1) { // entrance with canopy and revolving-door hint
        C.R(.4, 0, 2.8, 2.5, { c: '#25292c', h: 80, o: [.2, .6] });
        pane(C, .5, .05, 1.25, 2.35, { lit: true, lc: '#fff2da', cur: 0 }); pane(C, 1.85, .05, 1.25, 2.35, { lit: true, lc: '#fff2da', cur: 0 });
        C.R(0, 2.65, 3.6, .25, { c: '#5f666b', h: 250, o: [.35, .8] }); C.R(0, 2.45, 3.6, .2, { c: '#000', a: .35 });
      }
      if (g === 'B') { C.R(0, 0, 3.6, .5, { c: '#4b4c4e', h: 150, o: [.3, .1] }); C.R(0, 2.6, 3.6, .5, { c: '#3d4145', h: 160, o: [.3, .6] }); }
    }
    return A;
  }

  // ---------- STYLE 3: private 1–2 storey houses (mahalla) ----------
  function makeHouse() {
    s = 31337; const A = Atlas(512);
    wallBase(A, [242, 239, 233], 26, .1);
    // stucco: coarse speckle
    { const { gc, gh, W, H } = A; for (let i = 0; i < 26000; i++) { const x = rnd() * W, y = rnd() * H, v = rnd(); gc.fillStyle = v < .5 ? 'rgba(90,80,70,.10)' : 'rgba(255,255,255,.12)'; gc.fillRect(x, y, 1.5, 1.5); gh.fillStyle = v < .5 ? 'rgba(100,100,100,.5)' : 'rgba(160,160,160,.5)'; gh.fillRect(x, y, 1.5, 1.5); } }
    const houseWin = (C, x, y, w, h, lit, gr) => {
      win(C, x, y, w, h, { lit, frame: pick(['pvc', 'pvc', 'woodb', 'woodw', 'woodb']), grille: gr ? true : null, reveal: '#b8b3a9', stain: rnd() < .3 });
      if (rnd() < .35) { C.R(x - .12, y + h + .04, w + .24, .14, { c: '#e9e6df', h: 200 }); C.R(x - .12, y + h, w + .24, .05, { c: '#000', a: .2 }); } // lintel moulding
    };
    for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r);
      if (b % 2 === 0 && rnd() < .8) houseWin(C, .9 + rr(-.3, .3), .9, rr(1.1, 1.5), 1.4, rnd() < .7, rnd() < .35);
      else if (rnd() < .15) C.R(rr(.5, 2.5), 0, .1, 3.1, { c: '#8f9396', h: 200, o: [.4, .6] });  // drain pipe
      if (rnd() < .08) acUnit(C, rr(.3, 2.6), rr(1.6, 2.2));
    }
    for (const g of ['A', 'B']) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, g);
      // plinth (stone / tile base)
      const pc = g === 'A' ? '#9a948b' : '#a7a196';
      C.R(0, 0, 3.6, .55, { c: pc, h: 160, o: [.9, 0] }); C.R(0, .55, 3.6, .04, { c: '#000', a: .2 });
      for (let x = rr(0, .4); x < 3.6; x += rr(.3, .5)) C.R(x, 0, .015, .55, { c: '#000', a: .12 });
      if (g === 'A') {
        if (b === 1 || b === 3) houseWin(C, .9 + rr(-.2, .2), 1.0, rr(1.1, 1.5), 1.4, rnd() < .7, rnd() < .7);
        if (b === 2 && rnd() < .5) { C.R(1.1, 0, 1.1, 2.15, { c: pick(['#5a3a24', '#3d4a3e', '#6b6e70']), h: 85, o: [.5, .4] }); C.R(1.0, 2.15, 1.3, .12, { c: '#ddd', h: 210 }); }
      } else {
        if (b === 0 || b === 3) houseWin(C, .8, 1.7, .9, .7, rnd() < .3, true); // small high windows (blank street wall)
      }
      gasPipe(C, 2.35);
      if (b === 2) C.R(.3, .55, .075, 1.8, { c: '#d6a51e', h: 240, o: [.45, .3] }); // gas riser
      if (b === 1 && g === 'A') { C.R(2.6, 1.3, .35, .45, { c: '#d8d6d0', h: 225 }); C.R(2.65, 1.4, .25, .2, { c: '#333', h: 220 }); } // gas meter
    }
    return A;
  }

  // ---------- STYLE 4: brick (yellow-ochre / brown via vertex colour) ----------
  function makeBrick() {
    s = 2024; const A = Atlas(512);
    const { gc, gh, W, H } = A;
    gc.fillStyle = '#efece6'; gc.fillRect(0, 0, W, H);
    // bricks drawn per row across the whole atlas so rows wrap seamlessly; 36 bricks/4 bays, 30 rows/floor
    const bw = W / 40, rows = 30, bh = A.B / rows;
    for (let y = 0, k = 0; y < H - .01; y += bh, k++) {
      const off = (k % 2) * bw / 2;
      for (let x = -off; x < W; x += bw) {
        const l = rr(.78, 1) * (rnd() < .07 ? .82 : 1);
        gc.fillStyle = rgb(225 * l, 214 * l, 200 * l); gc.fillRect(x + .6, y + .6, bw - 1.2, bh - 1.1);
        gh.fillStyle = 'rgb(140,140,140)'; gh.fillRect(x + .6, y + .6, bw - 1.2, bh - 1.1);
      }
    }
    const id = gc.getImageData(0, 0, W, H), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; } gc.putImageData(id, 0, 0);
    for (let i = 0; i < 120; i++) { const x = rnd() * W, y = rnd() * H, r = rr(20, 80); const gr = gc.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(60,50,40,${rnd() * .08})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); gc.fillStyle = gr; gc.fillRect(x - r, y - r, 2 * r, 2 * r); }
    const lintel = (C, x, y, w) => { C.R(x - .1, y, w + .2, .22, { c: '#e2ddd4', h: 150 }); for (let fx = x - .1; fx < x + w + .1; fx += .1) C.R(fx, y, .012, .22, { c: '#8a847a', h: 110 }); };
    for (let r = 0; r < 4; r++) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, r), lit = rnd() < .55;
      if (b === 2) { // small balcony with railing, sometimes enclosed
        C.R(.4, 0, 2.8, .15, { c: '#c9c6bf', h: 225 }); C.R(.4, 0, 2.8, .03, { c: '#000', a: .25 });
        if (rnd() < .5) {
          win(C, .7, .2, .8, 2.1, { lit, nosill: true }); win(C, 1.75, .9, 1.2, 1.4, { lit });
          const rc = pick(['#3b3a38', '#e3e1db', '#4a5a4e']);
          C.R(.4, 1.05, 2.8, .05, { c: rc, h: 220 });
          for (let x = .45; x < 3.18; x += .14) C.R(x, .15, .025, .9, { c: rc, h: 210, o: [.5, .4] });
          if (rnd() < .5) corrugated(C, .4, .15, 2.8, .85, pick(['#a33b2e', '#3a5f8f', '#b9a27a', '#d8d8d4']));
          if (rnd() < .5) laundry(C, .5, 3.1, 2.4);
        } else {
          corrugated(C, .4, .15, 2.8, .95, pick(['#a33b2e', '#3a5f8f', '#b9a27a', '#d8d8d4', '#7d5a3c']));
          C.R(.4, 1.1, 2.8, 1.75, { c: '#eeede9', h: 220, o: [.45, 0] });
          for (let i = 0; i < 4; i++) pane(C, .46 + i * .685, 1.16, .63, 1.63, { lit, ro: [.07, .3] });
        }
        lintel(C, .6, 2.85, 2.4);
        continue;
      }
      const w = b === 0 ? 1.5 : 1.2;
      win(C, (3.6 - w) / 2, .85, w, 1.45, { lit, stain: rnd() < .4, reveal: '#9c968d' });
      lintel(C, (3.6 - w) / 2, 2.32, w);
      if (rnd() < .25) acUnit(C, b === 3 ? .1 : 2.7, rr(1.0, 1.5));
    }
    for (const g of ['A', 'B']) for (let b = 0; b < 4; b++) {
      const C = A.cell(b, g);
      C.R(0, 0, 3.6, .7, { c: '#a49e95', h: 150, o: [.95, 0] }); C.R(0, .7, 3.6, .04, { c: '#000', a: .2 });
      if (g === 'A' && b === 1) {
        C.R(.6, 0, 2.4, .15, { c: '#bdbab4', h: 175 });
        C.R(1.2, .15, 1.15, 2.05, { c: pick(['#4b3a2d', '#3d4a3e', '#3b3b3d']), h: 80, o: [.45, .55] });
        C.R(.85, 2.35, 1.9, .18, { c: '#c8c5be', h: 245 }); C.R(.9, 2.17, 1.8, .18, { c: '#000', a: .35 });
        C.R(1.65, 2.55, .2, .13, { c: '#f0e7cf', h: 200, e: '#ffd9a0' });
      } else {
        const w = g === 'B' ? 2.4 : 1.4;
        win(C, (3.6 - w) / 2, 1.05, w, 1.45, { lit: rnd() < (g === 'B' ? .8 : .4), grille: g === 'A' && rnd() < .7 ? true : null, frame: g === 'B' ? 'dark' : undefined, leaves: g === 'B' ? 3 : 2, reveal: '#9c968d' });
        lintel(C, (3.6 - w) / 2, 2.52, w);
      }
      gasPipe(C, 2.9);
    }
    return A;
  }

  // ---------- height -> normal map ----------
  function normalCanvas(A, strength) {
    const { ch, W, H } = A;
    const src = ch.getContext('2d').getImageData(0, 0, W, H).data;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const og = out.getContext('2d'), id = og.createImageData(W, H), d = id.data;
    const h = (x, y) => src[((clamp(y, 0, H - 1)) * W + ((x + W) % W)) * 4] / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
      const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
      let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * W + x) * 4; d[i] = (nx * .5 + .5) * 255; d[i + 1] = (ny * .5 + .5) * 255; d[i + 2] = (nz * .5 + .5) * 255; d[i + 3] = 255;
    }
    og.putImageData(id, 0, 0); return out;
  }
  const texOf = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
    t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    return t;
  };

  // ---------- shader patch ----------
  // per style: [shop probability of a wall's ground floor, fraction of lit windows kept at night]
  const STY = [
    { make: makeStone, shop: .25, keep: .75, ns: 3.0, rough: 1, env: .6 },
    { make: makePanel, shop: .3, keep: .62, ns: 3.5, rough: 1, env: .7 },
    { make: makeGlass, shop: .5, keep: .5, ns: 2.0, rough: 1, env: 1.25 },
    { make: makeHouse, shop: .12, keep: .85, ns: 3.0, rough: 1, env: .5 },
    { make: makeBrick, shop: .25, keep: .65, ns: 3.0, rough: 1, env: .55 },
  ];
  const patch = (m, st, idx) => {
    m.onBeforeCompile = sh => {
      sh.uniforms.facShop = { value: st.shop }; sh.uniforms.facKeep = { value: st.keep };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nflat varying float vFacK;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec2 nn = normal.xz; float ln = length(nn); nn = ln > 1e-4 ? nn / ln : vec2(1.0, 0.0);
            float dd = dot(position.xz, nn);
            float an = floor(atan(nn.y, nn.x) * 1.9099 + 0.5);
            float ck = 0.0;
            #ifdef USE_COLOR
              vec3 qc = floor(color.rgb * 31.0 + 0.5);
              ck = qc.r * 0.731 + qc.g * 0.317 + qc.b * 0.153;
            #endif
            vFacK = floor(fract(sin(floor(dd * 0.25 + 0.5) * 12.9898 + an * 78.233 + ck) * 43758.5453) * 997.0); }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          flat varying float vFacK;
          uniform float facShop; uniform float facKeep;
          vec2 facUv; vec2 facDx; vec2 facDy; float facLit;
          float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace('#include <map_fragment>', `
          {
            vec2 cu = vMapUv;
            float key = vFacK * 0.1173;
            vec2 cell = floor(cu);
            float su = floor(fh(vec2(cell.x * 1.31 + 0.7, key)) * 4.0) * 0.25;
            float sv = floor(fh(cell + vec2(key * 0.37, 5.3)) * 4.0) * 0.25;
            float fu = fract(cu.x + su);
            float shopWall = step(fh(vec2(key, 9.1)), facShop);
            float shop = step(fh(vec2(cell.x + 3.7, key * 1.7)), mix(0.08, 0.85, shopWall));
            float g = step(cu.y, 0.25);
            float avG = clamp(cu.y, 0.002, 0.248) * (2.0 / 3.0) + shop / 6.0;
            float avU = 1.0 / 3.0 + clamp(fract(cu.y + sv), 0.002, 0.998) * (2.0 / 3.0);
            facUv = vec2(fu, mix(avU, avG, g));
            facDx = dFdx(cu) * vec2(1.0, 2.0 / 3.0); facDy = dFdy(cu) * vec2(1.0, 2.0 / 3.0);
            vec2 wid = floor(cu * 4.0);
            float keep = facKeep * (0.55 + 0.9 * fh(vec2(key, 2.3)));
            facLit = step(fh(wid + vec2(key * 3.1, key * 0.7)), mix(keep, 0.8, g));
            vec4 sampledDiffuseColor = textureGrad(map, facUv, facDx, facDy);
            diffuseColor *= sampledDiffuseColor;
          }`)
        .replace('#include <roughnessmap_fragment>', `
          vec4 facOrm = textureGrad(roughnessMap, facUv, facDx, facDy);
          float roughnessFactor = roughness * facOrm.g;`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * facOrm.b;')
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = textureGrad(normalMap, facUv, facDx, facDy).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= textureGrad(emissiveMap, facUv, facDx, facDy).rgb * facLit;');
    };
    m.customProgramCacheKey = () => 'facades-v2-' + idx;
  };

  const built = [];
  ctx.facMats.forEach((m, i) => {
    try {
      const st = STY[i]; if (!st) return;
      const A = st.make();
      const old = [m.map, m.emissiveMap];
      m.map = texOf(A.cc, true);
      m.emissiveMap = texOf(A.ce, true);
      m.normalMap = texOf(normalCanvas(A, st.ns), false);
      const orm = texOf(A.co, false);
      m.roughnessMap = orm; m.metalnessMap = orm;
      m.roughness = 1; m.metalness = 1;
      m.normalScale = new THREE.Vector2(1, 1);
      m.envMapIntensity = st.env;
      m.color.set(0xffffff);
      patch(m, st, i);
      m.needsUpdate = true;
      for (const t of old) if (t && t.dispose) t.dispose();
      built.push(i);
    } catch (e) { console.warn('facades style ' + i, e); }
  });
  ctx.facadesInfo = { built, ms: Math.round(performance.now() - t0) };
  console.log('FAC built', built.join(','), ctx.facadesInfo.ms + 'ms');
}
