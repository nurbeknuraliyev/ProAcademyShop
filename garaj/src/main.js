import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = (s) => document.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------------- Renderer / scene ---------------- */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0c0f);
scene.fog = new THREE.Fog(0x0b0c0f, 20, 42);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 120);
camera.position.set(7.4, 2.7, 6.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.75, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 1.2;
controls.maxDistance = 24;
controls.maxPolarAngle = 1.52;
controls.autoRotateSpeed = 0.6;

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
function mkOutline(color, strength) {
  const p = new OutlinePass(new THREE.Vector2(innerWidth, innerHeight), scene, camera);
  p.edgeStrength = strength; p.edgeThickness = 1.2; p.edgeGlow = 0.0;
  p.visibleEdgeColor.set(color); p.hiddenEdgeColor.set(color).multiplyScalar(0.35);
  composer.addPass(p); return p;
}
const selPass = mkOutline(0xd9b36c, 5);
const hovPass = mkOutline(0xffffff, 3);
composer.addPass(new OutputPass());

/* ---------------- Lights ---------------- */
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x20180f, 0.35));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(4, 11, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 30 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffe2b8, 0.9); rim.position.set(-6, 5, -7); scene.add(rim);
const spot = new THREE.SpotLight(0xfff4e6, 22, 18, 0.6, 0.8, 1.6); spot.position.set(0, 8, 0); spot.target.position.set(0, 0, 0); scene.add(spot, spot.target);

/* ---------------- Textures ---------------- */
function canvasTex(w, h, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry || rx); }
  return t;
}
const rnd = (() => { let s = 1337; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const woodTex = canvasTex(1024, 256, (g, w, h) => {
  g.fillStyle = '#4b2410'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * h, a = 0.05 + rnd() * 0.22, lw = 0.5 + rnd() * 3, ph = rnd() * 6, amp = 2 + rnd() * 6;
    g.strokeStyle = rnd() > 0.5 ? `rgba(20,8,2,${a})` : `rgba(150,82,40,${a})`; g.lineWidth = lw; g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 90 + ph) * amp + Math.sin(x / 23 + ph * 2) * amp * 0.3);
    g.stroke();
  }
});
const concreteTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#3b3d41'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60000; i++) { const v = 40 + rnd() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + rnd() * 0.4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  g.strokeStyle = 'rgba(15,15,17,0.9)'; g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * w / 2, 0); g.lineTo(i * w / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 2); g.lineTo(w, i * h / 2); g.stroke(); }
}, 8);
const finTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#1d1f22'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#6b6f75'; g.lineWidth = 1;
  for (let x = 0; x < w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.strokeStyle = '#30333a'; g.lineWidth = 3;
  for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
}, 4, 2);
const carpetTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d6c9b0'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 180 + rnd() * 60 | 0; g.fillStyle = `rgba(${v},${v - 12},${v - 30},0.5)`; g.fillRect(rnd() * w, rnd() * h, 1, 2); }
}, 3);

/* ---------------- Materials ---------------- */
const DS = THREE.DoubleSide;
const std = (o) => new THREE.MeshStandardMaterial(o);
const phy = (o) => new THREE.MeshPhysicalMaterial(o);
const M = {
  paint: phy({ color: 0x0c0c10, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, side: DS }),
  chrome: std({ color: 0xffffff, metalness: 1, roughness: 0.05 }),
  satin: std({ color: 0xc9ccd1, metalness: 1, roughness: 0.25 }),
  glass: phy({ color: 0x0a0d10, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.45, side: DS, depthWrite: false, clearcoat: 1 }),
  lens: phy({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1 }),
  black: std({ color: 0x0d0d0f, roughness: 0.55, metalness: 0.1, side: DS }),
  gloss: phy({ color: 0x050506, roughness: 0.15, clearcoat: 1 }),
  rubber: std({ color: 0x141416, roughness: 0.92 }),
  alu: std({ color: 0xb9bdc3, metalness: 0.9, roughness: 0.32, side: DS }),
  cast: std({ color: 0x8a8d92, metalness: 0.75, roughness: 0.48 }),
  dark: std({ color: 0x2b2d31, metalness: 0.6, roughness: 0.45 }),
  steel: std({ color: 0x5d6066, metalness: 0.85, roughness: 0.38 }),
  hot: std({ color: 0x6e5a4a, metalness: 0.8, roughness: 0.42 }),
  disc: std({ color: 0x9a9da1, metalness: 0.95, roughness: 0.26 }),
  leather: phy({ color: 0xd9c7a5, roughness: 0.55, sheen: 0.4, sheenColor: 0xffffff, side: DS }),
  leatherDark: std({ color: 0x1c1714, roughness: 0.6 }),
  navy: std({ color: 0x0b1020, roughness: 0.85, side: DS }),
  wood: phy({ map: woodTex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }),
  carpet: std({ map: carpetTex, roughness: 1 }),
  gold: std({ color: 0xc9a35c, metalness: 1, roughness: 0.25, side: DS }),
  led: std({ color: 0xffffff, emissive: 0xeaf2ff, emissiveIntensity: 2.2 }),
  red: phy({ color: 0x6a0007, emissive: 0xa0000e, emissiveIntensity: 0.9, roughness: 0.1, clearcoat: 1 }),
  amber: std({ color: 0xff9a2a, emissive: 0x7a3a00, emissiveIntensity: 0.5 }),
  screen: std({ color: 0x05070a, emissive: 0x0b1d30, emissiveIntensity: 0.8, roughness: 0.2 }),
  white: std({ color: 0xe8e8e8, roughness: 0.4 }),
  plastic: std({ color: 0x1a1b1e, roughness: 0.7 }),
  radiator: std({ map: finTex, metalness: 0.6, roughness: 0.5 }),
  copper: std({ color: 0xb87333, metalness: 1, roughness: 0.35 }),
  orange: std({ color: 0xd46a1a, roughness: 0.5 }),
  tank: std({ color: 0xdedcd4, roughness: 0.4 }),
  blue: std({ color: 0x1d4f9a, roughness: 0.5 }),
};

/* ---------------- Geometry helpers ---------------- */
function gridSurface(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const rb = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.0005));
function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
function rod(g, a, b, r, mat, seg = 10) {
  a = Array.isArray(a) ? V(...a) : a; b = Array.isArray(b) ? V(...b) : b;
  const d = b.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(m); return m;
}
function tube(g, pts, r, mat, closed = false, seg = 64, rs = 10) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p)), closed);
  return add(g, new THREE.TubeGeometry(c, seg, r, rs, closed), mat);
}
function cylX(g, r1, r2, len, mat, x, y, z, seg = 32, open = false) { const geo = new THREE.CylinderGeometry(r1, r2, len, seg, 1, open); geo.rotateZ(-Math.PI / 2); return add(g, geo, mat, x, y, z); }
function cylZ(g, r1, r2, len, mat, x, y, z, seg = 32, open = false) { const geo = new THREE.CylinderGeometry(r1, r2, len, seg, 1, open); geo.rotateX(Math.PI / 2); return add(g, geo, mat, x, y, z); }

/* ---------------- Car body math (metres; +X forward, +Y up, +Z right) ---------------- */
const FX = 1.78, RX = -1.77, AY = 0.40, AR = 0.47, SILL = 0.26, BELT = 1.04, ROOF = 1.62, XF = 2.86, XR = -2.86;
const hw = (x) => 1.0 - 0.045 * sstep(2.35, 2.9, Math.abs(x));
const sideZ = (x, v) => hw(x) * (0.955 + 0.045 * Math.sin(Math.PI * v));
function bot(x) {
  let y = SILL;
  for (const ax of [FX, RX]) { const d = Math.abs(x - ax); if (d < AR) y = Math.max(y, AY + Math.sqrt(AR * AR - d * d)); }
  if (x > 2.45) y = Math.max(y, SILL + (x - 2.45) * 0.25);
  if (x < -2.45) y = Math.max(y, SILL + (-2.45 - x) * 0.3);
  return y;
}
const hoodY = (x, z) => { const t = clamp(z / (0.955 * hw(x)), -1, 1); return BELT + 0.04 * (1 - t * t) - 0.022 * sstep(2.55, 2.86, x); };
const trunkY = (x, z) => { const t = clamp(z / (0.955 * hw(x)), -1, 1); return BELT + 0.035 * (1 - t * t) - 0.03 * sstep(2.5, 2.86, -x); };
const gz = (y) => lerp(0.955, 0.78, clamp((y - BELT) / (ROOF - BELT), 0, 1));
const roofY = (x, z) => { const t = clamp(z / 0.79, -1, 1); return 1.6 + 0.03 * (1 - t * t) - 0.02 * clamp((0.32 - x) / 1.78, 0, 1); };
function topLine(x) {
  if (x >= 0.32) return lerp(BELT + 0.03, 1.6, clamp((1.1 - x) / 0.78, 0, 1));
  if (x >= -1.46) return 1.6 - 0.02 * ((0.32 - x) / 1.78);
  return lerp(1.58, BELT + 0.04, clamp((-1.46 - x) / 0.6, 0, 1));
}
const sideSurf = (x0, x1, s, v0 = 0, v1 = 1, sc = 1, nu = 56, nv = 12) =>
  gridSurface(nu, nv, (u, v) => { const x = lerp(x0, x1, u), vv = lerp(v0, v1, v); return [x, lerp(bot(x), BELT, vv), s * sideZ(x, vv) * sc]; });
const glassSurf = (x0, x1, s, sc = 0.995, nu = 40) =>
  gridSurface(nu, 8, (u, v) => { const x = lerp(x0, x1, u), y = lerp(BELT, topLine(x), v); return [x, y, s * gz(y) * sc]; });
function windowFrame(g, x0, x1, s, mat) {
  const pts = []; for (let i = 0; i <= 24; i++) { const x = lerp(x0, x1, i / 24), y = topLine(x) + 0.01; pts.push([x, y, s * gz(y)]); }
  tube(g, pts, 0.011, mat, false, 60, 6);
}
const coachline = (g, x0, x1, s) => add(g, sideSurf(x0, x1, s, 0.8, 0.812, 1.003, 56, 1), M.gold);

/* ---------------- Garage ---------------- */
const garage = new THREE.Group(); scene.add(garage);
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), std({ map: concreteTex, roughness: 0.42, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; garage.add(floor);
  const turn = add(garage, new THREE.CylinderGeometry(4.4, 4.45, 0.06, 96), std({ color: 0x141518, metalness: 0.3, roughness: 0.5 }), 0, 0.03, 0); turn.receiveShadow = true;
  add(garage, new THREE.TorusGeometry(4.42, 0.012, 8, 160), std({ color: 0xc9a96e, emissive: 0xc9a96e, emissiveIntensity: 0.8 }), 0, 0.062, 0, Math.PI / 2);
  // safety lines
  const lineM = std({ color: 0xc9a200, roughness: 0.6 });
  for (const [w, d, x, z] of [[11, 0.08, 0, 5.5], [11, 0.08, 0, -5.5], [0.08, 11, 5.5, 0], [0.08, 11, -5.5, 0]]) { const m = add(garage, new THREE.PlaneGeometry(w, d), lineM, x, 0.004, z, -Math.PI / 2); m.receiveShadow = true; }
  const wallM = std({ color: 0x24262a, roughness: 0.9 });
  add(garage, new THREE.PlaneGeometry(44, 8), wallM, 0, 4, -12);
  add(garage, new THREE.PlaneGeometry(26, 8), wallM, -16, 4, 0, 0, Math.PI / 2);
  add(garage, new THREE.PlaneGeometry(26, 8), wallM, 16, 4, 0, 0, -Math.PI / 2);
  // wall slats
  const slatM = std({ color: 0x1a1b1e, roughness: 0.5, metalness: 0.4 });
  for (let i = 0; i < 9; i++) add(garage, new THREE.BoxGeometry(44, 0.05, 0.05), slatM, 0, 1.2 + i * 0.6, -11.97);
  const lightM = std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 });
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) add(garage, new THREE.BoxGeometry(5, 0.06, 0.25), lightM, i * 6, 6.5, j * 3.5);
  // sign
  const signTex = canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8b878'; g.font = '600 96px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('L Y U K S   G A R A J', w / 2, h / 2 + 4);
    g.strokeStyle = '#8a6d3b'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
  });
  add(garage, new THREE.PlaneGeometry(6, 1.125), std({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.9 }), 0, 4.6, -11.9);
  // tool cabinet
  const cab = new THREE.Group(); cab.position.set(-9, 0, -10.6); garage.add(cab);
  const red = phy({ color: 0x8e1016, roughness: 0.3, metalness: 0.3, clearcoat: 1 });
  add(cab, rb(2.4, 1.0, 0.7, 0.03), red, 0, 0.55, 0);
  for (let i = 0; i < 6; i++) add(cab, rb(2.2, 0.02, 0.02, 0.008), M.satin, 0, 0.25 + i * 0.12, 0.36);
  add(cab, rb(2.5, 0.05, 0.75, 0.02), M.steel, 0, 1.07, 0);
  add(cab, rb(2.4, 1.2, 0.35, 0.03), red, 0, 1.75, -0.18);
  for (let i = 0; i < 4; i++) add(cab, rb(2.2, 0.02, 0.02, 0.008), M.satin, 0, 1.3 + i * 0.25, 0.0);
  // tire stack
  const tires = new THREE.Group(); tires.position.set(9.5, 0, -10.3); garage.add(tires);
  for (let i = 0; i < 4; i++) add(tires, new THREE.TorusGeometry(0.33, 0.13, 16, 48), M.rubber, 0, 0.13 + i * 0.26, 0, Math.PI / 2);
  // workbench
  const wb = new THREE.Group(); wb.position.set(13.5, 0, -4); garage.add(wb);
  add(wb, rb(1.0, 0.06, 3.2, 0.01), M.wood, 0, 0.95, 0);
  for (const [x, z] of [[-0.4, -1.5], [0.4, -1.5], [-0.4, 1.5], [0.4, 1.5]]) add(wb, new THREE.BoxGeometry(0.06, 0.95, 0.06), M.steel, x, 0.47, z);
  add(wb, rb(0.4, 0.35, 0.6, 0.03), M.blue, 0, 1.15, -0.8);
  // lift posts
  for (const z of [-3.2, 3.2]) for (const x of [-11.5]) { add(garage, rb(0.35, 3.6, 0.35, 0.03), std({ color: 0x2c4f8a, roughness: 0.4, metalness: 0.4 }), x, 1.8, z); }
  garage.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
}

/* ---------------- Parts system ---------------- */
const cars = {}; let cur = null;
function beginCar(key, cfg) { const root = new THREE.Group(); root.position.y = cfg.y ?? 0.06; scene.add(root); cur = { key, root, parts: [], byId: {}, ...cfg }; cars[key] = cur; return cur; }
let parts = [], byId = {}, movable = [], carRoot = null, curCar = null;
beginCar('sedan', {
  title: "V12 sedan", kicker: "Lyuks garaj", paintMats: [M.paint], glassMats: [M.glass],
  credit: "Model kod bilan qurilgan (Three.js). Rasmiy logotiplar ishlatilmagan.",
  specs: `<div class="kicker">Umumiy ma'lumot</div><h2>V12 lyuks sedan</h2>
    <p class="muted">Phantom VIII texnik ma'lumotlariga asoslangan sxematik model: ichki mexanizmlar eng ko'p (84 qism). Qismni tanlang yoki ikki marta bosib ajrating.</p>
    <dl class="specs"><dt>Dvigatel</dt><dd>6.75 L V12, ikki turbo</dd><dt>Quvvat</dt><dd>571 o.k. (420 kW)</dd><dt>Moment</dt><dd>900 N·m / 1700 ayl.</dd><dt>Uzatma</dt><dd>8 pog'onali avtomat</dd><dt>0–100 km/s</dt><dd>5.3 s</dd><dt>Uzunlik / baza</dt><dd>5762 / 3552 mm</dd><dt>Massa</dt><dd>≈ 2560 kg</dd></dl>`,
});
const SYS = {
  kuzov: "Kuzov va oynalar", yorug: "Yoritish va panjara", salon: "Salon", dvigatel: "V12 dvigatel",
  transmissiya: "Transmissiya va chiqarish", elektr: "Yoqilg'i va elektr", gildirak: "G'ildiraklar va tormozlar", shassi: "Shassi va podveska", karkas: "Asos",
};
function part(id, name, sys, info, out, blockers, build) {
  const g = new THREE.Group(); g.name = id; build(g);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.pid = id; } });
  cur.root.add(g);
  if (!out) out = autoOut(g);
  const p = { id, name, sys, info, out: V(...out), blockers, group: g, t: 0, target: 0, removable: true };
  cur.parts.push(p); cur.byId[id] = p; return p;
}
function autoOut(g) {
  g.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(g).getCenter(V()); cur.root.worldToLocal(c);
  const h = V(c.x, 0, c.z), L = h.length(), d = L > 0.08 ? h.clone().normalize() : V();
  const o = d.multiplyScalar(0.9 + L * 0.45); o.z *= 1.35;
  o.y = 0.45 + Math.max(0, c.y - 0.45) * 1.3;
  return [o.x, o.y, o.z];
}
const I = (mat, mass, desc) => ({ mat, mass, desc });

/* ===== BODY ===== */
part('hood', "Kapot", 'kuzov', I("Alyuminiy, 3 qatlamli lak + shaffof qoplama", "≈ 18 kg", "Dvigatel bo'linmasini yopadi. Uzun kapot V12 joylashuvi tufayli — oldingi g'ildirak o'qidan to oynagacha cho'ziladi. Ichki tomonida shovqin yutuvchi mat bor."), [1.0, 2.3, 0], [], (g) => {
  add(g, gridSurface(40, 18, (u, v) => { const x = lerp(1.12, 2.84, u), zw = 0.955 * hw(x), z = lerp(-zw, zw, v); return [x, hoodY(x, z), z]; }), M.paint);
  add(g, gridSurface(30, 1, (u, v) => { const x = lerp(1.2, 2.8, u); return [x, hoodY(x, 0) + 0.002, lerp(-0.012, 0.012, v)]; }), M.chrome);
});
part('trunk', "Bagaj qopqog'i", 'kuzov', I("Alyuminiy panel, elektr yopgich", "≈ 15 kg", "Bagaj bo'linmasini yopadi. Yumshoq yopilish (soft-close) mexanizmi va elektr qulf bilan jihozlangan."), [-1.3, 2.1, 0], [], (g) => {
  add(g, gridSurface(24, 18, (u, v) => { const x = lerp(-2.06, -2.84, u), zw = 0.955 * hw(x), z = lerp(-zw, zw, v); return [x, trunkY(x, z), z]; }), M.paint);
  add(g, rb(0.03, 0.04, 0.5, 0.01), M.chrome, -2.85, BELT - 0.05, 0);
});
function doorFront(s) {
  return (g) => {
    add(g, sideSurf(0.08, 1.06, s, 0, 1, 1, 30, 12), M.paint);
    add(g, sideSurf(0.1, 1.04, s, 0.15, 0.98, 0.94, 24, 8), M.leather);
    add(g, sideSurf(0.12, 1.0, s, 0.74, 0.8, 0.938, 24, 1), M.wood);
    coachline(g, 0.08, 1.06, s);
    add(g, sideSurf(0.08, 1.06, s, 0.02, 0.06, 1.004, 24, 1), M.chrome);
    add(g, glassSurf(0.12, 1.06, s), M.glass); windowFrame(g, 0.12, 1.06, s, M.chrome);
    add(g, rb(0.14, 0.025, 0.03, 0.012), M.chrome, 0.28, 0.93, s * 1.005);
    const mir = new THREE.Group(); mir.position.set(0.98, BELT + 0.1, s * 1.08); g.add(mir);
    add(mir, rb(0.14, 0.12, 0.2, 0.05), M.paint); add(mir, rb(0.005, 0.1, 0.17, 0.004), M.chrome, -0.072, 0, 0);
    rod(g, [1.0, BELT + 0.02, s * 0.95], [0.98, BELT + 0.08, s * 1.0], 0.02, M.paint);
  };
}
function doorRear(s) {
  return (g) => {
    add(g, sideSurf(-1.0, 0.04, s, 0, 1, 1, 30, 12), M.paint);
    add(g, sideSurf(-0.98, 0.02, s, 0.15, 0.98, 0.94, 24, 8), M.leather);
    add(g, sideSurf(-0.96, 0.0, s, 0.74, 0.8, 0.938, 24, 1), M.wood);
    coachline(g, -1.0, 0.04, s);
    add(g, sideSurf(-1.0, 0.04, s, 0.02, 0.06, 1.004, 24, 1), M.chrome);
    add(g, glassSurf(-0.97, 0.02, s), M.glass); windowFrame(g, -0.97, 0.02, s, M.chrome);
    add(g, rb(0.14, 0.025, 0.03, 0.012), M.chrome, -0.12, 0.93, s * 1.005);
  };
}
const side = (s) => (s < 0 ? "chap" : "o'ng");
const doorInfo = (front) => I("Alyuminiy karkas, charm va yog'och bezak, ikki qatlamli shisha", "≈ 45 kg", front
  ? "Haydovchi/yo'lovchi eshigi. Elektr yopgich (yumshoq yopilish), oyna ko'targich, oyna isitgichli ko'zgu va ichki charm panel ichida joylashgan."
  : "Orqa \"coach door\" — orqa tomonga ilmoqlangan, oldinga ochiladigan eshik. Orqa yo'lovchi tugma bilan elektr yopadi.");
part('doorFL', "Old chap eshik", 'kuzov', doorInfo(true), [0.6, 0.3, -2.5], [], doorFront(-1));
part('doorFR', "Old o'ng eshik", 'kuzov', doorInfo(true), [0.6, 0.3, 2.5], [], doorFront(1));
part('doorRL', "Orqa chap eshik", 'kuzov', doorInfo(false), [-0.6, 0.3, -2.5], [], doorRear(-1));
part('doorRR', "Orqa o'ng eshik", 'kuzov', doorInfo(false), [-0.6, 0.3, 2.5], [], doorRear(1));
for (const s of [-1, 1]) part('umb' + (s < 0 ? 'L' : 'R'), `Soyabon (${side(s)})`, 'salon', I("Teflon qoplamali mato, alyuminiy dasta", "≈ 1 kg", "Eshik oralig'idagi maxsus kanalda saqlanadigan soyabon. Kanalda isitgich bor — ho'l soyabon quriydi."), [-0.4, 1.0, s * 1.5], [s < 0 ? 'doorRL' : 'doorRR'], (g) => {
  rod(g, [-1.04, 0.34, s * 0.9], [-1.04, 0.92, s * 0.9], 0.028, M.black);
  cylZ(g, 0.02, 0.02, 0.06, M.satin, -1.04, 0.95, s * 0.9);
});
part('windshield', "Old oyna (lobovoy)", 'kuzov', I("Laminatlangan akustik shisha, isitgichli", "≈ 22 kg", "Ikki qatlam shisha orasida tovush yutuvchi plyonka bor. Yomg'ir va yorug'lik datchigi, proyeksion displey (HUD) shu oynaga chiqadi."), [0.9, 2.5, 0], ['hood'], (g) => {
  add(g, gridSurface(24, 14, (u, v) => { const x = lerp(1.1, 0.32, v), yl = lerp(BELT + 0.03, 1.6, v), zw = gz(yl) * 0.99, z = lerp(-zw, zw, u), t = z / zw; return [x, yl + v * 0.03 * (1 - t * t), z]; }), M.glass);
  add(g, rb(0.05, 0.05, 0.08, 0.02), M.black, 0.42, 1.55, 0);
});
part('rearWindow', "Orqa oyna", 'kuzov', I("Laminatlangan shisha, isitgich iplari bilan", "≈ 14 kg", "Orqa ko'rinishni ta'minlaydi; ichiga qor-muzni eritadigan isitgich iplari va radio antennasi joylashtirilgan."), [-1.2, 2.5, 0], ['trunk'], (g) => {
  add(g, gridSurface(24, 12, (u, v) => { const x = lerp(-1.46, -2.06, v), yl = lerp(1.58, BELT + 0.04, v), zw = gz(yl) * 0.99, z = lerp(-zw, zw, u), t = z / zw; return [x, yl + (1 - v) * 0.03 * (1 - t * t), z]; }), M.glass);
});
part('headliner', "Yulduzli shift", 'salon', I("Charm + 1340 ta optik tola", "≈ 9 kg", "Salon shifti. Charm ichiga qo'lda o'rnatilgan optik tolalar \"yulduzli osmon\" effektini beradi; yorug'lik manbai bagaj tomonda."), [0, 1.75, 0], [], (g) => {
  add(g, gridSurface(30, 16, (u, v) => { const x = lerp(0.3, -1.44, u), z = lerp(-0.74, 0.74, v); return [x, roofY(x, z) - 0.035, z]; }), M.navy);
  const pts = []; for (let i = 0; i < 700; i++) { const x = lerp(0.25, -1.4, rnd()), z = lerp(-0.7, 0.7, rnd()); pts.push(x, roofY(x, z) - 0.04, z); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.012 })); stars.raycast = () => {}; g.add(stars);
});
part('roof', "Tom va ustunlar (A/B/C)", 'kuzov', I("Alyuminiy, bo'yalgan; A-ustunlar yuqori mustahkam po'lat", "≈ 38 kg", "Tom paneli va oynalarni ushlab turuvchi ustunlar. Keng C-ustun orqa yo'lovchilarga maxfiylik beradi."), [0, 3.2, 0], ['windshield', 'rearWindow', 'headliner'], (g) => {
  add(g, gridSurface(40, 16, (u, v) => { const x = lerp(0.34, -1.48, u), z = lerp(-0.79, 0.79, v); return [x, roofY(x, z), z]; }), M.paint);
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 12; i++) { const v = i / 12, y = lerp(BELT + 0.03, 1.6, v); pts.push([lerp(1.1, 0.32, v), y, s * gz(y) * 1.0]); }
    tube(g, pts, 0.032, M.paint, false, 24, 8);
    add(g, glassSurf(-2.06, -0.97, s, 1.0, 30), M.paint);
    add(g, glassSurf(0.02, 0.12, s, 0.998, 4), M.gloss);
    const r = []; for (let i = 0; i <= 16; i++) { const x = lerp(0.32, -1.46, i / 16); r.push([x, topLine(x), s * 0.785]); }
    tube(g, r, 0.02, M.paint, false, 24, 6);
  }
});
part('grille', "Radiator panjarasi", 'yorug', I("Silliqlangan zanglamas po'lat, 15 vertikal qanot", "≈ 11 kg", "Avtomobilning \"yuzi\". Vertikal qanotlar havoni radiatorga yo'naltiradi. Ramka qo'lda silliqlanadi."), [1.5, 0.6, 0], ['hood'], (g) => {
  const x = 2.92, y0 = 0.46, y1 = 0.98, zw = 0.34;
  add(g, rb(0.02, y1 - y0, zw * 2, 0.005), M.gloss, 2.885, (y0 + y1) / 2, 0);
  for (let i = 0; i < 15; i++) add(g, rb(0.07, y1 - y0 - 0.04, 0.012, 0.004), M.chrome, x, (y0 + y1) / 2, lerp(-zw + 0.03, zw - 0.03, i / 14));
  add(g, rb(0.1, 0.06, zw * 2 + 0.06, 0.02), M.chrome, x + 0.005, y1 + 0.02, 0);
  add(g, rb(0.09, 0.04, zw * 2 + 0.06, 0.015), M.chrome, x, y0 - 0.01, 0);
  for (const s of [-1, 1]) add(g, rb(0.09, y1 - y0 + 0.06, 0.04, 0.015), M.chrome, x, (y0 + y1) / 2, s * (zw + 0.015));
});
for (const s of [-1, 1]) part('head' + (s < 0 ? 'L' : 'R'), `Old fara (${side(s)})`, 'yorug', I("Lazer + LED modul, polikarbonat linza", "≈ 6 kg", "Moslashuvchan lazerli uzoq nur (600 m gacha), LED yaqin nur va kunduzgi chiroq chizig'i. Kamera bilan qarshi mashinani ko'rib nurni avtomatik pasaytiradi."), [1.2, 0.45, s * 0.75], ['hood'], (g) => {
  const z = s * 0.63;
  add(g, rb(0.1, 0.13, 0.42, 0.03), M.dark, 2.85, 0.84, z);
  add(g, rb(0.02, 0.025, 0.36, 0.01), M.led, 2.9, 0.79, z);
  for (let i = 0; i < 3; i++) cylX(g, 0.025, 0.03, 0.03, M.chrome, 2.885, 0.86, z + s * (-0.12 + i * 0.1));
  add(g, rb(0.106, 0.136, 0.426, 0.032), M.lens, 2.852, 0.84, z);
});
part('frontBumper', "Old bamper", 'kuzov', I("Bo'yalgan termoplastik, ichida alyuminiy zarba to'sini", "≈ 14 kg", "Old qismni urilishdan himoya qiladi. Ichida parkovka radarlari, tuman chiroqlari va interkulerga havo yo'llari bor."), [2.0, 0, 0], [], (g) => {
  const yb = bot(XF - 0.04);
  add(g, gridSurface(32, 8, (u, v) => { const t = lerp(-1, 1, u), y = lerp(yb, 0.58, v), vv = (y - yb) / (BELT - yb); return [XF + 0.03 - 0.07 * t ** 4, y, t * sideZ(XF - 0.04, vv)]; }), M.paint);
  add(g, rb(0.03, 0.03, 1.2, 0.012), M.chrome, XF + 0.04, 0.55, 0);
  for (const s of [-1, 1]) { add(g, rb(0.02, 0.09, 0.28, 0.02), M.gloss, XF + 0.035, 0.42, s * 0.55); add(g, rb(0.02, 0.03, 0.18, 0.01), M.led, XF + 0.045, 0.42, s * 0.55); }
  add(g, rb(0.02, 0.1, 0.62, 0.02), M.gloss, XF + 0.035, 0.42, 0);
});
part('nosePanel', "Old panel (burun)", 'kuzov', I("Alyuminiy shtamplangan panel", "≈ 9 kg", "Fara va panjara o'rnatiladigan old yuz paneli. Kapot qulfi va radiator yuqori tayanchi shunga mahkamlanadi."), [2.8, 0.35, 0], ['grille', 'headL', 'headR', 'frontBumper'], (g) => {
  const yb = bot(XF - 0.04);
  add(g, gridSurface(32, 8, (u, v) => { const t = lerp(-1, 1, u), x = XF - 0.04, ytop = hoodY(2.84, t * 0.955 * hw(x)), y = lerp(0.58, ytop, v), vv = (y - yb) / (BELT - yb); return [XF + 0.02 - 0.06 * t ** 4, y, t * sideZ(x, clamp(vv, 0, 1))]; }), M.paint);
});
for (const s of [-1, 1]) part('fender' + (s < 0 ? 'L' : 'R'), `Old qanot (${side(s)})`, 'kuzov', I("Alyuminiy panel", "≈ 7 kg", "Old g'ildirak ustidagi yon panel. Ichki tomonida g'ildirak arkasi qoplamasi va eshik ilmog'i joyi bor."), [1.3, 0.2, s * 2.1], [s < 0 ? 'doorFL' : 'doorFR', 'frontBumper', s < 0 ? 'headL' : 'headR'], (g) => {
  add(g, sideSurf(1.08, XF - 0.04, s, 0, 1, 1, 70, 12), M.paint); coachline(g, 1.08, XF - 0.06, s);
  add(g, rb(0.08, 0.02, 0.01, 0.005), M.chrome, 1.3, 0.78, s * 1.002);
});
for (const s of [-1, 1]) part('tail' + (s < 0 ? 'L' : 'R'), `Orqa chiroq (${side(s)})`, 'yorug', I("LED, akril linza, xrom ramka", "≈ 3 kg", "Gabarit, tormoz va burilish chiroqlari. LED'lar bir zumda yonadi — orqadagi haydovchi tormozni tezroq sezadi."), [-1.1, 0.45, s * 0.6], ['trunk'], (g) => {
  const z = s * 0.79;
  add(g, rb(0.06, 0.26, 0.24, 0.02), M.chrome, -2.86, 0.86, z);
  add(g, rb(0.07, 0.23, 0.21, 0.02), M.red, -2.865, 0.86, z);
  add(g, rb(0.072, 0.04, 0.21, 0.01), M.white, -2.866, 0.78, z);
});
part('rearBumper', "Orqa bamper", 'kuzov', I("Bo'yalgan termoplastik, alyuminiy to'sin", "≈ 13 kg", "Orqa zarbani yutadi. Ichida parkovka datchiklari va chiqarish trubalari uchun teshiklar bor."), [-2.0, 0, 0], [], (g) => {
  const yb = bot(XR + 0.04);
  add(g, gridSurface(32, 8, (u, v) => { const t = lerp(-1, 1, u), y = lerp(yb, 0.6, v), vv = (y - yb) / (BELT - yb); return [XR - 0.03 + 0.07 * t ** 4, y, t * sideZ(XR + 0.04, vv)]; }), M.paint);
  add(g, rb(0.03, 0.03, 1.3, 0.012), M.chrome, XR - 0.04, 0.58, 0);
});
part('rearPanel', "Orqa panel", 'kuzov', I("Alyuminiy", "≈ 8 kg", "Orqa chiroqlar va bagaj qulfi o'rnatiladigan orqa yuz paneli."), [-2.8, 0.35, 0], ['tailL', 'tailR', 'rearBumper'], (g) => {
  const yb = bot(XR + 0.04);
  add(g, gridSurface(32, 8, (u, v) => { const t = lerp(-1, 1, u), x = XR + 0.04, ytop = trunkY(-2.84, t * 0.955 * hw(x)), y = lerp(0.6, ytop, v), vv = (y - yb) / (BELT - yb); return [XR - 0.02 + 0.06 * t ** 4, y, t * sideZ(x, clamp(vv, 0, 1))]; }), M.paint);
  add(g, rb(0.01, 0.12, 0.5, 0.005), M.gloss, XR - 0.025, 0.72, 0);
});
for (const s of [-1, 1]) part('quarter' + (s < 0 ? 'L' : 'R'), `Orqa qanot (${side(s)})`, 'kuzov', I("Alyuminiy, karkasga payvandlangan", "≈ 10 kg", "Orqa g'ildirak ustidagi yon panel; C-ustun bilan bir butun chiziq hosil qiladi."), [-1.3, 0.2, s * 2.1], [s < 0 ? 'doorRL' : 'doorRR', 'rearBumper', s < 0 ? 'tailL' : 'tailR'], (g) => {
  add(g, sideSurf(XR + 0.04, -1.02, s, 0, 1, 1, 70, 12), M.paint); coachline(g, XR + 0.06, -1.02, s);
});

/* ===== INTERIOR ===== */
part('steeringWheel', "Rul g'ildiragi", 'salon', I("Charm o'ralgan magniy karkas, havo yostiqchasi", "≈ 4 kg", "Ingichka gardishli katta rul. Markazida haydovchi havo yostiqchasi; doim tik turadigan markaziy nishon (bu modelda soddalashtirilgan)."), [0.2, 1.5, -0.3], ['doorFL'], (g) => {
  const w = new THREE.Group(); w.position.set(0.72, 0.93, -0.42); w.rotation.z = 0.35; g.add(w);
  const t = new THREE.TorusGeometry(0.19, 0.016, 12, 64); t.rotateY(Math.PI / 2); add(w, t, M.leatherDark);
  cylX(w, 0.06, 0.07, 0.06, M.leatherDark, 0.01, 0, 0);
  cylX(w, 0.025, 0.025, 0.01, M.chrome, -0.025, 0, 0);
  for (const a of [Math.PI / 2 + 0.3, Math.PI / 2 - 0.3 + Math.PI, -Math.PI / 2]) {
    const sp = add(w, rb(0.015, 0.14, 0.03, 0.006), M.satin, 0, Math.sin(a) * 0.1, Math.cos(a) * 0.1); sp.rotation.x = -a + Math.PI / 2;
  }
});
function seatFront(s) {
  return (g) => {
    const z = s * 0.45;
    add(g, rb(0.55, 0.14, 0.5, 0.05), M.leather, 0.4, 0.45, z);
    add(g, rb(0.14, 0.62, 0.48, 0.05), M.leather, 0.08, 0.8, z, 0, 0, 0.18);
    add(g, rb(0.1, 0.17, 0.28, 0.04), M.leather, 0.0, 1.17, z, 0, 0, 0.18);
    add(g, rb(0.02, 0.4, 0.4, 0.01), M.wood, -0.0, 0.78, z, 0, 0, 0.18);
    for (const d of [-0.18, 0.18]) add(g, rb(0.5, 0.04, 0.04, 0.01), M.steel, 0.4, 0.35, z + d);
  };
}
part('seatFL', "Old chap o'rindiq", 'salon', I("Charm (12 dona teri), ko'pik, elektr motorlar", "≈ 32 kg", "Haydovchi o'rindig'i: 22 yo'nalishda elektr sozlanadi, massaj, isitish va shamollatish. Orqasida orqa yo'lovchi uchun yig'iladigan stolcha."), [0.1, 1.4, -1.0], ['doorFL'], seatFront(-1));
part('seatFR', "Old o'ng o'rindiq", 'salon', I("Charm, ko'pik, elektr motorlar", "≈ 32 kg", "Old yo'lovchi o'rindig'i: elektr sozlash, massaj, isitish va shamollatish."), [0.1, 1.4, 1.0], ['doorFR'], seatFront(1));
part('rearSeat', "Orqa o'rindiq (lounge)", 'salon', I("Charm, yog'och konsol", "≈ 48 kg", "Orqa \"lounge\" o'rindiq. O'rtasida yog'och konsol, sovutkich va boshqaruv paneli joylashgan."), [-0.6, 1.7, 0], ['doorRL', 'doorRR'], (g) => {
  add(g, rb(0.6, 0.16, 1.6, 0.06), M.leather, -0.86, 0.52, 0);
  add(g, rb(0.16, 0.6, 1.6, 0.06), M.leather, -1.24, 0.86, 0, 0, 0, 0.28);
  for (const s of [-1, 1]) add(g, rb(0.1, 0.16, 0.32, 0.04), M.leather, -1.32, 1.24, s * 0.42, 0, 0, 0.28);
  add(g, rb(0.5, 0.14, 0.24, 0.03), M.wood, -0.9, 0.66, 0);
  add(g, rb(0.55, 0.02, 1.7, 0.01), M.leatherDark, -1.8, BELT - 0.02, 0);
});
part('console', "Markaziy konsol", 'salon', I("Charm, yog'och, xrom", "≈ 9 kg", "Old o'rindiqlar orasidagi konsol: multimedia boshqaruv dastagi, telefon joyi va qo'l tayanchi."), [0.2, 1.2, 0], ['seatFL', 'seatFR'], (g) => {
  add(g, rb(0.62, 0.2, 0.26, 0.04), M.leatherDark, 0.45, 0.45, 0);
  add(g, rb(0.52, 0.015, 0.2, 0.006), M.wood, 0.45, 0.555, 0);
  cylX(g, 0.03, 0.03, 0.02, M.chrome, 0.62, 0.57, 0).rotation.z = Math.PI / 2;
});
part('column', "Rul kolonkasi", 'salon', I("Po'lat val, elektr sozlagich", "≈ 7 kg", "Rul g'ildiragini rul reykasiga ulaydi. Elektr motor bilan balandlik va uzunlik bo'yicha sozlanadi; zarbada buklanadi."), [0.6, 1.0, -0.7], ['steeringWheel'], (g) => {
  rod(g, [1.08, 0.82, -0.42], [0.74, 0.92, -0.42], 0.035, M.black);
  rod(g, [1.1, 0.8, -0.42], [1.45, 0.4, -0.36], 0.015, M.steel);
  for (const s of [-1, 1]) add(g, rb(0.06, 0.012, 0.012, 0.004), M.satin, 0.82, 0.9, -0.42 + s * 0.07);
});
part('dashboard', "Asboblar paneli", 'salon', I("Charm, yog'och fanera, shisha \"Gallery\"", "≈ 28 kg", "Raqamli asboblar ekrani, markaziy displey, soat va havo deflektorlari. Old qismda shisha ostidagi san'at asari uchun \"galereya\" bor."), [0.7, 1.6, 0], ['column', 'windshield'], (g) => {
  add(g, rb(0.3, 0.24, 1.78, 0.06), M.leatherDark, 1.0, 0.92, 0);
  add(g, rb(0.03, 0.15, 1.7, 0.01), M.wood, 0.85, 0.86, 0);
  add(g, rb(0.012, 0.08, 0.56, 0.005), M.gloss, 0.84, 0.97, 0.05);
  add(g, rb(0.02, 0.1, 0.3, 0.01), M.screen, 0.86, 0.98, -0.42);
  cylX(g, 0.034, 0.034, 0.012, M.white, 0.834, 0.86, 0.05);
  cylX(g, 0.04, 0.04, 0.008, M.chrome, 0.838, 0.86, 0.05);
  for (const z of [-0.75, -0.2, 0.3, 0.75]) cylX(g, 0.035, 0.035, 0.03, M.chrome, 0.84, 0.82, z);
});
part('carpet', "Qo'zi juni gilamlari", 'salon', I("Qalin qo'zi juni", "≈ 12 kg", "Pol gilamlari. Ostida shovqin yutuvchi qatlam — salon tovush izolyatsiyasining bir qismi."), [0, 1.0, 0], ['seatFL', 'seatFR', 'rearSeat', 'console'], (g) => {
  for (const s of [-1, 1]) add(g, rb(1.9, 0.03, 0.62, 0.01), M.carpet, -0.2, 0.305, s * 0.6);
});

/* ===== ENGINE (V12 6.75 L twin-turbo) ===== */
const EX = 1.75, bankN = (s) => V(0, Math.cos(0.5), s * Math.sin(0.5));
const headC = (s) => V(EX, 0.76, s * 0.19);
part('engineCover', "Dvigatel qopqoqlari", 'dvigatel', I("Kompozit, \"V12\" bezakli", "≈ 4 kg", "Dvigatel ustidagi dekorativ va shovqin yutuvchi qopqoqlar. Ostida o't oldirish g'altaklari joylashgan."), [0, 1.9, 0], ['hood'], (g) => {
  add(g, rb(0.8, 0.04, 0.16, 0.015), M.gloss, EX, 0.9, 0);
  for (const s of [-1, 1]) { const c = headC(s).addScaledVector(bankN(s), 0.215); add(g, rb(0.9, 0.035, 0.22, 0.015), M.gloss, c.x, c.y, c.z, s * 0.5); add(g, rb(0.3, 0.004, 0.05, 0.002), M.satin, c.x, c.y + 0.018, c.z, s * 0.5); }
});
part('airFilters', "Havo filtrlari (2 ta)", 'dvigatel', I("Plastik korpus, qog'oz filtr", "≈ 5 kg", "Har bir silindr qatori uchun alohida havo filtri: changni ushlaydi va turbinaga toza havo beradi."), [0.6, 1.35, 0], ['hood'], (g) => {
  for (const s of [-1, 1]) { add(g, rb(0.32, 0.15, 0.24, 0.04), M.plastic, 2.36, 0.82, s * 0.56); rod(g, [2.2, 0.8, s * 0.5], [2.0, 0.62, s * 0.45], 0.04, M.rubber); }
});
part('fan', "Sovutish ventilyatorlari", 'dvigatel', I("Elektr motor, plastik parraklar", "≈ 8 kg", "Ikki elektr ventilyator radiatordan havo tortadi — tirbandlikda ham dvigatel qizib ketmaydi."), [0.3, 0.95, 0], ['hood'], (g) => {
  add(g, rb(0.06, 0.5, 1.15, 0.02), M.plastic, 2.52, 0.62, 0);
  for (const s of [-1, 1]) {
    cylX(g, 0.235, 0.235, 0.07, M.plastic, 2.5, 0.62, s * 0.29, 40, true);
    cylX(g, 0.06, 0.06, 0.08, M.dark, 2.49, 0.62, s * 0.29);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const b = add(g, rb(0.01, 0.17, 0.06, 0.004), M.plastic, 2.49, 0.62 + Math.sin(a) * 0.13, s * 0.29 + Math.cos(a) * 0.13); b.rotation.x = -a + Math.PI / 2; b.rotation.y = 0.4; }
  }
});
part('expTank', "Sovutish suyuqligi baki", 'dvigatel', I("Yarim shaffof plastik", "≈ 1.5 kg (suyuqliksiz)", "Antifriz kengayganda shu bakka chiqadi; qopqoq tizim bosimini ushlab turadi."), [0, 1.05, 0.55], ['hood'], (g) => {
  add(g, rb(0.2, 0.14, 0.12, 0.03), M.tank, 2.08, 0.86, 0.6); cylX(g, 0.03, 0.03, 0.03, M.blue, 2.08, 0.95, 0.6).rotation.z = 0;
});
part('ecu', "Dvigatel boshqaruv bloki (ECU)", 'elektr', I("Alyuminiy korpus, mikroprotsessor", "≈ 1.2 kg", "Dvigatel \"miyasi\": yoqilg'i purkash, o't oldirish va turbo bosimini sekundiga minglab marta hisoblaydi."), [0, 1.1, 0.65], ['hood'], (g) => {
  add(g, rb(0.22, 0.05, 0.16, 0.01), M.alu, 1.32, 0.86, 0.48); add(g, rb(0.06, 0.04, 0.12, 0.01), M.black, 1.44, 0.86, 0.48);
});
part('booster', "Tormoz kuchaytirgichi", 'dvigatel', I("Po'lat korpus, bosh silindr", "≈ 6 kg", "Pedal kuchini bir necha baravar oshiradi; bosh silindr tormoz suyuqligi bosimini hosil qiladi."), [0, 1.05, -0.65], ['hood'], (g) => {
  cylX(g, 0.12, 0.12, 0.12, M.dark, 1.2, 0.84, -0.5); cylX(g, 0.03, 0.03, 0.18, M.alu, 1.34, 0.86, -0.5); add(g, rb(0.08, 0.06, 0.06, 0.01), M.tank, 1.34, 0.93, -0.5);
});
part('coils', "O't oldirish g'altaklari va svechalar (12+12)", 'dvigatel', I("Bobina, keramika izolyator, iridiy elektrod", "≈ 3 kg", "Har bir silindr ustida alohida g'altak 40 000 V kuchlanish beradi, svecha esa yonish kamerasida uchqun chiqaradi."), [0, 1.45, 0], ['engineCover'], (g) => {
  for (const s of [-1, 1]) { const n = bankN(s); for (let i = 0; i < 6; i++) { const c = headC(s).addScaledVector(n, 0.15); c.x = EX - 0.39 + i * 0.155; const m = rod(g, c.clone().addScaledVector(n, -0.04), c.clone().addScaledVector(n, 0.04), 0.017, M.black); const tp = c.clone().addScaledVector(n, 0.045); add(g, rb(0.05, 0.02, 0.05, 0.008), M.orange, tp.x, tp.y, tp.z, s * 0.5); void m; } }
});
for (const s of [-1, 1]) part('valveCover' + (s < 0 ? 'L' : 'R'), `Klapan qopqog'i (${side(s)} qator)`, 'dvigatel', I("Magniy quyma, rezina zichlagich", "≈ 3 kg", "Silindr kallagi ustidagi taqsimlash vallari va klapanlarni yopadi, moy sachramasligini ta'minlaydi."), [0, 1.2, s * 0.35], ['coils'], (g) => {
  const c = headC(s).addScaledVector(bankN(s), 0.1);
  add(g, rb(0.94, 0.07, 0.2, 0.025), M.dark, c.x, c.y, c.z, s * 0.5);
  for (let i = 0; i < 6; i++) { const q = c.clone().addScaledVector(bankN(s), 0.036); add(g, rb(0.01, 0.008, 0.16, 0.003), M.satin, EX - 0.39 + i * 0.155 + 0.07, q.y, q.z, s * 0.5); }
});
part('intake', "Kirish kollektori", 'dvigatel', I("Alyuminiy quyma", "≈ 7 kg", "Turbinadan kelgan siqilgan havoni 12 silindrga teng taqsimlaydi; drossel zaslonkalari shu yerda."), [0, 1.05, 0], ['engineCover', 'airFilters'], (g) => {
  add(g, rb(0.85, 0.1, 0.16, 0.03), M.alu, EX, 0.8, 0);
  for (const s of [-1, 1]) { cylX(g, 0.045, 0.045, 0.08, M.alu, EX + 0.47, 0.8, s * 0.05); }
});
part('catalysts', "Katalizatorlar (2 ta)", 'transmissiya', I("Keramik asal-uyacha, platina/rodiy", "≈ 12 kg", "Chiqindi gazlardagi CO, NOx va yonmagan yoqilg'ini zararsiz gazlarga aylantiradi."), [0, 0.05, 1.7], ['exhaust'], (g) => {
  for (const s of [-1, 1]) { tube(g, [[2.0, 0.5, s * 0.43], [1.85, 0.3, s * 0.38], [1.62, 0.21, s * 0.34]], 0.035, M.hot, false, 20, 8); add(g, rb(0.42, 0.13, 0.16, 0.05), M.satin, 1.35, 0.21, s * 0.34); rod(g, [1.14, 0.21, s * 0.34], [0.95, 0.21, s * 0.34], 0.035, M.steel); }
});
for (const s of [-1, 1]) part('turbo' + (s < 0 ? 'L' : 'R'), `Turbokompressor (${side(s)})`, 'dvigatel', I("Inkonel turbina, alyuminiy kompressor", "≈ 9 kg", "Chiqindi gaz turbinani daqiqasiga 150 000 martagacha aylantiradi, kompressor esa havoni siqib dvigatelga beradi. Ikki turbina 900 N·m momentni 1700 ayl/daqdan beradi."), [0, 0.55, s * 1.05], ['hood', 'catalysts'], (g) => {
  const t = new THREE.TorusGeometry(0.065, 0.038, 14, 32); t.rotateY(Math.PI / 2); add(g, t, M.hot, 1.98, 0.56, s * 0.43);
  cylX(g, 0.06, 0.06, 0.07, M.alu, 2.05, 0.56, s * 0.43); const c = new THREE.TorusGeometry(0.06, 0.03, 12, 28); c.rotateY(Math.PI / 2); add(g, c, M.alu, 2.1, 0.56, s * 0.43);
  cylX(g, 0.03, 0.03, 0.06, M.hot, 1.92, 0.56, s * 0.43);
});
for (const s of [-1, 1]) part('exMan' + (s < 0 ? 'L' : 'R'), `Chiqarish kollektori (${side(s)})`, 'dvigatel', I("Issiqbardosh po'lat", "≈ 8 kg", "6 silindrdan chiqqan issiq gazlarni yig'ib turbinaga yuboradi."), [0, 0.35, s * 0.8], ['turbo' + (s < 0 ? 'L' : 'R')], (g) => {
  tube(g, [[1.35, 0.6, s * 0.33], [1.7, 0.58, s * 0.35], [1.95, 0.57, s * 0.41]], 0.03, M.hot, false, 30, 8);
  for (let i = 0; i < 6; i++) { const x = EX - 0.39 + i * 0.155; rod(g, [x, 0.69, s * 0.27], [x, 0.6, s * 0.34], 0.022, M.hot); }
});
for (const s of [-1, 1]) part('cylHead' + (s < 0 ? 'L' : 'R'), `Silindr kallagi (${side(s)} qator)`, 'dvigatel', I("Alyuminiy quyma, 24 klapan, 2 taqsimlash vali", "≈ 22 kg", "6 silindrning yonish kameralari ustki qismi: 24 klapan, ikki taqsimlash vali (VANOS) va to'g'ridan-to'g'ri yoqilg'i forsunkalari."), [0, 0.9, s * 0.62], ['valveCover' + (s < 0 ? 'L' : 'R'), 'intake', 'exMan' + (s < 0 ? 'L' : 'R')], (g) => {
  const c = headC(s); add(g, rb(0.92, 0.13, 0.22, 0.02), M.cast, c.x, c.y, c.z, s * 0.5);
  for (let i = 0; i < 6; i++) { const q = c.clone().addScaledVector(bankN(s), 0.07); cylX(g, 0.03, 0.03, 0.02, M.alu, EX - 0.39 + i * 0.155, q.y, q.z * 0.92).rotation.set(s * 0.5, 0, Math.PI / 2); }
});
part('accessories', "Generator, konditsioner kompressori va tasma", 'dvigatel', I("Alyuminiy, rezina poli-V tasma", "≈ 18 kg", "Tirsakli val shkivi tasma orqali generator (14 V, 250 A), konditsioner kompressori va suv nasosini aylantiradi."), [0.75, 0.55, 0], ['fan'], (g) => {
  add(g, rb(0.04, 0.38, 0.44, 0.03), M.cast, 2.25, 0.6, 0);
  const P = [[2.32, 0.43, 0, 0.09], [2.32, 0.76, -0.27, 0.065], [2.32, 0.8, 0.06, 0.05], [2.32, 0.47, 0.3, 0.07]];
  for (const [x, y, z, r] of P) cylX(g, r, r, 0.04, M.satin, x, y, z);
  cylX(g, 0.07, 0.07, 0.16, M.alu, 2.2, 0.76, -0.27); cylX(g, 0.065, 0.065, 0.16, M.dark, 2.2, 0.47, 0.3);
  tube(g, [[2.34, 0.34, 0], [2.34, 0.44, -0.1], [2.34, 0.7, -0.33], [2.34, 0.83, -0.25], [2.34, 0.85, 0.06], [2.34, 0.55, 0.37], [2.34, 0.4, 0.3]], 0.008, M.rubber, true, 80, 6);
});
part('intercoolers', "Interkulerlar (2 ta)", 'dvigatel', I("Alyuminiy qovurg'ali issiqlik almashgich", "≈ 6 kg", "Turbina siqib qizdirgan havoni sovutadi: sovuq havo zichroq — ko'proq quvvat va kamroq detonatsiya."), [1.6, 0.15, 0], ['frontBumper'], (g) => {
  for (const s of [-1, 1]) add(g, rb(0.04, 0.2, 0.5, 0.01), M.radiator, 2.74, 0.42, s * 0.45);
});
part('radiator', "Radiator", 'dvigatel', I("Alyuminiy quvurchalar va plastinkalar", "≈ 9 kg", "Dvigateldan qaytgan issiq antifrizni havo oqimi bilan sovutadi. Konditsioner kondensatori ham oldiga o'rnatilgan."), [1.25, 1.45, 0], ['fan', 'frontBumper', 'intercoolers'], (g) => {
  add(g, rb(0.05, 0.46, 1.3, 0.01), M.radiator, 2.62, 0.64, 0);
  add(g, rb(0.07, 0.05, 1.34, 0.01), M.plastic, 2.62, 0.89, 0); add(g, rb(0.07, 0.05, 1.34, 0.01), M.plastic, 2.62, 0.39, 0);
  rod(g, [2.6, 0.85, 0.4], [2.3, 0.78, 0.12], 0.025, M.rubber);
});
part('oilPan', "Moy karteri", 'dvigatel', I("Alyuminiy quyma", "≈ 6 kg", "Dvigatel ostidagi moy idishi (≈ 9 L). Ichida moy nasosi qabul trubkasi va moy sathi datchigi."), [0.6, 0, -1.55], [], (g) => {
  add(g, rb(0.86, 0.12, 0.38, 0.04), M.cast, EX, 0.36, 0);
  for (let i = 0; i < 5; i++) add(g, rb(0.86, 0.01, 0.01, 0.004), M.satin, EX, 0.31, -0.15 + i * 0.075);
});
part('engineBlock', "V12 dvigatel bloki (6.75 L)", 'dvigatel', I("Alyuminiy quyma blok, po'lat tirsakli val, 12 porshen", "≈ 180 kg (yig'ilgan holda ≈ 300 kg)", "V-simon 12 silindrli, 60° burchakli blok. Ichida tirsakli val, 12 shatun va porshen. Hajmi 6749 sm³, 571 o.k. (420 kW)."), [0, 0.5, 0], ['cylHeadL', 'cylHeadR', 'accessories', 'oilPan', 'gearbox', 'turboL', 'turboR'], (g) => {
  add(g, rb(0.95, 0.3, 0.42, 0.04), M.cast, EX, 0.56, 0);
  for (let i = 0; i < 6; i++) add(g, rb(0.02, 0.26, 0.44, 0.005), M.cast, EX - 0.39 + i * 0.155, 0.55, 0);
  for (const s of [-1, 1]) add(g, rb(0.1, 0.08, 0.1, 0.02), M.rubber, EX - 0.1, 0.44, s * 0.27);
});
/* ===== DRIVELINE ===== */
part('exhaust', "Chiqarish tizimi va glushitellar", 'transmissiya', I("Zanglamas po'lat, 2 rezonator, 2 glushitel", "≈ 38 kg", "Ikki parallel truba, o'rta rezonatorlar va orqa glushitellar — V12 ovozini deyarli eshitilmas darajaga tushiradi."), [0, 0.05, -1.7], [], (g) => {
  for (const s of [-1, 1]) {
    tube(g, [[0.95, 0.21, s * 0.34], [-1.0, 0.2, s * 0.34], [-1.3, 0.21, s * 0.45], [-2.05, 0.25, s * 0.46]], 0.035, M.steel, false, 60, 8);
    add(g, rb(0.5, 0.13, 0.22, 0.05), M.steel, -0.4, 0.2, s * 0.34);
    add(g, rb(0.55, 0.16, 0.3, 0.06), M.steel, -2.35, 0.27, s * 0.46);
    cylX(g, 0.045, 0.045, 0.22, M.chrome, -2.74, 0.29, s * 0.46);
  }
});
part('driveshaft', "Kardan vali", 'transmissiya', I("Uglerod tolali truba, kardan sharnirlari", "≈ 14 kg", "Uzatmalar qutisidan aylanma momentni orqa differensialga uzatadi. O'rtada osma podshipnik tebranishni so'ndiradi."), [0, 0.1, 1.05], ['exhaust'], (g) => {
  rod(g, [0.3, 0.43, 0], [-1.6, 0.4, 0], 0.04, M.dark, 16);
  for (const x of [0.3, -0.65, -1.6]) add(g, rb(0.06, 0.1, 0.1, 0.02), M.steel, x, 0.42, 0);
});
part('gearbox', "8 pog'onali avtomat uzatmalar qutisi", 'transmissiya', I("Alyuminiy korpus, planetar mexanizmlar", "≈ 90 kg", "ZF 8 pog'onali avtomat. GPS ma'lumotiga qarab oldindan kerakli uzatmani tanlaydi (Satellite Aided Transmission)."), [-0.2, 0.8, 0], ['driveshaft', 'exhaust'], (g) => {
  const a = new THREE.CylinderGeometry(0.13, 0.21, 0.3, 32); a.rotateZ(Math.PI / 2); add(g, a, M.cast, 1.13, 0.46, 0);
  cylX(g, 0.13, 0.13, 0.53, M.cast, 0.715, 0.44, 0);
  const c = new THREE.CylinderGeometry(0.06, 0.12, 0.15, 24); c.rotateZ(Math.PI / 2); add(g, c, M.cast, 0.375, 0.43, 0);
  add(g, rb(0.4, 0.06, 0.2, 0.02), M.dark, 0.75, 0.32, 0);
});
part('rearDiff', "Orqa differensial", 'transmissiya', I("Cho'yan korpus, gipoid uzatma", "≈ 40 kg", "Momentni ikki orqa g'ildirakka bo'lib beradi va burilishda ular har xil tezlikda aylanishiga imkon beradi."), [-0.9, 0.35, 0], ['halfL', 'halfR', 'driveshaft'], (g) => {
  const s = new THREE.SphereGeometry(0.15, 24, 16); s.scale(1, 0.9, 1); add(g, s, M.cast, RX, 0.4, 0);
  cylX(g, 0.11, 0.11, 0.06, M.dark, RX - 0.14, 0.4, 0); cylX(g, 0.06, 0.07, 0.14, M.cast, RX + 0.17, 0.4, 0);
});
for (const s of [-1, 1]) part('half' + (s < 0 ? 'L' : 'R'), `Orqa yarim o'q (${side(s)})`, 'transmissiya', I("Po'lat val, SHRUS sharnirlari, rezina chang qoplamalar", "≈ 8 kg", "Differensialdan g'ildirak gupchagiga momentni uzatadi. SHRUS sharnirlar podveska harakatlanganda ham aylanishni ta'minlaydi."), [0, 0.4, s * 0.5], ['wheel' + (s < 0 ? 'RL' : 'RR')], (g) => {
  rod(g, [RX, 0.4, s * 0.15], [RX, 0.4, s * 0.72], 0.022, M.steel);
  for (const z of [0.22, 0.66]) { const b = new THREE.CylinderGeometry(0.035, 0.05, 0.1, 16); b.rotateX(Math.PI / 2); add(g, b, M.rubber, RX, 0.4, s * z); }
});
part('fuelTank', "Yoqilg'i baki (100 L)", 'elektr', I("Ko'p qatlamli polietilen, egar shaklida", "≈ 15 kg (bo'sh)", "Kardan vali ustidan o'tadigan egar shaklidagi bak. Ichida ikki yoqilg'i nasosi va sath datchiklari."), [0, 0.05, 1.7], ['exhaust', 'driveshaft'], (g) => {
  for (const s of [-1, 1]) add(g, rb(0.42, 0.2, 0.38, 0.06), M.black, -1.35, 0.4, s * 0.3);
  add(g, rb(0.3, 0.08, 0.3, 0.03), M.black, -1.35, 0.48, 0); cylX(g, 0.05, 0.05, 0.02, M.white, -1.35, 0.53, 0.3);
});
part('battery', "Akkumulyator (12 V)", 'elektr', I("AGM akkumulyator, 105 A·soat", "≈ 30 kg", "Og'irlik muvozanati uchun bagajda joylashgan. Start-stop va ko'plab elektron tizimlarni ta'minlaydi."), [-0.45, 1.35, 0.3], ['trunk'], (g) => {
  add(g, rb(0.2, 0.2, 0.34, 0.015), M.black, -2.45, 0.66, 0.52);
  cylZ(g, 0.015, 0.015, 0.03, M.copper, -2.45, 0.77, 0.4).rotation.set(0, 0, 0); add(g, rb(0.04, 0.02, 0.04, 0.005), M.red, -2.45, 0.77, 0.62);
});

/* ===== WHEELS / BRAKES / SUSPENSION ===== */
const hexGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6); hexGeo.rotateX(Math.PI / 2);
const CORNERS = [['FL', FX, -1, "Old chap"], ['FR', FX, 1, "Old o'ng"], ['RL', RX, -1, "Orqa chap"], ['RR', RX, 1, "Orqa o'ng"]];
function tireGeo(W) {
  const RO = 0.4, RI = 0.28, p = [[RI, -W * 0.9], [RI + 0.02, -W], [RO - 0.045, -W], [RO - 0.012, -W * 0.82], [RO, -W * 0.55], [RO, W * 0.55], [RO - 0.012, W * 0.82], [RO - 0.045, W], [RI + 0.02, W], [RI, W * 0.9]];
  const g = new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 72); g.rotateX(Math.PI / 2); return g;
}
for (const [c, x, s, nm] of CORNERS) {
  const rear = c[0] === 'R', W = rear ? 0.145 : 0.13, zc = s * 0.86, face = s * W * 0.72;
  part('lugs' + c, `G'ildirak boltlari, ${nm.toLowerCase()} (5 ta)`, 'gildirak', I("Xromlangan yuqori mustahkam po'lat, M14", "≈ 0.6 kg", "G'ildirakni gupchakka mahkamlaydi. Tortish momenti ≈ 140 N·m; yulduz tartibida tortiladi."), [0, 0, s * 1.8], [], (g) => {
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(g, hexGeo, M.chrome, x + Math.cos(a) * 0.062, AY + Math.sin(a) * 0.062, zc + face + s * 0.022); }
  });
  part('wheel' + c, `G'ildirak, ${nm.toLowerCase()}`, 'gildirak', I(`22" quyma alyuminiy disk, shina ${rear ? '285/35 R22' : '255/40 R22'}`, "≈ 38 kg", "Ichida ko'pik qatlamli \"jim\" shina — yo'l shovqinini kamaytiradi. Markaziy qopqoq doim tik turadi (bu modelda soddalashtirilgan)."), [0, 0, s * 1.15], ['lugs' + c], (g) => {
    const w = new THREE.Group(); w.position.set(x, AY, zc); g.add(w);
    add(w, tireGeo(W), M.rubber);
    for (const k of [-0.5, 0, 0.5]) add(w, new THREE.TorusGeometry(0.399, 0.006, 6, 72), M.black, 0, 0, k * W);
    cylZ(w, 0.27, 0.27, W * 1.7, M.dark, 0, 0, 0, 48, true);
    add(w, new THREE.TorusGeometry(0.272, 0.012, 10, 72), M.chrome, 0, 0, face);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const sp = add(w, rb(0.2, 0.024, 0.03, 0.01), M.chrome, Math.cos(a) * 0.17, Math.sin(a) * 0.17, face - s * 0.012); sp.rotation.z = a; }
    cylZ(w, 0.085, 0.09, 0.05, M.chrome, 0, 0, face - s * 0.01);
    cylZ(w, 0.045, 0.045, 0.012, M.gloss, 0, 0, face + s * 0.018);
    cylZ(w, 0.047, 0.047, 0.008, M.chrome, 0, 0, face + s * 0.014);
  });
  part('brake' + c, `Tormoz mexanizmi, ${nm.toLowerCase()}`, 'gildirak', I(`Ventilyatsiyali disk Ø${rear ? 400 : 410} mm, ${rear ? '1' : '6'} porshenli suport`, "≈ 22 kg", "Suport kolodkalarni diskka siqadi. Ventilyatsiyali disk ichidagi kanallar issiqlikni tez chiqaradi."), [0, 0.1, s * 0.75], ['wheel' + c], (g) => {
    const w = new THREE.Group(); w.position.set(x, AY, zc); g.add(w);
    cylZ(w, 0.2, 0.2, 0.034, M.disc, 0, 0, -s * 0.02, 48); cylZ(w, 0.09, 0.09, 0.07, M.steel, 0, 0, s * 0.01);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cylZ(w, 0.007, 0.007, 0.06, M.steel, Math.cos(a) * 0.062, Math.sin(a) * 0.062, s * 0.04, 8); }
    const th = 2.5; const cl = add(w, rb(0.08, 0.2, 0.09, 0.025), M.dark, Math.cos(th) * 0.17, Math.sin(th) * 0.17, -s * 0.02); cl.rotation.z = th;
  });
  part('susp' + c, `${nm} podveska (pnevmo)`, 'shassi', I("Soxta alyuminiy richaglar, pnevmo-yostiq, adaptiv amortizator", "≈ 28 kg", rear ? "Ko'p richagli (5-link) orqa podveska va havo yostiqchasi. Orqa g'ildirak kichik burchakka buriladi (to'rt g'ildirakli boshqaruv)." : "Qo'sh ko'ndalang richagli old podveska. Kamera yo'lni oldindan skanerlaydi va amortizatorlarni chuqurchaga tayyorlaydi (\"sehrli gilam\" yurishi)."), [0, 0.3, s * 0.42], ['brake' + c], (g) => {
    add(g, rb(0.09, 0.42, 0.07, 0.02), M.alu, x, 0.45, s * 0.74);
    if (!rear) {
      rod(g, [x + 0.17, 0.74, s * 0.45], [x, 0.7, s * 0.71], 0.018, M.alu); rod(g, [x - 0.17, 0.74, s * 0.45], [x, 0.7, s * 0.71], 0.018, M.alu);
      rod(g, [x + 0.22, 0.27, s * 0.33], [x, 0.25, s * 0.74], 0.022, M.alu); rod(g, [x - 0.22, 0.27, s * 0.33], [x, 0.25, s * 0.74], 0.022, M.alu);
    } else {
      for (const [ax, ay, bx, by] of [[0.25, 0.3, 0.03, 0.27], [-0.25, 0.3, -0.03, 0.27], [0.2, 0.68, 0.03, 0.66], [-0.2, 0.68, -0.03, 0.66], [-0.3, 0.42, -0.1, 0.42]]) rod(g, [x + ax, ay, s * 0.35], [x + bx, by, s * 0.73], 0.018, M.alu);
    }
    rod(g, [x, 0.28, s * 0.6], [x, 0.66, s * 0.61], 0.028, M.steel);
    cylX(g, 0.075, 0.075, 0.2, M.rubber, x, 0.76, s * 0.61).rotation.set(0, 0, 0);
    add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 24), M.alu, x, 0.88, s * 0.61);
  });
}
part('steeringRack', "Rul reykasi (elektr kuchaytirgichli)", 'shassi', I("Alyuminiy korpus, elektr motor", "≈ 14 kg", "Rul aylanishini g'ildiraklarning burilishiga aylantiradi; elektr kuchaytirgich past tezlikda rulni yengil qiladi."), [-0.3, 0.3, 0], ['suspFL', 'suspFR'], (g) => {
  rod(g, [FX - 0.28, 0.3, -0.42], [FX - 0.28, 0.3, 0.42], 0.035, M.alu);
  cylX(g, 0.05, 0.05, 0.14, M.dark, FX - 0.36, 0.32, -0.2);
  for (const s of [-1, 1]) { const b = new THREE.CylinderGeometry(0.03, 0.045, 0.1, 14); b.rotateX(Math.PI / 2); add(g, b, M.rubber, FX - 0.28, 0.3, s * 0.47); rod(g, [FX - 0.28, 0.3, s * 0.5], [FX - 0.12, 0.32, s * 0.72], 0.012, M.steel); }
});
part('frontStab', "Old stabilizator", 'shassi', I("Prujina po'lati, elektr faol", "≈ 7 kg", "Burilishda kuzov og'ishini kamaytiradi; to'g'ri yo'lda bo'shatiladi — yurish yumshoqroq bo'ladi."), [-0.4, 0.2, 0], ['suspFL', 'suspFR'], (g) => {
  tube(g, [[FX + 0.06, 0.34, -0.7], [FX - 0.16, 0.33, -0.52], [FX - 0.16, 0.33, 0.52], [FX + 0.06, 0.34, 0.7]], 0.017, M.dark, false, 40, 8);
});
part('rearStab', "Orqa stabilizator", 'shassi', I("Prujina po'lati", "≈ 5 kg", "Orqa o'qda kuzov og'ishini kamaytiradi."), [0.4, 0.2, 0], ['suspRL', 'suspRR'], (g) => {
  tube(g, [[RX - 0.06, 0.34, -0.7], [RX + 0.18, 0.33, -0.52], [RX + 0.18, 0.33, 0.52], [RX - 0.06, 0.34, 0.7]], 0.015, M.dark, false, 40, 8);
});
part('frontSub', "Old podramnik", 'shassi', I("Alyuminiy quyma va profil", "≈ 24 kg", "Dvigatel, rul reykasi va old podveska richaglari o'rnatiladigan rama. Kuzovga rezina tayanchlar orqali ulanadi."), [0, 0.3, 0], ['steeringRack', 'frontStab', 'engineBlock', 'oilPan', 'suspFL', 'suspFR'], (g) => {
  for (const s of [-1, 1]) add(g, rb(1.1, 0.07, 0.08, 0.02), M.black, FX - 0.05, 0.24, s * 0.36);
  for (const xx of [FX - 0.45, FX + 0.4]) add(g, rb(0.08, 0.07, 0.8, 0.02), M.black, xx, 0.24, 0);
});
part('rearSub', "Orqa podramnik va orqa rul aktuatori", 'shassi', I("Alyuminiy, elektr aktuator", "≈ 30 kg", "Orqa podveska va differensial tayanchi. Elektr aktuator orqa g'ildiraklarni 3° gacha buradi — burilish radiusi kichrayadi."), [0, 0.3, 0], ['rearDiff', 'rearStab', 'suspRL', 'suspRR'], (g) => {
  for (const s of [-1, 1]) add(g, rb(0.9, 0.07, 0.08, 0.02), M.black, RX, 0.28, s * 0.36);
  for (const xx of [RX - 0.35, RX + 0.35]) add(g, rb(0.08, 0.07, 0.8, 0.02), M.black, xx, 0.28, 0);
  add(g, rb(0.12, 0.08, 0.24, 0.02), M.alu, RX - 0.3, 0.36, 0);
});

/* ===== BASE: aluminium spaceframe ===== */
const frame = part('frame', "Alyuminiy kuzov karkasi (spaceframe)", 'karkas', I("Alyuminiy ekstruziya, quyma tugunlar, 6 km payvand chok", "≈ 400 kg", "Avtomobilning asosi: 500 dan ortiq detal qo'lda payvandlanadi. Boshqa barcha qismlar shu karkasga o'rnatiladi, shuning uchun u ajratilmaydi."), [0, 0, 0], [], (g) => {
  for (const s of [-1, 1]) {
    add(g, rb(2.3, 0.03, 0.66, 0.01), M.alu, -0.07, 0.275, s * 0.63);
    add(g, rb(2.4, 0.16, 0.1, 0.02), M.alu, -0.08, 0.34, s * 0.92);
    add(g, rb(1.55, 0.13, 0.09, 0.02), M.alu, 2.02, 0.43, s * 0.56);
    add(g, rb(1.2, 0.13, 0.09, 0.02), M.alu, -2.25, 0.47, s * 0.6);
    add(g, rb(0.18, 0.42, 0.18, 0.03), M.alu, FX, 0.72, s * 0.62);
    add(g, rb(0.16, 0.3, 0.14, 0.03), M.alu, RX, 0.7, s * 0.66);
    cylZ(g, AR + 0.005, AR + 0.005, 0.28, M.black, FX, AY, s * 0.84, 40, true).geometry = (() => { const q = new THREE.CylinderGeometry(AR, AR, 0.28, 40, 1, true, -Math.PI / 2, Math.PI); q.rotateX(Math.PI / 2); return q; })();
    const r2 = new THREE.CylinderGeometry(AR, AR, 0.28, 40, 1, true, -Math.PI / 2, Math.PI); r2.rotateX(Math.PI / 2); add(g, r2, M.black, RX, AY, s * 0.84);
    add(g, sideSurf(0.03, 0.1, s, 0, 1, 0.99, 4, 8), M.gloss);
  }
  const tn = new THREE.CylinderGeometry(0.3, 0.3, 2.42, 32, 1, true, -Math.PI / 2, Math.PI); tn.rotateZ(Math.PI / 2); add(g, tn, M.alu, -0.09, 0.29, 0);
  add(g, rb(0.03, 0.74, 1.84, 0.01), M.alu, 1.12, 0.67, 0);
  add(g, rb(1.0, 0.03, 1.8, 0.01), M.alu, -1.75, 0.6, 0);
  add(g, rb(0.62, 0.03, 1.8, 0.01), M.alu, -2.55, 0.55, 0);
  add(g, rb(0.03, 0.46, 1.8, 0.01), M.alu, -1.56, 0.82, 0);
  add(g, rb(0.08, 0.1, 1.3, 0.02), M.alu, 2.78, 0.45, 0);
  add(g, rb(0.08, 0.1, 1.3, 0.02), M.alu, -2.8, 0.47, 0);
});
frame.removable = false;

/* ---------------- Relations ---------------- */
function finalize(car) {
  for (const p of car.parts) p.under = [];
  for (const p of car.parts) for (const b of p.blockers) car.byId[b].under.push(p);
  car.movable = car.parts.filter((p) => p.removable);
}
finalize(cur);
const removed = () => movable.filter((p) => p.target === 1).length;
const attachedBlockers = (p) => p.blockers.map((b) => byId[b]).filter((b) => b.target === 0);
const missingBelow = (p) => p.under.filter((q) => q.target === 1);
const canRemove = (p) => p.removable && attachedBlockers(p).length === 0;
const canInstall = (p) => missingBelow(p).length === 0;

/* ---------------- State / UI ---------------- */
let strict = true, selected = null, hovered = null, history = [], game = null, busyTimer = null;
const toastEl = $('#toast');
let toastT;
function toast(msg, kind = '') { toastEl.textContent = msg; toastEl.className = 'show ' + kind; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.className = ''), 2600); }
let flashUntil = 0, flashList = [];
function flash(list) { flashList = list.map((p) => p.group); flashUntil = performance.now() + 1500; }

function setTarget(p, v, record = true) {
  if (p.target === v) return;
  p.target = v;
  if (record) { if (v === 1) history.push(p); else history = history.filter((q) => q !== p); }
  refreshUI();
}
function tryToggle(p) {
  if (!p.removable) { toast("Karkas — asos. U ajratilmaydi.", 'warn'); return false; }
  if (p.target === 0) {
    const bl = attachedBlockers(p);
    if (strict && bl.length) { toast("Avval ajrating: " + bl.map((b) => b.name).join(', '), 'warn'); flash(bl); return false; }
    setTarget(p, 1); return true;
  } else {
    const mb = missingBelow(p);
    if (strict && mb.length) { toast("Avval joyiga qo'ying: " + mb.map((b) => b.name).join(', '), 'warn'); flash(mb); return false; }
    setTarget(p, 0); return true;
  }
}
function waves(dir) {
  // dir 1: disassemble order, 0: assemble order
  const sim = new Map(parts.map((p) => [p, p.target]));
  const out = [];
  for (;;) {
    const w = movable.filter((p) => sim.get(p) !== dir && (dir === 1
      ? p.blockers.every((b) => sim.get(byId[b]) === 1)
      : p.under.every((q) => sim.get(q) === 0)));
    if (!w.length) break;
    w.forEach((p) => sim.set(p, dir)); out.push(w);
  }
  return out;
}
function runWaves(dir, gap = 380, done) {
  clearInterval(busyTimer);
  const ws = waves(dir); let i = 0;
  if (dir === 1 && camera.position.distanceTo(controls.target) < 12) tweenCam(camera.position.clone().sub(controls.target).setLength(13).add(V(0, 0.9, 0)), V(0, 1.0, 0));
  busyTimer = setInterval(() => {
    if (i >= ws.length) { clearInterval(busyTimer); done && done(); return; }
    ws[i++].forEach((p) => setTarget(p, dir));
  }, gap);
}
function stepNext() {
  const p = movable.find((q) => q.target === 0 && canRemove(q));
  if (!p) return toast("Hamma qismlar ajratilgan!");
  setTarget(p, 1); select(p);
}
function stepPrev() {
  const p = history[history.length - 1];
  if (!p) return toast("Qaytariladigan qadam yo'q");
  if (!canInstall(p)) { const alt = [...history].reverse().find(canInstall); if (alt) { setTarget(alt, 0); select(alt); } return; }
  setTarget(p, 0); select(p);
}

/* parts list */
const listEl = $('#plist');
const rowOf = {};
function buildList() {
  listEl.innerHTML = '';
  for (const key of Object.keys(SYS)) {
    const ps = parts.filter((p) => p.sys === key); if (!ps.length) continue;
    const sec = document.createElement('details'); sec.open = key === 'kuzov'; sec.className = 'grp';
    const sm = document.createElement('summary'); sm.innerHTML = `<span>${SYS[key]}</span><b data-k="${key}"></b>`; sec.appendChild(sm);
    for (const p of ps) {
      const r = document.createElement('button'); r.className = 'row'; r.innerHTML = `<i></i><span>${p.name}</span>`;
      r.onclick = () => select(p, true); r.ondblclick = () => tryToggle(p);
      r.onmouseenter = () => { hovered = p; }; r.onmouseleave = () => { hovered = null; };
      sec.appendChild(r); rowOf[p.id] = r;
    }
    listEl.appendChild(sec);
  }
}
$('#search').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  for (const p of parts) rowOf[p.id].style.display = !q || p.name.toLowerCase().includes(q) ? '' : 'none';
  document.querySelectorAll('.grp').forEach((d) => { if (q) d.open = true; });
});

function refreshUI() {
  for (const p of parts) {
    const r = rowOf[p.id]; if (!r) continue;
    r.classList.toggle('off', p.target === 1); r.classList.toggle('sel', p === selected);
    r.classList.toggle('locked', p.target === 0 && !canRemove(p));
  }
  for (const key of Object.keys(SYS)) { const b = document.querySelector(`b[data-k="${key}"]`); if (!b) continue; const ps = parts.filter((p) => p.sys === key && p.removable); b.textContent = ps.length ? `${ps.filter((p) => p.target === 1).length}/${ps.length}` : 'asos'; }
  const n = removed(); $('#pcount').textContent = `${n} / ${movable.length}`; $('#pbar').style.width = (n / movable.length * 100) + '%';
  renderInfo();
  if (game) gameCheck();
}

const infoEl = $('#info');
function renderInfo() {
  const p = selected;
  if (!p) {
    infoEl.innerHTML = curCar.specs + `<dl class="specs"><dt>Qismlar</dt><dd>${movable.length} + asos</dd></dl><p class="credit">${curCar.credit}</p>`;
    return;
  }
  const bl = attachedBlockers(p), mb = missingBelow(p);
  const state = !p.removable ? 'Asos' : p.target === 1 ? 'Ajratilgan' : "O'rnatilgan";
  let dep = '';
  if (p.removable && p.target === 0 && bl.length) dep = `<div class="dep warn">Ajratish uchun avval: ${bl.map((b) => `<a data-id="${b.id}">${b.name}</a>`).join(', ')}</div>`;
  if (p.target === 1 && mb.length) dep = `<div class="dep warn">Joyiga qo'yish uchun avval: ${mb.map((b) => `<a data-id="${b.id}">${b.name}</a>`).join(', ')}</div>`;
  infoEl.innerHTML = `<div class="kicker">${SYS[p.sys]}</div><h2>${p.name}</h2>
    <span class="pill ${p.target === 1 ? 'o' : 'g'}">${state}</span>
    <p>${p.info.desc}</p>
    <dl class="specs"><dt>Material</dt><dd>${p.info.mat}</dd><dt>Massa</dt><dd>${p.info.mass}</dd></dl>
    ${dep}
    <div class="btns">${p.removable ? `<button class="gold" id="tgl">${p.target === 1 ? "Joyiga qo'yish" : 'Ajratish'}</button>` : ''}<button id="foc">Yaqinlashtirish</button><button id="cls">✕</button></div>`;
  $('#tgl') && ($('#tgl').onclick = () => { if (game) gameClick(p); else tryToggle(p); });
  $('#foc').onclick = () => focusPart(p);
  $('#cls').onclick = () => select(null);
  infoEl.querySelectorAll('a[data-id]').forEach((a) => (a.onclick = () => select(byId[a.dataset.id], true)));
}
function select(p, scroll) {
  selected = p; selPass.selectedObjects = p ? [p.group] : [];
  refreshUI();
  if (p && scroll) { const r = rowOf[p.id]; r.closest('details').open = true; r.scrollIntoView({ block: 'nearest' }); }
  document.body.classList.toggle('has-sel', !!p);
}

/* camera tween */
let camTween = null;
function tweenCam(pos, tgt, dur = 0.9) { camTween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, k: 0, dur }; }
function focusPart(p) {
  const b = new THREE.Box3().setFromObject(p.group), c = b.getCenter(V()), sz = b.getSize(V()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  tweenCam(c.clone().addScaledVector(dir, Math.max(1.4, sz * 1.8)), c);
}
const PRESETS = {
  umumiy: [V(7.4, 2.7, 6.6), V(0, 0.75, 0)], old: [V(7.2, 1.3, 0.01), V(0, 0.7, 0)], yon: [V(0.01, 1.4, 8), V(0, 0.7, 0)],
  yuqori: [V(0.01, 10, 0.4), V(0, 0.5, 0)], dvigatel: [V(3.6, 2.6, 1.8), V(1.8, 0.7, 0)], salon: [V(-0.3, 2.6, 2.4), V(0, 0.8, 0)],
};

/* toolbar */
$('#btnExplode').onclick = () => { if (game) return; runWaves(1); };
$('#btnAssemble').onclick = () => { if (game) return; runWaves(0); };
$('#btnNext').onclick = () => !game && stepNext();
$('#btnPrev').onclick = () => !game && stepPrev();
$('#tStrict').onchange = (e) => { strict = e.target.checked; };
let xray = false;
function applyXray() {
  for (const car of Object.values(cars)) {
    for (const m of car.paintMats) { m.transparent = xray; m.opacity = xray ? 0.12 : 1; m.depthWrite = !xray; m.needsUpdate = true; }
    for (const m of car.glassMats) { if (m.transmission) { m.userData.tr ??= m.transmission; m.transmission = xray ? 0 : m.userData.tr; m.transparent = xray; m.opacity = xray ? 0.08 : 1; m.needsUpdate = true; } else m.opacity = xray ? 0.1 : 0.45; }
  }
}
$('#tXray').onchange = (e) => { xray = e.target.checked; applyXray(); };
$('#tRotate').onchange = (e) => { controls.autoRotate = e.target.checked; };
document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => { const [p, t] = PRESETS[b.dataset.cam]; tweenCam(p.clone(), t.clone()); }));
document.querySelectorAll('[data-paint]').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('[data-paint]').forEach((x) => x.classList.remove('on')); b.classList.add('on');
  for (const car of Object.values(cars)) for (const m of car.paintMats) m.color.set(b.dataset.paint);
  M.paint.metalness = b.dataset.paint === '#e9e8e3' ? 0.2 : 0.55;
}));
$('#togglePanel').onclick = () => document.body.classList.toggle('show-list');

/* ---------------- Game: reassemble ---------------- */
function startGame() {
  select(null);
  runWaves(1, 90, () => {
    game = { t0: performance.now(), mistakes: 0, hints: 0 };
    document.body.classList.add('in-game');
    toast("Ajratilgan qismlarni to'g'ri tartibda bosib, mashinani qayta yig'ing!");
  });
}
function gameClick(p) {
  if (!p.removable || p.target === 0) return;
  const mb = missingBelow(p);
  if (mb.length) { game.mistakes++; toast("Hali erta! Avval: " + mb.slice(0, 3).map((b) => b.name).join(', '), 'warn'); flash(mb); return; }
  setTarget(p, 0); select(p);
}
function gameCheck() {
  const left = removed();
  $('#gLeft').textContent = left; $('#gMiss').textContent = game.mistakes;
  if (left === 0) {
    const sec = (performance.now() - game.t0) / 1000 + game.hints * 10;
    const stars = game.mistakes <= 3 && sec < 240 ? 3 : game.mistakes <= 10 ? 2 : 1;
    $('#winText').innerHTML = `Vaqt: <b>${fmt(sec)}</b> · Xatolar: <b>${game.mistakes}</b> · Maslahatlar: <b>${game.hints}</b>`;
    $('#winStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    game = null; document.body.classList.remove('in-game'); $('#win').classList.add('show');
  }
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
$('#btnGame').onclick = () => { if (!game) startGame(); };
$('#gHint').onclick = () => { if (!game) return; game.hints++; const ok = movable.filter((p) => p.target === 1 && canInstall(p)); flash(ok); toast("Hozir o'rnatish mumkin: " + ok.slice(0, 4).map((p) => p.name).join(', ') + (ok.length > 4 ? '…' : '')); };
$('#gQuit').onclick = () => { game = null; document.body.classList.remove('in-game'); runWaves(0, 200); };
$('#winClose').onclick = () => $('#win').classList.remove('show');


/* ---------------- Car switching ---------------- */
function activate(key) {
  const car = cars[key]; if (!car) return;
  clearInterval(busyTimer);
  if (game) { game = null; document.body.classList.remove('in-game'); }
  for (const c of Object.values(cars)) c.root.visible = c === car;
  curCar = car; parts = car.parts; byId = car.byId; movable = car.movable; carRoot = car.root; history = [];
  hovered = null; selected = null; selPass.selectedObjects = [];
  $('#brandTitle').textContent = car.title;
  document.querySelectorAll('[data-car]').forEach((b) => b.classList.toggle('on', b.dataset.car === key));
  buildList(); select(null);
  tweenCam(PRESETS.umumiy[0].clone(), PRESETS.umumiy[1].clone());
}

/* ---------------- Realistic concept car (glTF, CC-BY 4.0) ---------------- */
const CI = (mat, mass, desc) => I(mat, mass, desc);
const sideName = (c) => (c.endsWith('L') ? 'chap' : "o'ng");
function conceptDefs() {
  const D = [
    ['wipers', "Oyna tozalagichlar", 'kuzov', ['BodyWindshieldWipers', 'BodyWindshieldWipersBase'], [], [0.6, 1.6, 0], CI("Po'lat richag, rezina cho'tka", "≈ 2 kg", "Elektr motor bilan harakatlanadigan ikki cho'tka; yomg'ir datchigi tezlikni avtomatik tanlaydi.")],
    ['hood', "Kapot", 'kuzov', ['BodyHood', 'BodyHoodInterior01', 'BodyHoodInterior02', 'BodyHoodUnder', 'BodyHoodTopgrill'], [], [1.3, 1.9, 0], CI("Uglerod tola + alyuminiy, ko'p qatlamli lak", "≈ 12 kg", "Old bo'linmani yopadi; ichki tomonida qattiqlik qovurg'alari va havo kanali panjarasi bor.")],
    ['headlights', "Old faralar (LED)", 'yorug', ['BodyHeadlights'], ['hood'], null, CI("LED modullar, polikarbonat linza", "≈ 5 kg", "Ingichka LED chiziqli faralar: yaqin/uzoq nur va kunduzgi chiroq bitta korpusda.")],
    ['windshield', "Old oyna", 'kuzov', ['BodyWindshield', 'BodyWindshieldGasket'], ['wipers', 'hood'], [0.9, 2.2, 0], CI("Laminatlangan shisha, rezina zichlagich", "≈ 16 kg", "Ikki qatlamli xavfsiz shisha: sinsa ham bo'laklari plyonkada ushlanib qoladi. Kuzov qattiqligining bir qismi.")],
    ['roof', "Tom paneli", 'kuzov', ['BodyRoofPanel'], ['windshield'], [0, 2.7, 0], CI("Uglerod tola", "≈ 6 kg", "Yengil uglerod tolali tom — og'irlik markazini pasaytiradi.")],
    ['rearWindow', "Orqa oyna", 'kuzov', ['BodyRearwindow'], [], [-1.0, 2.2, 0], CI("Toblangan shisha", "≈ 7 kg", "Orqa ko'rinish oynasi; ichida isitgich iplari.")],
    ['rearSideWin', "Orqa yon oynalar", 'kuzov', ['BodyWindowsRearSides'], [], [-0.6, 1.8, 0], CI("Toblangan shisha", "≈ 4 kg", "Kabina orqasidagi qo'zg'almas yon oynalar.")],
    ['taillights', "Orqa chiroqlar", 'yorug', ['BodyTaillights', 'BodyTaillightsPanels', 'BodyTurnsignalsRear'], [], [-1.4, 0.7, 0], CI("LED, akril", "≈ 4 kg", "Butun kenglik bo'ylab LED chiziq: gabarit, tormoz va burilish signallari.")],
    ['rearInner', "Orqa bo'lim ichki panellari", 'salon', ['InteriorRearHatch', 'InteriorRearPanels'], ['rearWindow'], [-1.2, 1.5, 0], CI("Kompozit, gilam qoplama", "≈ 8 kg", "Orqa bagaj/dvigatel bo'limini salondan ajratuvchi panellar.")],
    ['rearBody', "Orqa kuzov paneli", 'kuzov', ['BodyRearPanelsColor1'], ['rearWindow', 'rearSideWin', 'taillights', 'rearInner'], [-1.9, 0.9, 0], CI("Uglerod tola, lak", "≈ 15 kg", "Orqa qanotlar va orqa yuzni birlashtirgan katta panel; diffuzor tomon havoni yo'naltiradi.")],
    ['seats', "O'rindiqlar (2 ta)", 'salon', ['InteriorSeatsColor1', 'InteriorSeatsColor2', 'InteriorSeatsFrame1', 'InteriorSeatsFrame2'], ['roof'], [0, 1.9, 0], CI("Charm/alkantara, uglerod karkas", "≈ 30 kg", "Sport o'rindiqlar: yon tayanchlar burilishda tanani ushlab turadi; karkas uglerod tolali.")],
    ['steeringWheel', "Rul g'ildiragi", 'salon', ['InteriorSteeringCylinder', 'InteriorSteeringHandleL', 'InteriorSteeringHandleR'], ['roof'], [0.3, 1.7, -0.3], CI("Charm, alyuminiy lepestoklar", "≈ 3 kg", "Rul va uzatmalarni almashtirish lepestoklari; markazida havo yostiqchasi.")],
    ['display', "Asboblar displeyi", 'salon', ['InteriorSteeringDash'], ['steeringWheel'], null, CI("Raqamli ekran", "≈ 2 kg", "Tezlik, aylanish va navigatsiya ko'rsatkichlari chiqadigan haydovchi displeyi.")],
    ['column', "Rul kolonkasi", 'salon', ['InteriorSteeringBase', 'InteriorSteeringDashColumn'], ['steeringWheel'], null, CI("Po'lat val, kardan sharnirlar", "≈ 6 kg", "Rul aylanishini rul reykasiga uzatadi; zarbada buklanadi.")],
    ['pedals', "Pedallar", 'salon', ['InteriorPedalAccel', 'InteriorPedalAccelArm', 'InteriorPedalBrake', 'InteriorPedalBrakeArm'], ['column'], null, CI("Alyuminiy, rezina qoplama", "≈ 2 kg", "Gaz pedali elektron (drive-by-wire), tormoz pedali gidravlik kuchaytirgichga ulangan.")],
    ['dash', "Asboblar paneli", 'salon', ['InteriorDashMid', 'InteriorDashSides'], ['display', 'column', 'windshield'], [0.7, 1.6, 0], CI("Charm, kompozit karkas", "≈ 14 kg", "Ichida havo kanallari, multimedia bloki va yo'lovchi havo yostiqchasi joylashgan.")],
    ['mats', "Pol gilamlari", 'salon', ['InteriorFloormats'], ['seats', 'pedals'], null, CI("Gilam, rezina asos", "≈ 3 kg", "Polni himoya qiladi va shovqinni kamaytiradi.")],
    ['console', "Markaziy tunnel va konsol", 'salon', ['InteriorMid'], ['seats', 'dash'], null, CI("Kompozit, charm", "≈ 9 kg", "O'rindiqlar orasidagi tunnel: ichidan simlar va sovutish quvurlari o'tadi.")],
    ['engine', "Dvigatel / kuch agregati", 'dvigatel', ['Engine'], ['rearBody', 'rearInner'], null, CI("Alyuminiy korpus", "≈ 180 kg", "Avtomobilni harakatga keltiruvchi asosiy agregat; podramnikka tebranish so'ndiruvchi tayanchlar orqali o'rnatilgan.")],
  ];
  for (const s of ['L', 'R']) {
    const sn = s === 'L' ? 'chap' : "o'ng", z = s === 'L' ? -1 : 1;
    D.push(['mirror' + s, `Yon ko'zgu (${sn})`, 'kuzov', [`BodyDoor${s}Mirror`, `BodyDoor${s}MirrorColor1`, `BodyDoor${s}MirrorColor2`], [], [0.3, 1.0, z * 1.9], CI("Kompozit korpus, isitgichli oyna", "≈ 1.5 kg", "Elektr sozlanadigan va buklanadigan ko'zgu; ko'r zona ogohlantirish chirog'i bor.")]);
    D.push(['handle' + s, `Eshik tutqichi (${sn})`, 'kuzov', [`BodyDoor${s}Handle01`, `BodyDoor${s}Handle02`], [], [0, 0.7, z * 2.6], CI("Alyuminiy", "≈ 0.4 kg", "Yashirin tutqich: yaqinlashganda chiqadi, aerodinamikani buzmaydi.")]);
    D.push(['doorWin' + s, `Eshik oynasi (${sn})`, 'kuzov', [`BodyDoor${s}Window`, `BodyDoor${s}WindowGasket`], ['doorTrim' + s], [0, 1.6, z * 1.6], CI("Toblangan shisha, rezina zichlagich", "≈ 4 kg", "Eshik ochilganda biroz pastga tushadigan ramkasiz oyna.")]);
    D.push(['doorTrim' + s, `Eshik ichki qoplamasi (${sn})`, 'salon', [1, 2, 3, 4, 5, 6].map((i) => `InteriorDoor${s}0${i}`), [], [0, 0.9, z * 1.3], CI("Charm, alkantara, alyuminiy", "≈ 6 kg", "Ichki tutqich, oyna tugmalari va karman. Ostida oyna ko'targich mexanizmi joylashgan.")]);
    D.push(['door' + s, `Eshik (${sn})`, 'kuzov', [`BodyDoor${s}Color1`, `BodyDoor${s}Color2`], ['mirror' + s, 'handle' + s, 'doorWin' + s, 'doorTrim' + s], [0, 0.4, z * 2.2], CI("Uglerod tola + alyuminiy, yon zarba to'sini", "≈ 22 kg", "Ichida yon zarbadan himoyalovchi to'sin va eshik qulfi joylashgan.")]);
  }
  D.push(['sidePanels', "Yon panellar va ostonalar", 'kuzov', ['BodyPanelsColor2'], ['doorL', 'doorR'], null, CI("Uglerod tola", "≈ 10 kg", "Eshiklar ostidagi qora panellar — havoni orqa radiatorlarga yo'naltiradi.")]);
  D.push(['pillars', "Ustunlar va kabina ramkasi", 'kuzov', ['BodyPillars'], ['roof', 'windshield', 'rearWindow', 'rearSideWin', 'doorWinL', 'doorWinR'], [0, 2.3, 0], CI("Yuqori mustahkam po'lat", "≈ 20 kg", "A va C ustunlar: ag'darilishda kabinani himoya qiladi.")]);
  D.push(['cage', "Xavfsizlik karkasi va pol", 'salon', ['InteriorCage', 'InteriorPillar', 'InteriorFloor'], ['console', 'mats', 'seats', 'pillars', 'sidePanels'], [0, 1.3, 0], CI("Uglerod tolali monokok", "≈ 70 kg", "Kabinaning ichki qobig'i va pol — haydovchini o'rab turuvchi qattiq kapsula.")]);
  const WN = { FrontL: "old chap", FrontR: "old o'ng", RearL: "orqa chap", RearR: "orqa o'ng" };
  for (const c of Object.keys(WN)) {
    const nm = WN[c];
    D.push(['tire' + c, `Shina, ${nm}`, 'gildirak', [`@tire:Wheel${c}`], [], null, CI("Rezina aralashma, po'lat kord", "≈ 12 kg", "Past profilli sport shina; protektor naqshi suvni chetga chiqarib, aquaplaningni kamaytiradi.")]);
    D.push(['rim' + c, `Disk (quyma), ${nm}`, 'gildirak', [`Wheel${c}Rim`], ['tire' + c], null, CI("Zarb bilan shakllangan alyuminiy", "≈ 11 kg", "Yengil diskning ochiq parraklari tormozlarni sovutadi.")]);
    D.push(['pad' + c, `Tormoz suporti, ${nm}`, 'gildirak', [`Wheel${c}BrakePad`], ['rim' + c], null, CI("Alyuminiy monoblok, ko'p porshenli", "≈ 4 kg", "Porshenlar kolodkalarni diskka siqadi — harakat energiyasi issiqlikka aylanadi.")]);
    D.push(['disc' + c, `Tormoz diski, ${nm}`, 'gildirak', [`Wheel${c}BrakeDisc`], ['pad' + c], null, CI("Keramik-uglerod (ventilyatsiyali)", "≈ 6 kg", "Ichidagi kanallar havo o'tkazib, disk qizib ketishining oldini oladi.")]);
  }
  D.push(['axles', "O'qlar va yarim o'qlar", 'transmissiya', ['Axles'], ['engine', 'discFrontL', 'discFrontR', 'discRearL', 'discRearR'], [0, 0.35, 0], CI("Po'lat, SHRUS sharnirlar", "≈ 30 kg", "Agregatdan g'ildiraklarga aylanish momentini uzatadi.")]);
  return D;
}
async function loadConcept(onProgress) {
  const gltf = await new GLTFLoader().loadAsync('models/konsept.glb', (e) => e.total && onProgress && onProgress(e.loaded / e.total));
  const model = gltf.scene;
  for (const n of ['License_Plate', 'InteriorSteeringEmblem']) { const o = model.getObjectByName(n); if (o) o.removeFromParent(); }
  model.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model), size = box.getSize(V());
  if (size.z > size.x) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true); box.setFromObject(model); size = box.getSize(V());
  model.scale.setScalar(4.7 / size.x);
  model.updateMatrixWorld(true); box.setFromObject(model);
  const c = box.getCenter(V()); model.position.set(-c.x, 0.06 - box.min.y, -c.z); model.updateMatrixWorld(true);
  const hc = new THREE.Box3().setFromObject(model.getObjectByName('BodyHood')).getCenter(V());
  if (hc.x < 0) { model.rotation.y += Math.PI; model.position.x *= -1; model.position.z *= -1; model.updateMatrixWorld(true); }
  const paint = new Set(), glass = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (/^Paint 1/.test(m.name)) paint.add(m);
      if (m.name === 'Glass') { glass.add(m); m.thickness = 0.002; }
      if (m.name === 'Hardware') { m.emissive.set(0); m.emissiveMap = null; m.needsUpdate = true; }
      if (m.map) m.map.anisotropy = 8;
    }
  });
  const car = beginCar('konsept', {
    y: 0, title: "Realistik sport-kar", paintMats: [...paint], glassMats: [...glass],
    credit: `3D model: "Car Concept" — Eric Chadwick / Darmstadt Graphics Group, <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">CC-BY 4.0</a> (asos: Unity Fan, CC0). Logotiplar olib tashlangan.`,
    specs: `<div class="kicker">Umumiy ma'lumot</div><h2>Realistik sport-kar</h2>
      <p class="muted">Professional 3D model: haqiqiy teksturalar, lak, shisha va metall materiallari. Kuzov, salon va g'ildiraklar qismlarga ajraladi. Qismni tanlang yoki ikki marta bosib ajrating.</p>
      <dl class="specs"><dt>Turi</dt><dd>2 eshikli, 2 o'rindiqli konsept</dd><dt>Kuzov</dt><dd>Uglerod tola va alyuminiy</dd><dt>Disklar</dt><dd>Quyma, ventilyatsiyali tormozlar</dd></dl>`,
  });
  car.root.add(model); model.updateMatrixWorld(true);
  car.root.remove(model);
  const holder = new THREE.Group(); // keeps world transforms while parts are attached
  holder.add(model); model.updateMatrixWorld(true);
  const find = (n) => {
    if (n.startsWith('@tire:')) { const w = model.getObjectByName(n.slice(6)); return w && w.children.find((ch) => !ch.name.startsWith(n.slice(6))); }
    return model.getObjectByName(n);
  };
  const defs = conceptDefs();
  const objs = defs.map((d) => d[3].map(find).filter(Boolean));
  defs.forEach((d, i) => {
    const [id, name, sys, , blockers, out, info] = d;
    part(id, name, sys, info, out, blockers, (g) => { for (const o of objs[i]) g.attach(o); });
  });
  const fr = part('frame', "Asosiy kuzov va podramnik", 'karkas', CI("Uglerod tolali monokok, alyuminiy podramniklar", "≈ 150 kg", "Avtomobil asosi: boshqa barcha qismlar shunga o'rnatiladi, shuning uchun u ajratilmaydi."), [0, 0, 0], [], (g) => g.attach(model));
  fr.removable = false;
  finalize(car); car.root.visible = false;
  return car;
}

/* ---------------- Picking ---------------- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let needPick = false, mx = 0, my = 0, downX = 0, downY = 0, lastClick = 0, lastClickId = null;
const tip = $('#tip');
function pick(clientX, clientY) {
  mouse.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObject(carRoot, true);
  for (const h of hits) { if (h.object.material && h.object.material.opacity < 0.2 && h.object.material.transparent) continue; const id = h.object.userData.pid; if (id) return byId[id]; }
  return null;
}
renderer.domElement.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; needPick = e.pointerType === 'mouse'; });
renderer.domElement.addEventListener('pointerleave', () => { hovered = null; tip.style.opacity = 0; });
renderer.domElement.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
  const p = pick(e.clientX, e.clientY);
  const now = performance.now();
  if (!p) { select(null); return; }
  if (game) { gameClick(p); return; }
  if (p === lastClickId && now - lastClick < 350) { tryToggle(p); lastClickId = null; return; }
  lastClick = now; lastClickId = p; select(p, true);
});
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.key === ' ' || e.key === 'Enter') && selected) { e.preventDefault(); game ? gameClick(selected) : tryToggle(selected); }
  if (e.key === 'Escape') select(null);
  if (e.key === 'ArrowRight') stepNext();
  if (e.key === 'ArrowLeft') stepPrev();
});

/* ---------------- Loop ---------------- */
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  for (const p of parts) {
    if (p.t !== p.target) {
      p.t = p.target > p.t ? Math.min(1, p.t + dt / 0.95) : Math.max(0, p.t - dt / 0.95);
      const e = ease(p.t);
      p.group.position.copy(p.out).multiplyScalar(e);
      p.group.position.y += Math.sin(Math.PI * p.t) * 0.25;
    }
  }
  if (camTween) {
    camTween.k = Math.min(1, camTween.k + dt / camTween.dur); const e = ease(camTween.k);
    camera.position.lerpVectors(camTween.p0, camTween.p1, e); controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (camTween.k >= 1) camTween = null;
  }
  if (needPick) {
    needPick = false; const p = pick(mx, my);
    if (p !== hovered) hovered = p;
    if (p) { tip.textContent = p.name + (p.target === 1 ? ' · ajratilgan' : ''); tip.style.opacity = 1; tip.style.transform = `translate(${mx + 14}px, ${my + 14}px)`; renderer.domElement.style.cursor = 'pointer'; }
    else { tip.style.opacity = 0; renderer.domElement.style.cursor = ''; }
  }
  if (performance.now() < flashUntil) { hovPass.visibleEdgeColor.set(0xff4a3d); hovPass.selectedObjects = flashList; }
  else { hovPass.visibleEdgeColor.set(0xffffff); hovPass.selectedObjects = hovered && hovered !== selected ? [hovered.group] : []; }
  if (game) $('#gTime').textContent = fmt((performance.now() - game.t0) / 1000 + game.hints * 10);
  controls.update();
  composer.render();
  requestAnimationFrame(loop);
}
activate('sedan');
const ld = $('#loader div');
loadConcept((f) => { ld.textContent = `YUKLANMOQDA ${Math.round(f * 100)}%`; })
  .then(() => { activate('konsept'); })
  .catch((e) => { console.error(e); toast("Realistik modelni yuklab bo'lmadi — sxematik sedan ko'rsatildi", 'warn'); })
  .finally(() => $('#loader').classList.add('done'));
document.querySelectorAll('[data-car]').forEach((b) => (b.onclick = () => activate(b.dataset.car)));
requestAnimationFrame(loop);
window.__garage = { cars, activate, runWaves, select, tweenCam, PRESETS, camera, controls, get parts() { return parts; } };
