// post.js – realistic post-processing (GTAO + bloom + ACES output) and a real solar position for Tashkent.
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky } from 'three/addons/objects/Sky.js';

export default async function (ctx) {
  const { THREE, scene, camera, renderer } = ctx;
  const LAT = 41.354, LON = 69.286, TZ = 5; // Tashkent, UTC+5 (no DST)
  const D2R = Math.PI / 180;

  // =====================================================================
  // 1. Real sun (NOAA solar position) – always applied
  // =====================================================================
  function tashkentDate(ms = Date.now()) { // a Date whose UTC fields are Tashkent wall-clock fields
    return new Date(ms + TZ * 3600e3);
  }
  function dayOfYear(d) { // d: Tashkent-shifted Date (use UTC getters)
    const start = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / 864e5) + 1;
  }
  // returns {elev, az} in degrees; az from north, clockwise. hour = Tashkent local decimal hour
  function solarPos(hour, doy) {
    const g = 2 * Math.PI / 365 * (doy - 1 + (hour - 12) / 24);
    const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const tst = hour * 60 + eqt + 4 * LON - 60 * TZ;      // true solar time, minutes
    const ha = (tst / 4 - 180) * D2R;                       // hour angle
    const lat = LAT * D2R;
    const cz = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
    let elev = 90 - Math.acos(Math.max(-1, Math.min(1, cz))) / D2R;
    // atmospheric refraction (approx., degrees) near horizon
    if (elev > -1) elev += 1.02 / Math.tan((elev + 10.3 / (elev + 5.11)) * D2R) / 60;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / D2R + 180 + 360) % 360;
    return { elev, az };
  }

  // own sky for the environment map (core's env sky is internal and uses the simple arc)
  const envSkyScene = new THREE.Scene();
  const envSky = new Sky(); envSky.scale.setScalar(1000); envSkyScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, envWanted = true, lastEnvT = 0;
  const su = ctx.skyUniforms;
  const sunInfo = { hour: 0, elev: 0, az: 0, day: 1, night: 0 };
  const sm = THREE.MathUtils.smoothstep;

  function applyRealSun(h, info) {
    const doy = dayOfYear(tashkentDate());
    const { elev, az } = solarPos(h, doy);
    const phi = (90 - elev) * D2R, th = az * D2R, hor = Math.sin(phi);
    ctx.sunDir.set(Math.sin(th) * hor, Math.cos(phi), -Math.cos(th) * hor);
    su.sunPosition.value.copy(ctx.sunDir);
    // re-derive lighting the same way core setTime does, but from the real elevation
    // slightly wider twilight than the core arc model: a real low winter sun still leaves a bright sky
    const day = sm(elev, -6, 10), warm = 1 - sm(elev, 2, 30), night = 1 - sm(elev, -6, 6);
    const sun = ctx.sun, hemi = ctx.hemi;
    sun.color.setHSL(.09, .9 * warm + .1, .5 + .45 * (1 - warm)); sun.intensity = 3.0 * sm(elev, -1.5, 10);
    hemi.intensity = .5 - .1 * day; hemi.color.setHSL(.6, .5 - .2 * day, .3 + .45 * day); hemi.groundColor.setHSL(.08, .3, .12 + .2 * day);
    // eye adaptation around sunrise/sunset: a low sun still gives a bright scene to the eye
    const adapt = sm(elev, -8, 0) * (1 - sm(elev, 6, 25));
    renderer.toneMappingExposure = .32 + .12 * day + .22 * adapt;
    (ctx.facMats || []).forEach(m => m.emissiveIntensity = night * 1.6);
    try {
      const car = ctx.car; if (car && car.userData && car.userData.hl) {
        car.userData.hl.emissiveIntensity = .3 + night * 4; car.userData.tl.emissiveIntensity = .3 + night * 2; car.userData.beam.intensity = night * 60;
      }
    } catch (e) { }
    if (ctx.mat) { ctx.mat.road.emissiveIntensity = ctx.mat.walk.emissiveIntensity = night * .5; }
    scene.fog.color.setHSL(.58, .25 * day + .1, .08 + .72 * day * (1 - warm * .3));
    // hand the real values to every later timeChanged hook (same object is passed to all hooks)
    if (info) { info.day = day; info.night = night; info.elev = elev; info.az = az; }
    Object.assign(sunInfo, { hour: h, elev, az, day, night });
    envWanted = true;
  }
  function refreshEnv() {
    const u = envSky.material.uniforms;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) u[k].value = su[k].value;
    u.sunPosition.value.copy(ctx.sunDir);
    const old = envRT; envRT = pmrem.fromScene(envSkyScene, 0, 1, 20000);
    scene.environment = envRT.texture; if (old) old.dispose();
    envWanted = false; lastEnvT = performance.now();
  }
  // run first so that later hooks see the corrected {day,night,elev}
  ctx.hooks.timeChanged.unshift((h, info) => { try { applyRealSun(h, info) } catch (e) { console.warn('post sun', e) } });

  // ---- "Hozirgi vaqt" (live Tashkent time) ----
  const slider = document.getElementById('time');
  let live = false, liveTimer = 0;
  function tashkentHour() { const d = tashkentDate(); return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600; }
  function setNow() {
    const h = tashkentHour();
    if (slider) slider.value = String(Math.min(+slider.max || 24, Math.max(+slider.min || 0, h)));
    ctx.setTime(h);
  }
  const nowBtn = document.createElement('button');
  nowBtn.type = 'button'; nowBtn.textContent = 'Hozirgi vaqt';
  nowBtn.title = 'Vaqtni Toshkentdagi hozirgi vaqtga qo\'yish (har daqiqada yangilanadi)';
  nowBtn.setAttribute('aria-pressed', 'false');
  function setLive(on) {
    live = on; nowBtn.classList.toggle('on', on); nowBtn.setAttribute('aria-pressed', String(on));
    clearInterval(liveTimer);
    if (on) { setNow(); liveTimer = setInterval(() => { try { setNow() } catch (e) { } }, 60e3); }
  }
  nowBtn.addEventListener('click', () => setLive(!live));
  if (slider) slider.addEventListener('input', () => { if (live) setLive(false) });

  // =====================================================================
  // 2. Post-processing
  // =====================================================================
  const defaultRender = ctx.render;
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x * pr), Math.max(1, size.y * pr), {
    type: THREE.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.setSize(size.x, size.y);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // --- GTAO (half resolution, logarithmic depth aware) ---
  const gtao = new GTAOPass(scene, camera, Math.max(1, size.x * pr / 2), Math.max(1, size.y * pr / 2));
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 1.0;
  gtao.updateGtaoMaterial({ radius: 13, distanceExponent: 1.4, thickness: 10, scale: 1.7, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // renderer uses logarithmicDepthBuffer: depth texture holds log2(1+w)/log2(far+1) – convert before reconstruction
  const logDefs = renderer.capabilities.logarithmicDepthBuffer;
  if (logDefs) {
    const fn = `
uniform float uLogNear; uniform float uLogFar;
float postLogToPersp(float d){ if(d>=1.0) return 1.0; float w=exp2(d*log2(uLogFar+1.0))-1.0; return viewZToPerspectiveDepth(-w,uLogNear,uLogFar); }
`;
    const line = 'vec4 clipSpacePosition = vec4(vec3(screenPosition, depth) * 2.0 - 1.0, 1.0);';
    for (const m of [gtao.gtaoMaterial, gtao.pdMaterial]) {
      if (!m.fragmentShader.includes(line)) { console.warn('post: GTAO shader layout changed'); continue; }
      m.uniforms.uLogNear = { value: camera.near }; m.uniforms.uLogFar = { value: camera.far };
      m.fragmentShader = m.fragmentShader
        .replace('vec3 getViewPosition(', fn + '\nvec3 getViewPosition(')
        .replace(line, 'vec4 clipSpacePosition = vec4(vec3(screenPosition, postLogToPersp(depth)) * 2.0 - 1.0, 1.0);');
      if (!m.fragmentShader.includes('#include <packing>')) m.fragmentShader = '#include <packing>\n' + m.fragmentShader;
      m.needsUpdate = true;
    }
  }
  // half-resolution buffers
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  // hide sky (and other far/huge helpers) from the AO G-buffer so the sky gets no halos
  const ov = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = () => {
    ov();
    if (ctx.sky) ctx.sky.visible = false;
    scene.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.isSpriteMaterial)) o.visible = false; });
  };
  // don't re-render the shadow map for the G-buffer pass
  const gtaoRender = gtao.render.bind(gtao);
  gtao.render = (r, w, rb, dt, mask) => {
    const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    try { if (logDefs) for (const m of [gtao.gtaoMaterial, gtao.pdMaterial]) { m.uniforms.uLogNear.value = camera.near; m.uniforms.uLogFar.value = camera.far; } gtaoRender(r, w, rb, dt, mask); }
    finally { r.shadowMap.autoUpdate = au; }
  };
  composer.addPass(gtao);

  // --- bloom (in linear HDR, before tone mapping) ---
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x * pr, size.y * pr), 0.12, 0.35, 6.0);
  composer.addPass(bloom);
  function setBloom(night) {
    // linear values before exposure (≈0.3–0.45) – lit windows are emissive*1.6, so they cross ~1 only at night
    bloom.strength = 0.10 + 0.45 * night;
    bloom.radius = 0.3 + 0.15 * night;
    bloom.threshold = THREE.MathUtils.lerp(7.0, 0.8, night);
  }
  ctx.hooks.timeChanged.push((h, info) => { try { setBloom(info && info.night != null ? info.night : 0) } catch (e) { } });

  // --- output: ACES + exposure + sRGB from the renderer settings ---
  const output = new OutputPass();
  composer.addPass(output);

  // --- subtle grade: slight vignette + tiny saturation lift (display space, after OutputPass) ---
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uSat: { value: 1.06 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float uVig;uniform float uSat;varying vec2 vUv;
      void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat);
      vec2 d=vUv-.5;float v=1.-uVig*smoothstep(.35,.85,length(d*vec2(1.,.8))*1.25);c.rgb*=v;gl_FragColor=c;}`,
  });
  composer.addPass(grade);

  // --- state / toggles ---
  let fxOn = true, aoAuto = true;
  function apply() {
    gtao.enabled = fxOn && aoAuto;
    ctx.render = fxOn ? postRender : defaultRender;
    fxBtn.classList.toggle('on', fxOn); fxBtn.setAttribute('aria-pressed', String(fxOn));
    fxBtn.title = fxOn ? (aoAuto ? 'Effektlar yoqilgan (AO, nur, rang)' : 'Effektlar yoqilgan (AO sekin kompyuter uchun o\'chirildi)') : 'Effektlar o\'chirilgan';
  }
  let lastW = 0, lastH = 0, lastPR = 0;
  function syncSize() {
    renderer.getSize(size); const p = renderer.getPixelRatio();
    if (size.x !== lastW || size.y !== lastH || p !== lastPR) {
      lastW = size.x; lastH = size.y; lastPR = p;
      composer.setPixelRatio(p); composer.setSize(size.x, size.y);
    }
  }
  function postRender() {
    if (ctx.gmode) { defaultRender(); return; } // Google tiles use toneMapped=false materials – keep plain path
    try {
      syncSize();
      if (envWanted && performance.now() - lastEnvT > 200) refreshEnv();
      else if (envRT && scene.environment !== envRT.texture) refreshEnv(); // core replaced it with its arc-based env
      composer.render();
    } catch (e) { console.warn('post render', e); fxOn = false; apply(); }
  }
  // keep env right even when effects are off
  ctx.hooks.frame.push(() => {
    try {
      if (ctx.gmode || fxOn) return;
      if (envWanted && performance.now() - lastEnvT > 200) refreshEnv();
      else if (envRT && scene.environment !== envRT.texture) refreshEnv();
    } catch (e) { }
  });
  addEventListener('resize', () => { try { syncSize() } catch (e) { } });

  const fxBtn = document.createElement('button');
  fxBtn.type = 'button'; fxBtn.textContent = 'Effektlar';
  fxBtn.addEventListener('click', () => { fxOn = !fxOn; if (fxOn) { aoAuto = true; slow = 0; } apply(); });
  try { ctx.ui.appendChild(nowBtn); ctx.ui.appendChild(fxBtn); } catch (e) { }

  // --- performance guard: AO off when frames stay > 40 ms for ~4 s ---
  let lastT = performance.now(), slow = 0, guardStart = performance.now() + 6000; // grace period while tiles load
  ctx.hooks.frame.push(() => {
    const t = performance.now(), ft = t - lastT; lastT = t;
    if (!fxOn || !gtao.enabled || t < guardStart || window.__POST_NOAUTO) { slow = 0; return; }
    if (ft > 40) slow += ft; else slow = Math.max(0, slow - ft * 2);
    if (slow > 4000) { aoAuto = false; slow = 0; apply(); console.info('post: AO o\'chirildi (kadr > 40 ms)'); }
  });

  ctx.post = { composer, gtao, bloom, output, grade, solarPos, sunInfo, setLive, get fx() { return fxOn }, setFx(v) { fxOn = !!v; if (fxOn) aoAuto = true; apply(); }, setAO(v) { aoAuto = !!v; apply(); } };
  apply();
  // re-apply current time so the real sun is used from the start
  try { ctx.setTime(ctx.getHour()); } catch (e) { console.warn(e); }
}
