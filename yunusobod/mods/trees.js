// trees.js — realistic street trees for the Yunusobod 3D model.
// Replaces the core tree prototypes (ctx.tree.*) before tiles stream:
//  * crown  = leaf-cluster cards (procedural alpha leaf atlas, outward-bent normals) around
//             lumpy opaque inner leaf masses -> reads leafy from street level and from the air
//  * trunk  = tapered, slightly bent trunk with primary/secondary branches and bark texture
//  * LOD    = per tile a cheap opaque crown (shares the core's instance buffers) is shown
//             instead of the card crown when the tile is far from the camera
//  * variety= per tree (hash of position): plane tree (chinor, large), elm (default),
//             Lombardy-type poplar (terek, tall & narrow, own geometry), mulberry/fruit (small)
export default async function (ctx) {
  const THREE = ctx.THREE;
  try {
    // ---------------------------------------------------------------- utils
    let s0 = 12345;
    const R = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
    const seed = v => { s0 = v | 0 || 1; };
    const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

    // ---------------------------------------------------------------- leaf atlas
    // left half  (u 0..0.5): one leaf cluster with alpha (twig + ~45 lobed leaves)
    // right half (u 0.5..1): dense opaque foliage for inner masses / far LOD
    const AW = 512, AH = 256;
    const leafCan = mkCanvas(AW, AH), g = leafCan.getContext('2d');
    function leafPath(x, y, size, ang, lobes) {
      g.save(); g.translate(x, y); g.rotate(ang); g.beginPath();
      const N = 28;
      for (let i = 0; i <= N; i++) {
        const t = i / N * Math.PI * 2;
        let r = size * (lobes ? (0.62 + 0.38 * Math.pow(Math.abs(Math.cos(t * 2.5)), 0.7)) : 1);
        const px = Math.cos(t) * r * (lobes ? 1 : 0.55), py = Math.sin(t) * r * (lobes ? 0.95 : 1);
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.closePath(); g.restore();
    }
    function drawLeaf(x, y, size, ang, lum, lobes) {
      const hue = 66 + R() * 28, sat = 22 + R() * 20;
      leafPath(x, y, size, ang, lobes);
      g.fillStyle = hsl(hue, sat, lum); g.fill();
      // light / shadow halves for a little relief
      g.save(); g.clip();
      g.fillStyle = hsl(hue, sat, lum + 12, 0.35);
      g.beginPath(); g.arc(x - size * 0.35, y - size * 0.35, size * 0.8, 0, 7); g.fill();
      g.strokeStyle = hsl(hue, sat - 10, lum - 14, 0.5); g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang - 1.57) * size, y + Math.sin(ang - 1.57) * size); g.stroke();
      g.restore();
    }
    seed(4242);
    // cluster card
    {
      const cx = 128, cy = 128;
      g.strokeStyle = 'rgba(70,62,40,0.55)'; g.lineWidth = 1.2; g.lineCap = 'round';
      const twigs = [];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + R() * 0.6, L = 45 + R() * 40;
        g.beginPath(); g.moveTo(cx, cy); const ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L;
        g.quadraticCurveTo(cx + Math.cos(a + 0.3) * L * 0.5, cy + Math.sin(a + 0.3) * L * 0.5, ex, ey); g.stroke();
        twigs.push([a, L]);
      }
      // leaves, back (dark) to front (light)
      const NL = 150;
      for (let i = 0; i < NL; i++) {
        const tw = twigs[i % twigs.length], f = 0.25 + R() * 0.85;
        const a = tw[0] + (R() - 0.5) * 0.9, d = tw[1] * f;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (Math.hypot(x - cx, y - cy) > 112) continue;
        const lum = 24 + (i / NL) * 36 + R() * 12;
        drawLeaf(x, y, 8 + R() * 6, a + (R() - 0.5) * 1.6 + 1.57, lum, R() < 0.75);
      }
    }
    // dense opaque foliage
    {
      g.fillStyle = hsl(90, 30, 22); g.fillRect(256, 0, 256, 256);
      for (let i = 0; i < 2200; i++) {
        const x = 256 + R() * 256, y = R() * 256;
        g.save(); g.beginPath(); g.rect(258, 2, 252, 252); g.clip();
        drawLeaf(x, y, 4 + R() * 4, R() * 6.28, 18 + (i / 2200) * 40 + R() * 10, R() < 0.7);
        g.restore();
      }
    }
    const leafTex = new THREE.CanvasTexture(leafCan);
    leafTex.colorSpace = THREE.SRGBColorSpace;
    leafTex.anisotropy = 4;
    leafTex.generateMipmaps = true;
    leafTex.minFilter = THREE.LinearMipmapLinearFilter;

    // ---------------------------------------------------------------- bark texture
    const barkCan = mkCanvas(128, 256), b = barkCan.getContext('2d');
    seed(777);
    b.fillStyle = '#5f5849'; b.fillRect(0, 0, 128, 256);
    // mottled plane-tree / elm bark: patches + vertical fissures
    for (let i = 0; i < 160; i++) {
      const x = R() * 128, y = R() * 256, w = 6 + R() * 22, h = 8 + R() * 30;
      const l = 24 + R() * 30, hue = 35 + R() * 25;
      b.fillStyle = hsl(hue, 10 + R() * 14, l, 0.55);
      b.beginPath(); b.ellipse(x, y, w / 2, h / 2, R() * 0.5, 0, 7); b.fill();
      b.beginPath(); b.ellipse(x + (x > 64 ? -128 : 128), y, w / 2, h / 2, 0, 0, 7); b.fill();
    }
    for (let i = 0; i < 70; i++) {
      const x = R() * 128; let y = R() * 256;
      b.strokeStyle = hsl(30, 15, 14 + R() * 10, 0.55); b.lineWidth = 1 + R() * 2;
      b.beginPath(); b.moveTo(x, y);
      for (let k = 0; k < 5; k++) { y += 8 + R() * 10; b.lineTo(x + (R() - 0.5) * 4, y); }
      b.stroke();
    }
    const barkTex = new THREE.CanvasTexture(barkCan);
    barkTex.colorSpace = THREE.SRGBColorSpace;
    barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
    barkTex.anisotropy = 4;

    // ---------------------------------------------------------------- materials
    const leafUni = { uBoost: { value: 1.75 }, uTrans: { value: 0.35 } };
    function foliageShader(sh, cards) {
      sh.uniforms.uBoost = leafUni.uBoost;
      sh.uniforms.uTrans = leafUni.uTrans;
      sh.fragmentShader = 'uniform float uBoost;\nuniform float uTrans;\n' + sh.fragmentShader;
      // instance colours from the core are quite dark: lift them to realistic foliage albedo
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb *= uBoost;');
      if (cards) {
        // keep alpha-tested cards from thinning out with mipmaps
        sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>',
          `{ vec2 ts = vMapUv * vec2(${AW}.0, ${AH}.0);
             float md = max(dot(dFdx(ts), dFdx(ts)), dot(dFdy(ts), dFdy(ts)));
             diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(md)) * 0.3; }
           #include <alphatest_fragment>`);
        // bent normals must stay outward on both card faces (soft, volumetric shading)
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
          THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      }
      // cheap translucency / sky fill so crowns are not black on their shadow side
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * uTrans * 0.25;\n#include <opaque_fragment>');
    }
    const leafCardM = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: leafTex, vertexColors: true, roughness: 0.82, metalness: 0,
      alphaTest: 0.5, side: THREE.DoubleSide,
    });
    leafCardM.onBeforeCompile = sh => foliageShader(sh, true);
    leafCardM.customProgramCacheKey = () => 'yuTreeCards1';
    const leafMassM = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: leafTex, vertexColors: true, roughness: 0.9, metalness: 0,
    });
    leafMassM.onBeforeCompile = sh => foliageShader(sh, false);
    leafMassM.customProgramCacheKey = () => 'yuTreeMass1';
    const barkM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.95, metalness: 0 });

    // ---------------------------------------------------------------- geometry helpers
    const V = THREE.Vector3;
    // build from arrays
    function geo(P, N, U, C, I) {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      gg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      gg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      gg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      gg.setIndex(I);
      gg.computeBoundingSphere(); gg.computeBoundingBox();
      return gg;
    }
    // lumpy opaque leaf mass (icosahedron det 1) mapped to the dense half of the atlas
    function addBlob(A, c, rad, sy, aoBase, phase, det = 1) {
      const ico = new THREE.IcosahedronGeometry(1, det);
      const nonIdx = ico.attributes.position;
      // weld
      const verts = [], map = new Map(), idx = [];
      for (let i = 0; i < nonIdx.count; i++) {
        const x = nonIdx.getX(i), y = nonIdx.getY(i), z = nonIdx.getZ(i);
        const k = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
        let id = map.get(k); if (id === undefined) { id = verts.length; map.set(k, id); verts.push([x, y, z]); }
        idx.push(id);
      }
      const base = A.P.length / 3;
      for (const [x, y, z] of verts) {
        const n = 1 + 0.16 * Math.sin(x * 3.3 + phase) * Math.cos(y * 2.9 + phase * 1.7) + 0.1 * Math.sin(z * 4.1 + x * 2 + phase);
        const px = c.x + x * rad * n, py = c.y + y * rad * n * sy, pz = c.z + z * rad * n;
        A.P.push(px, py, pz);
        const nn = new V(px, py + 0.15, pz).normalize().multiplyScalar(0.55).add(new V(x, y, z).multiplyScalar(0.45)).normalize();
        A.N.push(nn.x, nn.y, nn.z);
        const u = 0.52 + 0.46 * (0.5 + Math.atan2(z, x) / (2 * Math.PI)), v = 0.02 + 0.96 * (0.5 + y * 0.5);
        A.U.push(u, v);
        const ao = aoBase * (0.62 + 0.38 * THREE.MathUtils.smoothstep(py, -1, 0.9));
        A.C.push(ao, ao, ao * 0.96);
      }
      for (let i = 0; i < idx.length; i += 3) A.I.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]);
      ico.dispose();
      // icosahedron winding from three is CCW outward; we flipped above -> restore
      for (let i = A.I.length - idx.length; i < A.I.length; i += 3) { const t = A.I[i + 1]; A.I[i + 1] = A.I[i + 2]; A.I[i + 2] = t; }
    }
    // a leaf-cluster card centred at p, facing cn, size s, spherical "outward" centre oc
    function addCard(A, p, cn, s, roll, oc, ao) {
      const t1 = new V().crossVectors(cn, Math.abs(cn.y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0)).normalize();
      const t2 = new V().crossVectors(cn, t1).normalize();
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const ax = t1.clone().multiplyScalar(cr).addScaledVector(t2, sr).multiplyScalar(s);
      const ay = t2.clone().multiplyScalar(cr).addScaledVector(t1, -sr).multiplyScalar(s);
      const base = A.P.length / 3;
      const corners = [[-1, -1, 0.01, 0.0], [1, -1, 0.49, 0.0], [1, 1, 0.49, 1.0], [-1, 1, 0.01, 1.0]];
      for (const [a, bb, u, v] of corners) {
        const q = p.clone().addScaledVector(ax, a).addScaledVector(ay, bb);
        A.P.push(q.x, q.y, q.z);
        const out = q.clone().sub(oc).normalize();
        const nn = out.multiplyScalar(0.8).addScaledVector(cn, 0.2).normalize();
        A.N.push(nn.x, nn.y, nn.z);
        A.U.push(u, v);
        const l = ao * (0.7 + 0.3 * THREE.MathUtils.smoothstep(q.y - oc.y, -0.9, 0.8));
        A.C.push(l, l, l * 0.95);
      }
      A.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const newA = () => ({ P: [], N: [], U: [], C: [], I: [] });

    // ---------------------------------------------------------------- broadleaf crown (unit ellipsoid ~1)
    // lobes = clumps of foliage (plane tree / elm crowns are clumpy, open)
    seed(9001);
    const lobes = [[0, 0.05, 0, 0.62]];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + R() * 0.5, d = 0.4 + R() * 0.2, y = -0.15 + R() * 0.5;
      lobes.push([Math.cos(a) * d, y, Math.sin(a) * d, 0.34 + R() * 0.2]);
    }
    lobes.push([0.05, 0.5, -0.05, 0.42]);
    const crownHi = (() => {
      const A = newA();
      // opaque inner masses (slightly smaller than the clumps)
      lobes.forEach((l, i) => addBlob(A, new V(l[0], l[1], l[2]), l[3] * (i ? 0.9 : 0.84), 0.9, 0.62, i * 1.7, i ? 0 : 1));
      // leaf cards on the clump surfaces
      const tot = lobes.reduce((s, l) => s + l[3] * l[3], 0);
      const oc = new V(0, -0.15, 0);
      let n = 0, guard = 0;
      while (n < 300 && guard++ < 5000) {
        let r = R() * tot, li = 0; while (r > lobes[li][3] * lobes[li][3] && li < lobes.length - 1) { r -= lobes[li][3] * lobes[li][3]; li++; }
        const l = lobes[li];
        const d = new V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); if (d.lengthSq() > 1 || d.lengthSq() < 0.01) continue; d.normalize();
        const p = new V(l[0], l[1], l[2]).addScaledVector(d, l[3] * (0.75 + R() * 0.42));
        // skip cards deep inside a neighbouring clump (not visible anyway)
        let inside = false;
        for (const m of lobes) if (m !== l && p.distanceTo(new V(m[0], m[1], m[2])) < m[3] * 0.7) { inside = true; break; }
        if (inside) continue;
        if (p.y < -0.75) continue;
        const out = p.clone().sub(oc).normalize();
        const cn = out.clone().add(new V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.4)).normalize();
        addCard(A, p, cn, 0.19 + R() * 0.08, R() * 6.28, oc, 0.75 + 0.25 * R());
        n++;
      }
      return geo(A.P, A.N, A.U, A.C, A.I);
    })();
    const crownLo = (() => {
      const A = newA();
      // 3 big lumps covering the same volume
      addBlob(A, new V(0, 0.05, 0), 0.82, 0.95, 0.8, 0.3);
      addBlob(A, new V(0.35, 0.25, 0.2), 0.62, 0.9, 0.85, 2.1);
      addBlob(A, new V(-0.3, 0.2, -0.25), 0.6, 0.9, 0.85, 4.4);
      return geo(A.P, A.N, A.U, A.C, A.I);
    })();

    // ---------------------------------------------------------------- poplar crown (authored in metres-ish:
    // radius 1, y from -4..+4; instance scale ~ (r, halfH/4, r))
    seed(31337);
    const poplarG = (() => {
      const A = newA();
      const prof = y => { const t = (y + 4) / 8; return Math.max(0.12, Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.25 * t)); };
      for (let i = 0; i < 4; i++) { const y = -2.6 + i * 1.75; addBlob(A, new V((R() - 0.5) * 0.15, y, (R() - 0.5) * 0.15), prof(y) * 0.88, 1.45, 0.6, i * 2.3, 0); }
      let n = 0, guard = 0;
      while (n < 180 && guard++ < 4000) {
        const y = -3.9 + R() * 7.8, r = prof(y);
        const a = R() * 6.28, rr = r * (0.75 + R() * 0.35);
        const p = new V(Math.cos(a) * rr, y, Math.sin(a) * rr);
        const oc = new V(0, y, 0);
        const out = p.clone().sub(oc).normalize();
        const cn = out.clone().add(new V(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).multiplyScalar(1.3)).normalize();
        addCard(A, p, cn, 0.34 + R() * 0.12, R() * 6.28, new V(0, y - 0.6, 0), 0.75 + 0.25 * R());
        n++;
      }
      return geo(A.P, A.N, A.U, A.C, A.I);
    })();

    // ---------------------------------------------------------------- trunk + branches (unit height;
    // instance scale (1.2k, H*0.62, 1.2k) so x/z units ~ metres, y unit = crown-centre height)
    const trunkG = (() => {
      const P = [], N = [], U = [], I = [];
      // tube along a polyline with radii
      function tube(pts, radii, seg, vRep) {
        const base = P.length / 3; let vAcc = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
          const dir = new V().subVectors(q, o).normalize();
          const t1 = new V().crossVectors(dir, Math.abs(dir.y) > 0.95 ? new V(1, 0, 0) : new V(0, 1, 0)).normalize();
          const t2 = new V().crossVectors(dir, t1).normalize();
          if (i) vAcc += pts[i].distanceTo(pts[i - 1]);
          for (let k = 0; k <= seg; k++) {
            const a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            const nn = t1.clone().multiplyScalar(ca).addScaledVector(t2, sa);
            P.push(p.x + nn.x * radii[i], p.y + nn.y * radii[i], p.z + nn.z * radii[i]);
            N.push(nn.x, nn.y, nn.z); U.push(k / seg, vAcc * vRep);
          }
        }
        for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) {
          const a = base + i * (seg + 1) + k, bq = a + seg + 1;
          I.push(a, bq, a + 1, a + 1, bq, bq + 1);
        }
      }
      seed(555);
      // main trunk: flare at base, slight lean
      const tp = [], tr = [];
      for (let i = 0; i <= 4; i++) { const y = i / 4 * 0.95; tp.push(new V(Math.sin(y * 3) * 0.04, y, Math.cos(y * 2.3) * 0.03 - 0.03)); tr.push(i === 0 ? 0.3 : 0.24 - y * 0.12); }
      tube(tp, tr, 7, 2.2);
      // primary branches (fork out at 0.5..0.75 of crown-centre height)
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + R() * 0.6, y0 = 0.5 + R() * 0.25, L = 1.0 + R() * 0.7;
        const p0 = new V(Math.sin(y0 * 3) * 0.04, y0, -0.02);
        const pts = [p0, new V(p0.x + Math.cos(a) * L * 0.45, y0 + 0.2, p0.z + Math.sin(a) * L * 0.45),
          new V(p0.x + Math.cos(a) * L, y0 + 0.42 + R() * 0.15, p0.z + Math.sin(a) * L)];
        tube(pts, [0.12, 0.08, 0.03], 4, 2.2);
        // secondary twig
        const a2 = a + (R() - 0.5) * 1.4, m = pts[1];
        tube([m, new V(m.x + Math.cos(a2) * 0.7, m.y + 0.28, m.z + Math.sin(a2) * 0.7)], [0.06, 0.02], 3, 2.2);
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      gg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      gg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      gg.setIndex(I); gg.computeBoundingSphere();
      return gg;
    })();

    // ---------------------------------------------------------------- install prototypes
    const old = ctx.tree;
    ctx.tree = { crownG: crownHi, leafM: leafCardM, trunkG, trunkM: barkM };
    try { old.crownG && old.crownG.dispose(); old.trunkG && old.trunkG.dispose(); } catch (e) { }
    const triCount = gg => (gg.index ? gg.index.count : gg.attributes.position.count) / 3;
    console.log(`[trees] crown ${triCount(crownHi)} tris, far crown ${triCount(crownLo)}, poplar ${triCount(poplarG)}, trunk ${triCount(trunkG)}`);

    // ---------------------------------------------------------------- per tile: species + LOD
    const LOD_DIST = 420;           // m, tile-centre distance where the card crown switches to the lump crown
    const tiles = new Map();         // tile -> {hi, lo, pop, cx, cz}
    const M = new THREE.Matrix4(), Mt = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new V(), s = new V(), c = new THREE.Color();
    const hash = (x, z, k) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };

    ctx.hooks.tileBuilt.push((tile, d) => {
      try {
        let hi = null, tr = null;
        for (const o of tile.group.children) {
          if (!o.isInstancedMesh) continue;
          if (o.geometry === crownHi) hi = o; else if (o.geometry === trunkG) tr = o;
        }
        if (!hi || !tr) return;
        const n = hi.count, popIdx = [];
        for (let i = 0; i < n; i++) {
          hi.getMatrixAt(i, M); M.decompose(p, q, s);
          tr.getMatrixAt(i, Mt);
          const x = p.x, z = p.z, Rr = s.x, k = Math.max(0.6, Math.min(1.4, Rr / 3.4)), Hc = p.y; // Hc = H*0.62
          const h = hash(x, z, 1), h2 = hash(x, z, 2), h3 = hash(x, z, 3);
          if (hi.instanceColor) hi.getColorAt(i, c); else c.setRGB(0.05, 0.07, 0.02);
          if (h < 0.09) {               // terek (poplar): tall, narrow
            popIdx.push([x, z, h2, h3, c.clone()]);
            s.set(0, 0, 0); M.compose(p, q, s); hi.setMatrixAt(i, M);
            const H = 15 + h2 * 8;
            p.set(x, 0, z); s.set(0.9 + h3 * 0.3, H * 0.55, 0.9 + h3 * 0.3); M.compose(p, q, s); tr.setMatrixAt(i, M);
            continue;
          } else if (h < 0.27) {        // tut / fruit tree in yards: small, rounder, lighter
            const Rn = 1.9 + h2 * 1.0, Hn = 3.0 + h3 * 0.9;
            p.set(x, Hn, z); s.set(Rn, Rn * 0.85, Rn); M.compose(p, q, s); hi.setMatrixAt(i, M);
            p.set(x, 0, z); s.set(0.75, Hn, 0.75); M.compose(p, q, s); tr.setMatrixAt(i, M);
            c.offsetHSL(0.01, 0.05, 0.03);
          } else if (h < 0.62) {        // chinor (plane tree): big, broad
            const Rn = Math.max(Rr * 1.25, 4.2 + h2 * 2.2), Hn = Math.max(Hc * 1.25, Rn * 1.45);
            p.set(x, Hn, z); s.set(Rn, Rn * 0.95, Rn); M.compose(p, q, s); hi.setMatrixAt(i, M);
            p.set(x, 0, z); s.set(1.35 * k + 0.2, Hn, 1.35 * k + 0.2); M.compose(p, q, s); tr.setMatrixAt(i, M);
            c.offsetHSL(-0.005, 0.02, 0.0);
          } else {                       // qayrag'och (elm) etc: keep core size, ensure crown clears trunk
            const Hn = Math.max(Hc, s.y * 0.9 + 1.8);
            p.set(x, Hn, z); M.compose(p, q, s); hi.setMatrixAt(i, M);
            p.set(x, 0, z); s.set(1.1 * k, Hn, 1.1 * k); M.compose(p, q, s); tr.setMatrixAt(i, M);
            c.offsetHSL(0.015, -0.02, 0.0);
          }
          if (hi.instanceColor) hi.setColorAt(i, c);
        }
        hi.instanceMatrix.needsUpdate = true; tr.instanceMatrix.needsUpdate = true;
        if (hi.instanceColor) hi.instanceColor.needsUpdate = true;
        hi.boundingSphere = null; tr.boundingSphere = null;
        tr.receiveShadow = true;

        // far LOD: shares the instance buffers of the card crown
        const lo = new THREE.InstancedMesh(crownLo, leafMassM, n);
        lo.instanceMatrix = hi.instanceMatrix; if (hi.instanceColor) lo.instanceColor = hi.instanceColor;
        lo.castShadow = true; lo.receiveShadow = true; lo.visible = false; lo.userData.yuTreeLo = true;
        tile.group.add(lo);

        // poplars
        let pop = null;
        if (popIdx.length) {
          pop = new THREE.InstancedMesh(poplarG, leafCardM, popIdx.length);
          popIdx.forEach(([x, z, h2, h3, col], j) => {
            const H = 15 + h2 * 8, halfH = H * 0.42, r = 1.2 + h3 * 0.7;
            p.set(x, H - halfH - 0.3, z); q.setFromAxisAngle(new V(0, 1, 0), h3 * 6.28); s.set(r, halfH / 4, r);
            M.compose(p, q, s); pop.setMatrixAt(j, M);
            col.offsetHSL(0.03, -0.04, 0.0); pop.setColorAt(j, col);
          });
          pop.castShadow = true; pop.receiveShadow = true; pop.userData.yuTreeLo = true;
          tile.group.add(pop);
        }
        const [ti, tj] = String(tile.key).split('_').map(Number);
        tiles.set(tile, { hi, lo, pop, cx: (ti + 0.5) * (ctx.TS || 500), cz: (tj + 0.5) * (ctx.TS || 500) });
      } catch (e) { console.warn('[trees] tileBuilt', e); }
    });
    ctx.hooks.tileDisposed.push(tile => {
      try {
        const t = tiles.get(tile); if (!t) return;
        // our shared geometries must not be disposed by the core: detach them first
        tile.group.remove(t.lo); t.lo.dispose && t.lo.dispose();
        if (t.pop) { tile.group.remove(t.pop); t.pop.dispose && t.pop.dispose(); }
        tiles.delete(tile);
      } catch (e) { console.warn('[trees] tileDisposed', e); }
    });
    const cam = ctx.camera;
    ctx.hooks.frame.push(() => {
      const cx = cam.position.x, cz = cam.position.z, cy = cam.position.y;
      for (const t of tiles.values()) {
        // distance from camera to tile rectangle (+ height)
        const dx = Math.max(0, Math.abs(cx - t.cx) - 250), dz = Math.max(0, Math.abs(cz - t.cz) - 250);
        const far = Math.hypot(dx, dz, Math.max(0, cy - 150) * 0.6) > LOD_DIST;
        t.hi.visible = !far; t.lo.visible = far;
      }
    });
    // dusk/night: less fill, foliage a touch darker
    ctx.hooks.timeChanged.push((h, info) => {
      try {
        const day = info && typeof info.day === 'number' ? info.day : 1;
        leafUni.uTrans.value = 0.12 + 0.3 * Math.max(0, Math.min(1, day));
      } catch (e) { }
    });
    if (window.__T) window.__T.trees = { leafUni, LOD_DIST, tiles, crownHi, crownLo, poplarG, trunkG };
  } catch (e) {
    console.warn('[trees] init failed, keeping core trees', e);
  }
}
