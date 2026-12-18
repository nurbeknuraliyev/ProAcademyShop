// csm.js – cascaded shadow maps so building shadows reach the horizon.
// Replaces the single follow-the-target shadow of ctx.sun with 4 CSM cascades
// (three/addons/csm/CSM.js). ctx.sun stays in the scene graph (core keeps updating its
// colour/intensity on time changes) but is made invisible so it no longer lights anything;
// its colour/intensity are mirrored into the cascade lights every frame.
import { CSM } from 'three/addons/csm/CSM.js';

export default async function (ctx) {
  const { THREE, scene, camera, renderer, sun, sunDir } = ctx;
  const N = 4, MAP = 2048, MIN_FAR = 3000, MAX_FAR = 6000;
  let maxFar = MIN_FAR, camDist = -1;

  // dynamic split: first break follows camera distance to the target (street level → tight
  // near cascade, aerial → cascades start where the ground actually is), geometric after that.
  const splits = (n, near, far, out) => {
    const b1 = THREE.MathUtils.clamp(Math.max(35, camDist * 0.55), 35, far * 0.4);
    for (let i = 1; i < n; i++) out.push((b1 * Math.pow(far / b1, (i - 1) / (n - 1))) / far);
    out.push(1);
  };

  const csm = new CSM({
    camera, parent: scene, cascades: N, maxFar, mode: 'custom', customSplitsCallback: splits,
    shadowMapSize: MAP, lightDirection: new THREE.Vector3(0, -1, 0), lightIntensity: sun.intensity || 0.0001,
    lightNear: 1, lightFar: 9000, lightMargin: 400, shadowBias: -0.0001,
  });
  ctx.csm = csm;

  // Materials that never get setupMaterial (e.g. created by another module and not yet seen)
  // would otherwise be lit once per cascade light. Patch the generic (non-CSM) branch so such
  // materials only use cascade light 0 (plus any non-CSM directional lights).
  try {
    const SC = THREE.ShaderChunk, src = SC.lights_fragment_begin;
    const at = src.indexOf('!defined( USE_CSM ) && !defined( CSM_CASCADES )');
    if (at > 0) {
      const head = src.slice(0, at), tail = src.slice(at);
      const A = 'directionalLight = directionalLights[ i ];';
      const B = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
      const ia = tail.indexOf(A), ib = tail.indexOf(B, ia);
      if (ia > 0 && ib > ia) {
        SC.lights_fragment_begin = head + tail.slice(0, ia) +
          `#if ( UNROLLED_LOOP_INDEX == 0 || UNROLLED_LOOP_INDEX >= ${N} )\n` + tail.slice(ia, ib + B.length) + '\n#endif\n' + tail.slice(ib + B.length);
      }
    }
  } catch (e) { console.warn('csm chunk patch', e) }

  // ---- material setup (chains any existing onBeforeCompile) ----
  const seen = new WeakSet(), wrapped = new WeakMap(), origKey = new WeakMap();
  const LIT = m => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial) && !m.isShaderMaterial;
  function setup(m) {
    if (!LIT(m)) return;
    if (seen.has(m) && m.onBeforeCompile === wrapped.get(m)) return;   // done and not overwritten since
    try {
      const prev = m.hasOwnProperty('onBeforeCompile') && m.onBeforeCompile !== wrapped.get(m) ? m.onBeforeCompile : null;
      if (!seen.has(m) && m.hasOwnProperty('customProgramCacheKey')) origKey.set(m, m.customProgramCacheKey);
      const ok = origKey.get(m);
      csm.setupMaterial(m);
      const csmFn = m.onBeforeCompile;
      const fn = function (shader, r) { if (prev) prev.call(this, shader, r); csmFn.call(this, shader, r) };
      m.onBeforeCompile = fn; wrapped.set(m, fn);
      const pstr = prev ? prev.toString() : '';
      m.customProgramCacheKey = () => 'csm|' + (ok ? ok.call(m) : '') + '|' + pstr;
      if (!seen.has(m)) { seen.add(m); m.addEventListener('dispose', () => csm.shaders.delete(m)) }
      m.needsUpdate = true;
    } catch (e) { console.warn('csm setup', e) }
  }
  const setupObj = o => { if (o && o.material) [].concat(o.material).forEach(setup) };
  const setupTree = root => { try { root && root.traverse(setupObj) } catch (e) {} };

  try {
    (ctx.facMats || []).forEach(setup);
    [ctx.roofMat, ctx.roofTile, ctx.tree && ctx.tree.leafM, ctx.tree && ctx.tree.trunkM, ctx.ground && ctx.ground.material].forEach(setup);
    if (ctx.mat) Object.values(ctx.mat).forEach(setup);
    setupTree(ctx.car); setupTree(scene);
  } catch (e) { console.warn('csm init', e) }

  ctx.hooks.tileBuilt.push(tile => { try { setupTree(tile.group) } catch (e) {} });

  // ---- disable the core sun as a light (keep it as a parameter source) ----
  sun.castShadow = false; sun.visible = false;

  // per-cascade bias tuned to texel size (world units)
  function tuneBias() {
    csm.lights.forEach((l, i) => {
      const sc = l.shadow.camera, texel = (sc.right - sc.left) / MAP;
      l.shadow.normalBias = THREE.MathUtils.clamp(texel * 1.4, 0.04, 4);
      l.shadow.bias = -0.00004 - 0.00002 * i;
    });
  }
  tuneBias();

  const ldir = new THREE.Vector3();
  let lastAspect = camera.aspect, lastFov = camera.fov, scanT = 0, wasNight = null;
  ctx.hooks.frame.push(dt => {
    if (ctx.gmode || (ctx.tileRoot && ctx.tileRoot.visible === false)) return;   // Google 3D mode (ctx.gmode is a snapshot, so also check tileRoot)
    try {
      // re-split when the view changes noticeably
      // view scale: distance to the orbit target, but never more than ~2x the camera height
      // (works in drive mode too, where the chase camera sits a few metres up)
      const dd = Math.max(8, Math.min(camera.position.distanceTo(ctx.controls.target) || 15, Math.abs(camera.position.y) * 2 + 10));
      const far = THREE.MathUtils.clamp(dd * 3, MIN_FAR, MAX_FAR);
      if (camDist < 0 || Math.abs(dd - camDist) > camDist * 0.15 || camera.aspect !== lastAspect || camera.fov !== lastFov || Math.abs(far - maxFar) > 200) {
        camDist = dd; maxFar = far; csm.maxFar = far; lastAspect = camera.aspect; lastFov = camera.fov;
        csm.updateFrustums(); tuneBias();
      }
      // light direction (CSM wants the direction light travels: from the sun toward the ground)
      ldir.copy(sunDir); if (ldir.y < 0.05) ldir.y = 0.05; ldir.normalize().negate();
      csm.lightDirection.copy(ldir);
      const I = sun.intensity, night = I < 0.01;
      for (const l of csm.lights) { l.intensity = I; l.color.copy(sun.color); l.shadow.autoUpdate = !night; if (night !== wasNight && !night) l.shadow.needsUpdate = true }
      wasNight = night;
      camera.updateMatrixWorld();
      csm.update();
      // catch lit materials added by other modules / later (cheap, ~1 Hz)
      scanT += dt; if (scanT > 1.2) { scanT = 0; setupTree(scene) }
    } catch (e) { console.warn('csm frame', e) }
  });
}
