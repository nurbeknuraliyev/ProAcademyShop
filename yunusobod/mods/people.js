// people.js — pedestrians walking along raised sidewalks (w) and footpaths (f)
// Shared InstancedMeshes (3 body types), GPU walk cycle via per-instance phase.
export default async function(ctx){
try{
const THREE=ctx.THREE;
const CAP=600, RADIUS=450, DENS=1/40, TB=5000; // tile border in dm
const rnd=Math.random;
const pick=a=>a[(rnd()*a.length)|0];

// ---------------- geometry ----------------
// attributes: aPart (0 static,1 legL,2 legR,3 armL,4 armR,5/6 legs under dress), aSlot (0 skin,1 top,2 bottom,3 hair/scarf,4 shoes)
const parts=[];
function add(g,part,slot,{x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0}={}){
  g=g.toNonIndexed?g.toNonIndexed():g;
  if(g.index)g=g.toNonIndexed();
  g.deleteAttribute('uv');
  g.scale(sx,sy,sz);if(rx)g.rotateX(rx);g.translate(x,y,z);
  const n=g.attributes.position.count;
  g.setAttribute('aPart',new THREE.Float32BufferAttribute(new Float32Array(n).fill(part),1));
  g.setAttribute('aSlot',new THREE.Float32BufferAttribute(new Float32Array(n).fill(slot),1));
  parts.push(g)}
function cyl(rt,rb,y0,y1,seg=7){const g=new THREE.CylinderGeometry(rt,rb,y1-y0,seg,1);g.translate(0,(y0+y1)/2,0);return g}
function merge(){
  let n=0;for(const g of parts)n+=g.attributes.position.count;
  const out=new THREE.BufferGeometry();
  for(const [name,size] of [['position',3],['normal',3],['aPart',1],['aSlot',1]]){
    const arr=new Float32Array(n*size);let o=0;
    for(const g of parts){arr.set(g.attributes[name].array,o);o+=g.attributes[name].array.length}
    out.setAttribute(name,new THREE.BufferAttribute(arr,size))}
  out.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));
  parts.length=0;out.computeBoundingSphere();return out}
const HIP=0.88, SH=1.42;
function legs(trouser,dress){ // trouser: legs slot bottom, else skin; dress: reduced swing
  for(const s of [-1,1]){const p=(s<0?1:2)+(dress?4:0);
    add(cyl(0.068,0.052,0.08,HIP,7),p,trouser?2:0,{x:s*0.092});
    add(new THREE.BoxGeometry(0.1,0.075,0.25),p,4,{x:s*0.092,y:0.04,z:0.035})}}
function arms(sleeveLong){
  for(const s of [-1,1]){const p=s<0?3:4;
    add(cyl(0.056,0.048,1.13,SH+0.02,6),p,1,{x:s*0.225});
    add(cyl(0.046,0.04,0.86,1.14,6),p,sleeveLong?1:0,{x:s*0.228});
    add(new THREE.SphereGeometry(0.045,6,4),p,0,{x:s*0.23,y:0.83})}}
function headNeck(){
  add(cyl(0.05,0.055,1.44,1.56,6),0,0);
  add(new THREE.SphereGeometry(0.1,10,8),0,0,{y:1.645,z:0.01,sx:0.88,sy:1.12})}
function torso(r0,r1,y0,y1,slot=1){add(cyl(r1,r0,y0,y1,9),0,slot,{sz:0.62});
  add(new THREE.SphereGeometry(r1,9,5,0,Math.PI*2,0,Math.PI/2),0,slot,{y:y1,sz:0.62,sy:0.35})}
// man
legs(true);add(new THREE.BoxGeometry(0.33,0.16,0.2),0,2,{y:HIP+0.02});
torso(0.165,0.205,0.94,1.42);arms(false);headNeck();
add(new THREE.SphereGeometry(0.108,10,6,0,Math.PI*2,0,Math.PI*0.5),0,3,{y:1.66,z:-0.004,sx:0.9,sy:0.9});
const gMan=merge();
// woman, long dress + headscarf
legs(false,true);
add(cyl(0.175,0.31,0.12,1.0,10),0,2,{sz:0.88});
torso(0.15,0.185,0.98,1.40);arms(true);headNeck();
add(new THREE.SphereGeometry(0.115,10,8),0,3,{y:1.655,z:-0.028,sx:0.95,sy:1.1});
add(cyl(0.08,0.2,1.36,1.56,9),0,3,{sz:0.7,z:-0.01});
const gDress=merge();
// woman casual (long hair, trousers or skirt)
legs(true);add(new THREE.BoxGeometry(0.31,0.16,0.19),0,2,{y:HIP+0.02});
torso(0.15,0.185,0.94,1.40);arms(false);headNeck();
add(new THREE.SphereGeometry(0.112,10,6,0,Math.PI*2,0,Math.PI*0.55),0,3,{y:1.655,z:-0.01,sx:0.95,sy:1.0});
add(new THREE.BoxGeometry(0.2,0.26,0.07),0,3,{y:1.5,z:-0.085});
const gCasual=merge();
const GEOS=[gMan,gDress,gCasual];

// ---------------- material ----------------
const uTime={value:0};
function makeMat(){
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.88,metalness:0});
  m.onBeforeCompile=sh=>{
    sh.uniforms.uTime=uTime;
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
uniform float uTime;attribute float aPart;attribute float aSlot;
attribute vec3 iTop;attribute vec3 iBot;attribute vec3 iHair;attribute vec3 iSkin;attribute vec2 iWalk;
float pplAng(){ int ip=int(aPart+0.5); if(ip==0) return 0.0;
  float s=sin(uTime*iWalk.x+iWalk.y);
  float amp=ip<3?0.42:(ip<5?0.36:0.2);
  float sg=(ip==1||ip==4||ip==5)?1.0:-1.0;
  return s*amp*sg*step(0.01,iWalk.x);}
vec3 pplRot(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}`)
    .replace('#include <beginnormal_vertex>',`float pA=pplAng();vec3 objectNormal=pplRot(vec3(normal),pA);
#ifdef USE_TANGENT
vec3 objectTangent=vec3(tangent.xyz);
#endif`)
    .replace('#include <begin_vertex>',`float pPiv=(aPart<2.5||aPart>4.5)?${HIP.toFixed(2)}:${SH.toFixed(2)};
vec3 transformed=pplRot(position-vec3(0.,pPiv,0.),pA)+vec3(0.,pPiv,0.);
transformed.y+=0.022*abs(cos(uTime*iWalk.x+iWalk.y))*step(0.01,iWalk.x);`)
    .replace('#include <color_vertex>',`#include <color_vertex>
vec3 pc=iSkin; if(aSlot>0.5&&aSlot<1.5)pc=iTop; else if(aSlot<2.5&&aSlot>1.5)pc=iBot; else if(aSlot<3.5&&aSlot>2.5)pc=iHair; else if(aSlot>3.5)pc=vec3(0.06,0.055,0.05)+iBot*0.25;
vColor.rgb=pc;`)};
  m.customProgramCacheKey=()=>'ppl1';
  return m}
const mat=makeMat();
const meshes=GEOS.map(g=>{
  const geo=g.clone();
  const at={};
  for(const k of ['iTop','iBot','iHair','iSkin']){at[k]=new THREE.InstancedBufferAttribute(new Float32Array(CAP*3),3);geo.setAttribute(k,at[k])}
  at.iWalk=new THREE.InstancedBufferAttribute(new Float32Array(CAP*2),2);geo.setAttribute('iWalk',at.iWalk);
  const m=new THREE.InstancedMesh(geo,mat,CAP);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count=0;m.frustumCulled=false;m.castShadow=true;m.receiveShadow=false;m.name='people';
  m.userData.at=at;ctx.scene.add(m);return m});

// ---------------- appearance ----------------
const hex=h=>{const c=new THREE.Color(h);return [c.r,c.g,c.b]};
const SKIN=['#c99a78','#b98a68','#d6a888','#a87656','#c08e6a','#e0b496','#9c6c4e'].map(hex);
const HAIR=['#16110e','#1d1611','#2a1d14','#0f0d0c','#3a2a1e','#5a5550'].map(hex);
const M_TOP=['#f2f2ee','#eef0f2','#a9c3de','#8eaccc','#5b6f8a','#2b2d33','#7d7f84','#d8cfbd','#3d4a5c','#e8e4da','#6e4b3a','#26364d'].map(hex);
const M_BOT=['#1c1d21','#25272c','#2e3138','#1f2a3e','#3b3f46','#2c3e5c','#3a3026','#4a4e55'].map(hex);
const D_DRESS=['#5a1f2b','#1f2840','#141416','#29402f','#4e2f4f','#6b4a2f','#7a2a35','#2b4a5e','#565a5f','#8a6f55'].map(hex);
const D_TOP=D_DRESS;
const SCARF=['#ece8df','#d9cbb4','#1a1a1c','#9fb4c8','#c9a9a6','#6f6a7a','#e6dccf','#3b4a5a'].map(hex);
const W_TOP=['#efe9e2','#c43f4f','#3f6d9e','#e7c9b8','#2a2b30','#7f9c7a','#d9b45a','#8a6aa0','#f2f2f2','#5f7f9f'].map(hex);
const W_BOT=['#1d1e23','#2a3a58','#3b3f46','#5b4636','#1a1a1c','#6b6e75'].map(hex);
const K_TOP=['#d8433b','#3b7bd8','#f0c23b','#3fa35f','#ffffff','#e57fb0','#2d2f3a','#ff8c3a'].map(hex);
const K_BOT=['#2a3a58','#1d1e23','#4a6fa5','#5b4636','#3b3f46'].map(hex);
const jit=(c,a=0.06)=>{const k=1+(rnd()-0.5)*2*a;return [c[0]*k,c[1]*k,c[2]*k]};
function makeLook(){
  const r=rnd();let type,top,bot,hair,skin=jit(pick(SKIN),0.05),scale;
  if(r<0.48){type=0;top=pick(M_TOP);bot=pick(M_BOT);hair=pick(HAIR);scale=(1.66+rnd()*0.2)/1.75}
  else if(r<0.72){type=1;top=pick(D_TOP);bot=rnd()<0.6?top:pick(D_DRESS);hair=pick(SCARF);scale=(1.55+rnd()*0.15)/1.72}
  else if(r<0.9){type=2;top=pick(W_TOP);bot=pick(W_BOT);hair=pick(HAIR);scale=(1.56+rnd()*0.16)/1.72}
  else {type=rnd()<0.6?0:2;top=pick(K_TOP);bot=pick(K_BOT);hair=pick(HAIR);scale=0.62+rnd()*0.17}
  return {type,top:jit(top),bot:jit(bot),hair:jit(hair,0.04),skin,scale}}

// ---------------- paths ----------------
const tilePeople=new Map(); // key -> array of persons
function onBorder(ax,az,bx,bz){return (ax===bx&&ax%TB===0)||(az===bz&&az%TB===0)}
function buildPaths(polys,inset,y,out){
  if(!polys)return;
  for(const poly of polys){const ring=poly&&poly[0];if(!ring||ring.length<6)continue;
    let n=ring.length/2;
    if(ring[0]===ring[2*n-2]&&ring[1]===ring[2*n-1])n--;
    if(n<3)continue;
    let area=0,per=0;
    for(let i=0;i<n;i++){const j=(i+1)%n;area+=ring[2*i]*ring[2*j+1]-ring[2*j]*ring[2*i+1];per+=Math.hypot(ring[2*j]-ring[2*i],ring[2*j+1]-ring[2*i+1])}
    per/=10;if(per<12||Math.abs(area)/200<6)continue;
    const sgn=area>0?1:-1;
    // edge dirs & inward normals (metres)
    const P=[],D=[],N=[],Len=[];
    for(let i=0;i<n;i++)P.push([ring[2*i]/10,ring[2*i+1]/10]);
    for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1e-6;
      D.push([dx/l,dz/l]);Len.push(l);
      // inward normal: for CCW in (x,z) with area>0 (x->z), inward is (-dz,dx)
      N.push([-dz/l*sgn,dx/l*sgn])}
    const Q=[];
    for(let i=0;i<n;i++){const p=(i+n-1)%n;let mx=N[p][0]+N[i][0],mz=N[p][1]+N[i][1];const ml=Math.hypot(mx,mz);
      if(ml<1e-3){mx=N[i][0];mz=N[i][1]}else{mx/=ml;mz/=ml}
      const cos=Math.max(0.4,mx*N[i][0]+mz*N[i][1]);const d=inset/cos;
      Q.push([P[i][0]+mx*d,P[i][1]+mz*d])}
    // turn angle at each vertex
    const turn=[];for(let i=0;i<n;i++){const p=(i+n-1)%n;turn.push(D[p][0]*D[i][0]+D[p][1]*D[i][1])}
    const bad=[];
    for(let i=0;i<n;i++){const j=(i+1)%n;
      const cap=Len[i]<7&&turn[i]<0.55&&turn[j]<0.55;
      bad.push(cap||Len[i]<0.05||onBorder(ring[2*i],ring[2*i+1],ring[2*j],ring[2*j+1]))}
    const anyBad=bad.some(b=>b);
    if(!anyBad){const pts=Q.slice();pts.push(Q[0]);addPath(pts,true,y,out);continue}
    let s0=bad.findIndex(b=>b);
    let cur=null;
    for(let k=1;k<=n;k++){const i=(s0+k)%n;
      if(bad[i]){if(cur){addPath(cur,false,y,out);cur=null}continue}
      if(!cur)cur=[Q[i]];cur.push(Q[(i+1)%n])}
    if(cur)addPath(cur,false,y,out)}}
function addPath(pts,loop,y,out){
  const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=cum[cum.length-1];if(L<8)return;
  const path={pts,cum,L,loop,y};
  let cnt=Math.floor(L*DENS+rnd());
  for(let k=0;k<cnt;k++){
    const look=makeLook();
    const v=(1.1+rnd()*0.5)*(look.scale<0.8?0.85:1);
    out.push({path,s:rnd()*L,dir:rnd()<0.5?1:-1,v,lat:(rnd()-0.5)*0.6,seg:0,x:0,z:0,yaw:0,yawT:0,
      r:rnd(),look,freq:Math.PI*2*v/(1.35*look.scale+0.1),ph:rnd()*6.28,slot:-1,ang:0})}}

function step(p,dt){
  const P=p.path;let s=p.s+p.dir*p.v*dt;
  if(P.loop){s%=P.L;if(s<0)s+=P.L}
  else{if(s>P.L){s=2*P.L-s;p.dir=-1}if(s<0){s=-s;p.dir=1}
    // occasional spontaneous turnaround / pause-like variation
  }
  p.s=s;const c=P.cum;let i=p.seg;if(i>=c.length-1)i=c.length-2;
  while(i<c.length-2&&c[i+1]<s)i++;while(i>0&&c[i]>s)i--;p.seg=i;
  const a=P.pts[i],b=P.pts[i+1];const l=(c[i+1]-c[i])||1e-6;const t=(s-c[i])/l;
  const dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l;
  p.x=a[0]+(b[0]-a[0])*t-dz*p.lat;p.z=a[1]+(b[1]-a[1])*t+dx*p.lat;
  p.yawT=Math.atan2(dx*p.dir,dz*p.dir)}

ctx.hooks.tileBuilt.push((tile,d)=>{try{
  const out=[];
  buildPaths(d.w,1.2,0.16,out);
  buildPaths(d.f,0.8,0.065,out);
  for(const p of out){step(p,0);p.yaw=p.yawT}
  tilePeople.set(tile.key,out);dirty=true}catch(e){console.warn('people tile',e)}});
ctx.hooks.tileDisposed.push(tile=>{try{if(tilePeople.delete(tile.key))dirty=true}catch(e){}});

// ---------------- density by time ----------------
let density=1;
function densFor(h){h=((h%24)+24)%24;
  if(h<5)return 0.06;if(h<6.5)return 0.15+(h-5)/1.5*0.35;if(h<8)return 0.5+(h-6.5)/1.5*0.5;
  if(h<19)return 1;if(h<22)return 1-(h-19)/3*0.7;return 0.3-(h-22)/2*0.24}
try{density=densFor(ctx.getHour())}catch(e){}
ctx.hooks.timeChanged.push(h=>{try{const d=densFor(h);if(Math.abs(d-density)>0.01){density=d;dirty=true}}catch(e){}});

// ---------------- activation & per-frame ----------------
let active=[],dirty=true,acc=0,lastCam=new THREE.Vector3(1e9,0,0);
const cand=[];
function refresh(){
  const cp=ctx.camera.position;lastCam.copy(cp);
  const R2=RADIUS*RADIUS;cand.length=0;
  for(const arr of tilePeople.values())for(const p of arr){
    if(p.r>density)continue;const dx=p.x-cp.x,dz=p.z-cp.z;const d2=dx*dx+dz*dz;if(d2<R2){p.d2=d2;cand.push(p)}}
  if(cand.length>CAP){cand.sort((a,b)=>a.d2-b.d2);cand.length=CAP}
  for(const p of active)p.slot=-1;
  active=cand.slice();
  const cnt=[0,0,0];
  for(const p of active){const t=p.look.type,m=meshes[t],k=cnt[t]++;p.slot=k;
    const at=m.userData.at,L=p.look;
    at.iTop.array.set(L.top,k*3);at.iBot.array.set(L.bot,k*3);at.iHair.array.set(L.hair,k*3);at.iSkin.array.set(L.skin,k*3);
    at.iWalk.array[k*2]=p.freq;at.iWalk.array[k*2+1]=p.ph;p.yaw=p.yawT}
  meshes.forEach((m,t)=>{m.count=cnt[t];for(const a of Object.values(m.userData.at))a.needsUpdate=true});
  dirty=false}
let T=0;
ctx.hooks.frame.push(dt=>{try{
  const vis=!ctx.gmode;meshes.forEach(m=>m.visible=vis);if(!vis)return;
  T+=dt;uTime.value=T;
  // simulate everyone (cheap), but only write matrices for active ones
  for(const arr of tilePeople.values())for(const p of arr)step(p,dt);
  acc+=dt;
  if(dirty||acc>0.5||ctx.camera.position.distanceToSquared(lastCam)>400){acc=0;refresh()}
  const k=Math.min(1,dt*7);
  for(const p of active){
    let da=p.yawT-p.yaw;da=Math.atan2(Math.sin(da),Math.cos(da));p.yaw+=da*k;
    const m=meshes[p.look.type],e=m.instanceMatrix.array,o=p.slot*16,sc=p.look.scale,c=Math.cos(p.yaw)*sc,s=Math.sin(p.yaw)*sc;
    e[o]=c;e[o+1]=0;e[o+2]=-s;e[o+3]=0;e[o+4]=0;e[o+5]=sc;e[o+6]=0;e[o+7]=0;
    e[o+8]=s;e[o+9]=0;e[o+10]=c;e[o+11]=0;e[o+12]=p.x;e[o+13]=p.path.y;e[o+14]=p.z;e[o+15]=1}
  for(const m of meshes)if(m.count)m.instanceMatrix.needsUpdate=true;
}catch(e){console.warn('people frame',e)}});

ctx.people={meshes,tilePeople,get active(){return active.length},get total(){let n=0;for(const a of tilePeople.values())n+=a.length;return n}};
}catch(e){console.warn('people module',e)}}
