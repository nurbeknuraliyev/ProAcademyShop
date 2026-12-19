// traffic.js — moving vehicle traffic along lane/centre lines (tile `m` polylines)
// Right-hand traffic, IDM-like car following, shared InstancedMesh per model, night lights.
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export default async function(ctx){
  const THREE=ctx.THREE;
  // note: ctx.drive may be a stale copied value (Object.assign evaluates getters); the player car is visible only while driving
  const driving=()=>ctx.car?!!ctx.car.visible:!!ctx.drive;
  const MAXCARS=400, SPACING=60, ROAD_Y=0.08, CONNECT=8;

  // ---------------------------------------------------------------- geometry
  const tmpC=new THREE.Color();
  function colorize(g,hex){g=g.index?g.toNonIndexed():g;g.deleteAttribute('uv');const n=g.attributes.position.count,a=new Float32Array(n*3);tmpC.set(hex);
    for(let i=0;i<n;i++){a[i*3]=tmpC.r;a[i*3+1]=tmpC.g;a[i*3+2]=tmpC.b}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g}
  // side-profile extrusion: pts [[x(len, +front), y]], width W -> car-local (front = -z)
  function prof(pts,W,bev=.05,hex='#ffffff'){
    const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));
    const g=new THREE.ExtrudeGeometry(sh,{depth:Math.max(.01,W-2*bev),bevelEnabled:bev>0,bevelThickness:bev,bevelSize:bev*.6,bevelOffset:-bev*.6,bevelSegments:2,curveSegments:2});
    g.translate(0,0,-(W-2*bev)/2);g.rotateY(Math.PI/2);return colorize(g,hex)}
  function box(x,y,z,lx,ly,lz,hex){const g=new THREE.BoxGeometry(lz,ly,lx);g.translate(z,y,-x);return colorize(g,hex)} // x along length (front +)
  function wheels(list,xs,r,w,halfT,hex='#1a1a1a',hub='#8a8d90'){
    for(const x of xs)for(const s of[-1,1]){const g=new THREE.CylinderGeometry(r,r,w,12);g.rotateZ(Math.PI/2);g.translate(s*halfT,r,-x);list.push(colorize(g,hex));
      const h=new THREE.CylinderGeometry(r*.55,r*.55,w+.02,8);h.rotateZ(Math.PI/2);h.translate(s*halfT,r,-x);list.push(colorize(h,hub))}}
  const GLASS='#1d2328', TRIM='#151618';
  function model(def){const B=[],F=[],L=[];def(B,F,L);
    return {body:mergeGeometries(B),fixed:mergeGeometries(F),lights:mergeGeometries(L)}}
  function lamps(L,front,rear,yh,yt,z,lw=.34,lh=.12){for(const s of[-1,1]){L.push(box(front,yh,s*z,.06,lh,lw,'#fff4dc'));L.push(box(rear,yt,s*z,.06,lh*1.1,lw,'#ff1a10'))}}

  const MODELS=[];
  // Uzbek fleet only: Cobalt, Nexia, Spark, Damas, Cobalt police (YPX), Damas ambulance (103) + Isuzu bus/truck (SamAuto)
  // 0: Chevrolet Cobalt 4.48 x 1.735 x 1.51 — long high-deck notchback
  const cobalt=(B,F,L)=>{
    B.push(prof([[-2.24,.34],[2.2,.34],[2.25,.52],[2.21,.72],[1.98,.8],[.98,.92],[-1.48,.98],[-2.16,1.03],[-2.25,.9],[-2.27,.52]],1.735,.07));
    F.push(prof([[-1.58,.93],[1.02,.9],[.16,1.4],[-.98,1.43],[-1.5,1.02]],1.52,.04,GLASS));
    B.push(prof([[-1.0,1.39],[.18,1.37],[.08,1.46],[-.9,1.49]],1.4,.03));
    F.push(box(2.235,.43,0,.08,.17,1.64,TRIM),box(-2.28,.45,0,.08,.16,1.64,TRIM),box(2.24,.6,0,.04,.1,.9,'#1b1c1e'),box(2.245,.66,0,.03,.03,.95,'#b8bcc0'));
    wheels(F,[1.38,-1.3],.31,.21,.75);lamps(L,2.2,-2.27,.68,.88,.62,.38,.12)};
  MODELS.push({name:'cobalt',len:4.48,wid:1.735,ht:1.51,w:34,colors:'car',...model(cobalt)});
  // 1: Chevrolet Nexia 3 (Aveo T250 sedan) 4.31 x 1.71 x 1.5 — shorter, rounder deck
  MODELS.push({name:'nexia',len:4.31,wid:1.71,ht:1.5,w:25,colors:'car',...model((B,F,L)=>{
    B.push(prof([[-2.14,.34],[2.12,.34],[2.16,.54],[2.1,.74],[1.82,.83],[.9,.93],[-1.38,.97],[-2.02,.99],[-2.15,.86],[-2.16,.5]],1.71,.08));
    F.push(prof([[-1.47,.92],[.94,.91],[.1,1.42],[-.86,1.44],[-1.38,1.0]],1.5,.05,GLASS));
    B.push(prof([[-.9,1.4],[.12,1.38],[.03,1.47],[-.8,1.5]],1.38,.04));
    F.push(box(2.14,.43,0,.08,.17,1.6,TRIM),box(-2.17,.44,0,.08,.16,1.6,TRIM),box(2.15,.62,0,.04,.1,.55,'#1b1c1e'));
    wheels(F,[1.3,-1.25],.3,.2,.73);lamps(L,2.11,-2.15,.7,.86,.6,.34,.13)})});
  // 2: Chevrolet Spark 3.64 x 1.6 x 1.52 — tall short hatch
  MODELS.push({name:'spark',len:3.64,wid:1.6,ht:1.52,w:21,colors:'car',...model((B,F,L)=>{
    B.push(prof([[-1.8,.33],[1.78,.33],[1.84,.55],[1.76,.77],[1.22,.87],[.66,.96],[-1.74,1.02],[-1.84,.8],[-1.84,.5]],1.6,.08));
    F.push(prof([[-1.7,.96],[.68,.93],[-.08,1.43],[-1.48,1.46],[-1.75,1.06]],1.42,.04,GLASS));
    B.push(prof([[-1.52,1.41],[-.1,1.39],[-.17,1.47],[-1.44,1.51]],1.3,.03));
    F.push(box(1.82,.42,0,.08,.16,1.5,TRIM),box(-1.85,.42,0,.08,.16,1.5,TRIM),box(1.83,.6,0,.04,.14,.7,'#1b1c1e'));
    wheels(F,[1.18,-1.14],.29,.19,.68);lamps(L,1.76,-1.83,.74,.88,.56,.34,.15)})});
  // 3: Daewoo/Chevrolet Damas 3.49 x 1.4 x 1.92 — microvan
  const damas=(win)=>(B,F,L)=>{
    B.push(prof([[-1.74,.3],[1.72,.3],[1.76,.95],[1.6,1.08],[-1.74,1.08]],1.4,.06));
    if(win)F.push(prof([[-1.7,1.06],[1.6,1.06],[1.22,1.74],[-1.7,1.74]],1.36,.03,GLASS));
    else{F.push(prof([[.55,1.06],[1.6,1.06],[1.22,1.74],[.55,1.74]],1.36,.03,GLASS));B.push(prof([[-1.74,1.06],[.56,1.06],[.56,1.74],[-1.74,1.74]],1.41,.03))}
    B.push(prof([[-1.74,1.72],[1.24,1.72],[1.18,1.86],[-1.72,1.88]],1.42,.05));
    B.push(prof([[.55,1.07],[.72,1.07],[.72,1.74],[.55,1.74]],1.41,0),prof([[-1.74,1.07],[-1.5,1.07],[-1.5,1.74],[-1.74,1.74]],1.41,0));
    F.push(box(1.74,.4,0,.08,.16,1.36,TRIM),box(-1.75,.4,0,.06,.14,1.36,TRIM));
    wheels(F,[1.05,-1.05],.27,.17,.6);lamps(L,1.74,-1.76,.8,.82,.52,.24,.14)};
  MODELS.push({name:'damas',len:3.49,wid:1.4,ht:1.92,w:12,colors:'van',...model(damas(true))});
  // 4: police Cobalt (YPX): white, blue side stripe, roof light bar red/blue
  MODELS.push({name:'police',len:4.48,wid:1.735,ht:1.62,w:2.5,colors:'white',...model((B,F,L)=>{cobalt(B,F,L);
    for(const sd of[-1,1]){F.push(box(-.1,.7,sd*.872,3.9,.16,.012,'#1f4fa6'),box(-.1,.61,sd*.872,3.9,.03,.012,'#2c8fd6'))}
    F.push(box(2.255,.55,0,.02,.18,1.1,'#1f4fa6'),box(-.42,1.51,0,.32,.06,1.12,'#202226'))}),
    beacons:[[box(-.42,1.58,-.3,.26,.1,.5,'#ff2418')],[box(-.42,1.58,.3,.26,.1,.5,'#2a5bff')]]});
  // 5: ambulance Damas (103 Tez yordam): white panel van, red stripe + crosses, blue/red beacons
  MODELS.push({name:'ambulance',len:3.49,wid:1.4,ht:2.0,w:1.6,colors:'white',...model((B,F,L)=>{damas(false)(B,F,L);
    for(const sd of[-1,1]){F.push(box(0,.78,sd*.712,3.45,.14,.012,'#c8161d'));F.push(box(-.6,1.4,sd*.715,.5,.14,.012,'#c8161d'),box(-.6,1.4,sd*.715,.14,.5,.012,'#c8161d'))}
    F.push(box(-1.755,1.4,0,.012,.5,.14,'#c8161d'),box(-1.755,1.4,0,.012,.14,.5,'#c8161d'),box(.95,1.9,0,.26,.05,1.0,'#202226'))}),
    beacons:[[box(.95,1.97,-.26,.22,.11,.42,'#2a5bff')],[box(.95,1.97,.26,.22,.11,.42,'#ff2418')]]});
  // 6: city bus (Isuzu/SamAuto) 11.9 x 2.5 x 3.1
  MODELS.push({name:'bus',len:11.9,wid:2.5,ht:3.1,w:4,colors:'bus',...model((B,F,L)=>{
    B.push(prof([[-5.95,.35],[5.95,.35],[5.98,1.15],[-5.95,1.15]],2.5,.08));
    F.push(prof([[-5.9,1.12],[5.98,.75],[5.98,2.65],[-5.9,2.65]],2.46,.04,GLASS));
    B.push(prof([[-5.95,2.6],[5.95,2.6],[5.85,3.0],[-5.9,3.0]],2.5,.1));
    for(const x of[-4.2,-1.6,1.0,3.6])B.push(prof([[x,1.1],[x+.18,1.1],[x+.18,2.65],[x,2.65]],2.49,0));
    B.push(prof([[-5.96,1.1],[-5.75,1.1],[-5.75,2.65],[-5.96,2.65]],2.49,0));
    F.push(box(1.5,3.1,0,2.2,.25,1.8,'#c8c8c8'));
    wheels(F,[4.0,-2.6],.5,.3,1.07);lamps(L,5.97,-5.97,.62,1.0,1.0,.36,.16)})});
  // 7: Isuzu NPR light truck 7.0 x 2.2 x 3.2
  MODELS.push({name:'truck',len:7.0,wid:2.2,ht:3.2,w:2.5,colors:'truck',...model((B,F,L)=>{
    B.push(prof([[1.6,.6],[3.5,.6],[3.52,1.35],[3.3,1.45],[1.6,1.45]],2.1,.08));
    F.push(prof([[1.6,1.42],[3.32,1.42],[3.05,2.2],[1.6,2.2]],2.04,.04,GLASS));
    B.push(prof([[1.6,2.15],[3.08,2.15],[2.95,2.45],[1.6,2.45]],2.1,.06));
    F.push(prof([[-3.5,.95],[1.5,.95],[1.5,3.2],[-3.5,3.2]],2.2,.05,'#e4e5e2'));
    F.push(box(-1.0,.75,0,5.0,.3,1.2,'#26282a'),box(3.52,.55,0,.08,.2,2.0,TRIM));
    wheels(F,[2.55,-1.9],.42,.28,.86);lamps(L,3.5,-3.52,.9,1.0,.85,.3,.16)})});

  const bodyM=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.55,roughness:.32,envMapIntensity:1.2});
  const fixedM=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.35});
  const lightM=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:true});
  const beaconM=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  // body uses per-instance colour; geometry colour attribute only to keep merge consistent
  for(const M of MODELS){M.body.deleteAttribute('color');
    const mk=(g,m,n,sh)=>{const im=new THREE.InstancedMesh(g,m,n);im.count=0;im.frustumCulled=false;im.castShadow=sh;im.receiveShadow=sh;im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);ctx.scene.add(im);return im};
    M.cap=MAXCARS;M.ib=mk(M.body,bodyM,MAXCARS,true);M.ifx=mk(M.fixed,fixedM,MAXCARS,true);M.il=mk(M.lights,lightM,MAXCARS,false);
    M.bc=(M.beacons||[]).map(gs=>{const g=mergeGeometries(gs);const im=new THREE.InstancedMesh(g,beaconM,MAXCARS);im.count=0;im.frustumCulled=false;im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);ctx.scene.add(im);return im});
    M.ib.setColorAt(0,tmpC.set('#fff'));M.ib.instanceColor.setUsage(THREE.DynamicDrawUsage);M.slots=[]}
  // night headlight pools on the road: one shared additive quad geometry per model
  const gc=document.createElement('canvas');gc.width=64;gc.height=128;{const g=gc.getContext('2d');const gr=g.createRadialGradient(32,118,4,32,90,70);
    gr.addColorStop(0,'rgba(255,240,205,1)');gr.addColorStop(.45,'rgba(255,225,170,.45)');gr.addColorStop(1,'rgba(255,220,160,0)');g.fillStyle=gr;g.fillRect(0,0,64,128)}
  const glowTex=new THREE.CanvasTexture(gc);glowTex.colorSpace=THREE.SRGBColorSpace;
  const glowM=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2});
  for(const M of MODELS){const g=new THREE.PlaneGeometry(M.wid*1.9,11);g.rotateX(-Math.PI/2);g.translate(0,.06,-(M.len/2+5));
    M.ig=new THREE.InstancedMesh(g,glowM,MAXCARS);M.ig.count=0;M.ig.frustumCulled=false;M.ig.visible=false;M.ig.renderOrder=2;M.ig.instanceMatrix.setUsage(THREE.DynamicDrawUsage);ctx.scene.add(M.ig)}
  const WSUM=MODELS.reduce((a,m)=>a+m.w,0);

  // Tashkent-ish colour mix
  const PAL={car:[['#f2f2ef',52],['#b9bcc0',14],['#8d9094',6],['#141517',12],['#3a3d42',5],['#1d2b4a',3],['#c8b89a',3],['#7a1414',2],['#2b5a8c',2],['#2f4f3a',1]],
    van:[['#f3f3f0',70],['#bfc2c5',20],['#2a4f8a',5],['#a51c1c',5]],
    bus:[['#e8ecee',40],['#1f6fb8',30],['#e0c21a',15],['#2e8b57',15]],
    truck:[['#f2f2f0',60],['#1d4fa0',25],['#b8bbbd',15]],white:[['#f4f4f1',1]]};
  const pickPal=(k)=>{const P=PAL[k];let s=P.reduce((a,p)=>a+p[1],0)*Math.random();for(const p of P){s-=p[1];if(s<=0)return p[0]}return P[0][0]};
  const pickModel=()=>{let s=Math.random()*WSUM;for(let i=0;i<MODELS.length;i++){s-=MODELS[i].w;if(s<=0)return i}return 0};

  // ---------------------------------------------------------------- lanes
  // lane: {tile, P:Float32Array xz, S:cumlen, len, cars:[], sx,sz,ex,ez, hx,hz(start dir), dirx,dirz(end dir)}
  const starts=new Map(); const CELLS=10; const ck=(x,z)=>Math.floor(x/CELLS)+','+Math.floor(z/CELLS);
  const tileLanes=new Map(); let allCars=[];
  function offsetLine(pts,off){ // pts: [[x,z]...]; offset to the right of travel (right = (-dz,dx))
    const n=pts.length,o=[];
    for(let i=0;i<n;i++){let nx=0,nz=0;
      for(const [a,b] of[[i-1,i],[i,i+1]]){if(a<0||b>=n)continue;const dx=pts[b][0]-pts[a][0],dz=pts[b][1]-pts[a][1],L=Math.hypot(dx,dz)||1;nx+=-dz/L;nz+=dx/L}
      const L=Math.hypot(nx,nz)||1;nx/=L;nz/=L;
      let k=1;if(i>0&&i<n-1){const dx=pts[i+1][0]-pts[i][0],dz=pts[i+1][1]-pts[i][1],Ls=Math.hypot(dx,dz)||1;const c=(-dz/Ls)*nx+(dx/Ls)*nz;k=1/Math.max(.5,c)}
      o.push([pts[i][0]+nx*off*k,pts[i][1]+nz*off*k])}return o}
  function makeLane(tile,pts){const n=pts.length;if(n<2)return null;const P=new Float32Array(n*2),S=new Float32Array(n);let s=0;
    for(let i=0;i<n;i++){P[i*2]=pts[i][0];P[i*2+1]=pts[i][1];if(i)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);S[i]=s}
    if(s<12)return null;
    const hx=P[2]-P[0],hz=P[3]-P[1],hl=Math.hypot(hx,hz)||1,ex=P[n*2-2]-P[n*2-4],ez=P[n*2-1]-P[n*2-3],el=Math.hypot(ex,ez)||1;
    return {tile,P,S,len:s,n,cars:[],sx:P[0],sz:P[1],ex:P[n*2-2],ez:P[n*2-1],hx:hx/hl,hz:hz/hl,dx:ex/el,dz:ez/el,alive:true}}
  // distance from point to polyline + segment direction
  function nearest(pts,x,z){let best=1e9,bd=null;for(let i=0;i+1<pts.length;i++){const ax=pts[i][0],az=pts[i][1],dx=pts[i+1][0]-ax,dz=pts[i+1][1]-az,L2=dx*dx+dz*dz||1;
      let t=((x-ax)*dx+(z-az)*dz)/L2;t=Math.max(0,Math.min(1,t));const px=ax+dx*t-x,pz=az+dz*t-z,d=px*px+pz*pz;if(d<best){best=d;const L=Math.sqrt(L2);bd=[dx/L,dz/L,px,pz]}}
    return [Math.sqrt(best),bd]}
  function buildLanes(tile,d){
    const lines=(d.m||[]).map(l=>{const p=[];for(let i=0;i+1<l.length;i+=2)p.push([l[i]/10,l[i+1]/10]);return p}).filter(p=>p.length>=2);
    const lanes=[];
    lines.forEach((pts,li)=>{
      // midpoint + direction
      let tot=0;for(let i=1;i<pts.length;i++)tot+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
      let acc=0,mx=pts[0][0],mz=pts[0][1],mdx=1,mdz=0;
      for(let i=1;i<pts.length;i++){const dx=pts[i][0]-pts[i-1][0],dz=pts[i][1]-pts[i-1][1],L=Math.hypot(dx,dz);if(acc+L>=tot/2){const t=(tot/2-acc)/(L||1);mx=pts[i-1][0]+dx*t;mz=pts[i-1][1]+dz*t;mdx=dx/(L||1);mdz=dz/(L||1);break}acc+=L}
      // look for a parallel partner line (other half of a dual carriageway) 4–16 m away
      let partner=null;
      lines.forEach((q,qi)=>{if(qi===li)return;const [dist,bd]=nearest(q,mx,mz);if(dist<4||dist>16||!bd)return;if(Math.abs(bd[0]*mdx+bd[1]*mdz)<.9)return;
        const px=bd[2],pz=bd[3];if(Math.abs(px*mdx+pz*mdz)>2)return;if(!partner||dist<partner.dist)partner={dist,px,pz}});
      if(partner){ // lane divider of a one-direction half: travel so that partner (road centre side) is on the left
        const rx=-mdz,rz=mdx;const right=partner.px*rx+partner.pz*rz>0; // partner on right of drawn direction -> reverse
        const base=right?pts.slice().reverse():pts;const o=Math.max(1.4,Math.min(1.9,partner.dist/4));
        for(const off of[-o,o]){const L=makeLane(tile,offsetLine(base,off));if(L){L.dual=1;lanes.push(L)}}
      }else{
        for(const base of[pts,pts.slice().reverse()]){const L=makeLane(tile,offsetLine(base,1.7));if(L)lanes.push(L)}
      }});
    for(const L of lanes){const k=ck(L.sx,L.sz);let a=starts.get(k);if(!a)starts.set(k,a=[]);a.push(L)}
    tileLanes.set(tile,lanes);return lanes}
  function removeLanes(tile){const lanes=tileLanes.get(tile);if(!lanes)return;tileLanes.delete(tile);
    for(const L of lanes){L.alive=false;const k=ck(L.sx,L.sz),a=starts.get(k);if(a){const i=a.indexOf(L);if(i>=0)a.splice(i,1);if(!a.length)starts.delete(k)}
      for(const c of L.cars.slice())removeCar(c)}}
  function findNext(L){const cand=[];const cx=Math.floor(L.ex/CELLS),cz=Math.floor(L.ez/CELLS);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const a=starts.get((cx+i)+','+(cz+j));if(!a)continue;
      for(const N of a){if(N===L||!N.alive)continue;const d=Math.hypot(N.sx-L.ex,N.sz-L.ez);if(d>CONNECT)continue;const dot=N.hx*L.dx+N.hz*L.dz;if(dot<.15)continue;
        // must not be the opposite lane of the same road (U-turn)
        cand.push([N,dot*2-d/CONNECT])}}
    if(!cand.length)return null;cand.sort((a,b)=>b[1]-a[1]);const top=cand.filter(c=>c[1]>cand[0][1]-1.2);return top[Math.floor(Math.random()*top.length)][0]}

  // ---------------------------------------------------------------- cars
  function addCar(L,s){if(allCars.length>=MAXCARS)return null;const mi=pickModel(),M=MODELS[mi];
    const big=mi>=6,vmax=(big?28:32+Math.random()*28)/3.6;
    const c={L,s,dx:0,dz:0,v:vmax*(.6+Math.random()*.3),vmax,mi,M,len:M.len,acc:big?.9:1.4+Math.random()*.8,slot:M.slots.length,x:0,z:0,h:0,ox:0,oz:0};
    M.slots.push(c);tmpC.set(pickPal(M.colors));tmpC.offsetHSL(0,0,(Math.random()-.5)*.04);M.ib.setColorAt(c.slot,tmpC);M.ib.instanceColor.needsUpdate=true;
    L.cars.push(c);allCars.push(c);return c}
  function removeCar(c){const M=c.M,last=M.slots.pop();if(last!==c){M.slots[c.slot]=last;const col=new THREE.Color();M.ib.getColorAt(last.slot,col);last.slot=c.slot;M.ib.setColorAt(c.slot,col);M.ib.instanceColor.needsUpdate=true}
    const i=c.L.cars.indexOf(c);if(i>=0)c.L.cars.splice(i,1);const j=allCars.indexOf(c);if(j>=0){allCars[j]=allCars[allCars.length-1];allCars.pop()}}
  // budget allocation: tiles nearest the focus get their full density first
  const frus=new THREE.Frustum(),pm=new THREE.Matrix4(),tv=new THREE.Vector3();
  function visibleNear(x,z){const cam=ctx.camera;const d=Math.hypot(cam.position.x-x,cam.position.z-z);if(d>220)return false;tv.set(x,1,z);return frus.containsPoint(tv)}
  function trySpawn(lanes,force){for(let t=0;t<6;t++){const L=lanes[Math.floor(Math.random()*lanes.length)];if(L.len<20)continue;const s=6+Math.random()*(L.len-12);
      let ok=true;for(const o of L.cars)if(Math.abs(o.s-s)<16){ok=false;break}if(!ok)continue;pos(L,s,PO);if(!force&&visibleNear(PO.x,PO.z))continue;
      const c=addCar(L,s);if(c){c.dx=PO.dx;c.dz=PO.dz;c.x=PO.x;c.z=PO.z}return c}return null}
  let balT=0,first=true;
  function rebalance(){
    ctx.camera.updateMatrixWorld();pm.multiplyMatrices(ctx.camera.projectionMatrix,ctx.camera.matrixWorldInverse);frus.setFromProjectionMatrix(pm);
    const F=driving()&&ctx.cs?ctx.cs:ctx.controls.target;const T=[];
    for(const [tile,lanes] of tileLanes){if(!lanes.length)continue;const [i,j]=String(tile.key).split('_').map(Number);const cx=(i+.5)*ctx.TS,cz=(j+.5)*ctx.TS;
      let len=0;for(const L of lanes)len+=L.len;T.push({tile,lanes,d:Math.hypot(cx-F.x,cz-F.z),want:Math.round(len/SPACING),have:0})}
    T.sort((a,b)=>a.d-b.d);let budget=MAXCARS;for(const t of T){t.q=Math.min(t.want,budget);budget-=t.q}
    const byT=new Map(T.map(t=>[t.tile,t]));for(const c of allCars){const t=byT.get(c.L.tile);if(t)t.have++}
    // remove surplus from far tiles first
    for(let k=T.length-1;k>=0;k--){const t=T[k];let ex=t.have-t.q;if(ex<=0)continue;
      for(const c of allCars.slice()){if(ex<=0)break;if(c.L.tile===t.tile&&!visibleNear(c.x,c.z)){removeCar(c);ex--;t.have--}}}
    let adds=first?MAXCARS:30;
    for(const t of T){while(t.have<t.q&&adds>0&&allCars.length<MAXCARS){if(!trySpawn(t.lanes,first))break;t.have++;adds--}}
    first=false}
  function moveTo(c,L,s){const i=c.L.cars.indexOf(c);if(i>=0)c.L.cars.splice(i,1);c.L=L;c.s=s;L.cars.push(c)}
  function respawn(c){ // move to a random lane start with free room among loaded lanes
    // starts of lanes in the same tile that are not in view (to avoid popping)
    const lanes=tileLanes.get(c.L.tile)||[...tileLanes.values()][0];if(!lanes||!lanes.length)return false;
    for(let t=0;t<8;t++){const L=lanes[Math.floor(Math.random()*lanes.length)];if(L===c.L||visibleNear(L.sx,L.sz))continue;
      let free=true;for(const o of L.cars)if(o.s<c.len+12){free=false;break}if(free){moveTo(c,L,0);c.v=c.vmax*.5;return true}}
    removeCar(c);return 'gone'}
  function pos(L,s,out){const S=L.S,P=L.P;let lo=0,hi=L.n-1;if(s<=0){lo=0}else if(s>=L.len){lo=L.n-2}else{while(hi-lo>1){const m=(lo+hi)>>1;if(S[m]<=s)lo=m;else hi=m}}
    const a=lo,b=lo+1,seg=S[b]-S[a]||1,t=Math.max(0,Math.min(1,(s-S[a])/seg));
    const ax=P[a*2],az=P[a*2+1],bx=P[b*2],bz=P[b*2+1];out.x=ax+(bx-ax)*t;out.z=az+(bz-az)*t;out.dx=(bx-ax)/seg;out.dz=(bz-az)/seg;return out}

  const mat4=new THREE.Matrix4(),q=new THREE.Quaternion(),sv=new THREE.Vector3(1,1,1),pv=new THREE.Vector3(),yAx=new THREE.Vector3(0,1,0),PO={x:0,z:0,dx:0,dz:0},PO2={x:0,z:0,dx:0,dz:0};
  const byLane=(a,b)=>a.s-b.s;
  function step(dt){
    if(dt<=0)return;dt=Math.min(dt,.1);
    const pc=driving()&&ctx.cs?ctx.cs:null;
    for(const lanes of tileLanes.values())for(const L of lanes){if(L.cars.length<2)continue;L.cars.sort(byLane)}
    for(const c of allCars.slice()){const L=c.L,arr=L.cars,i=arr.indexOf(c);
      let gap=1e9,vl=c.vmax;
      if(i>=0&&i+1<arr.length){const o=arr[i+1];gap=o.s-c.s-(o.len+c.len)/2;vl=o.v}
      else if(L.next&&L.next.alive){ // look into the next lane
        const N=L.next;let mn=null;for(const o of N.cars)if(!mn||o.s<mn.s)mn=o;if(mn){gap=L.len-c.s+mn.s-(mn.len+c.len)/2;vl=mn.v}}
      if(pc){const fx=c.dx||0,fz=c.dz||0,rx=pc.x-c.x,rz=pc.z-c.z,ahead=rx*fx+rz*fz,lat=Math.abs(-rx*fz+rz*fx);
        if(ahead>0&&ahead<c.len/2+8+c.v*1.2&&lat<2.6){const g=ahead-c.len/2-2.3;if(g<gap){gap=g;vl=0}}}
      // IDM
      const s0=2.2,T=1.3,b=2.5,v=c.v,dv=v-vl;const sStar=s0+Math.max(0,v*T+v*dv/(2*Math.sqrt(c.acc*b)));
      let a=c.acc*(1-Math.pow(v/c.vmax,4)-Math.pow(sStar/Math.max(gap,.1),2));a=Math.max(a,-7);
      c.v=Math.max(0,Math.min(c.vmax,v+a*dt));if(gap<.3)c.v=0;
      c.s+=c.v*dt;
      if(c.s>=L.len){
        if(L.next===undefined)L.next=findNext(L);
        const N=L.next&&L.next.alive?L.next:null;
        if(N){let free=true;for(const o of N.cars)if(o.s<c.len+2){free=false;break}
          if(free){moveTo(c,N,c.s-L.len);L.next=Math.random()<.5?undefined:L.next}else{c.s=L.len;c.v=0}}
        else{const r=respawn(c);if(r==='gone')continue;if(!r){c.s=L.len;c.v=0}}}
      // pose: position from midpoint, heading from front/rear axle points for smooth turns
      const half=c.len*.35;pos(c.L,c.s+half,PO);pos(c.L,c.s-half,PO2);
      const fx=PO.x-PO2.x,fz=PO.z-PO2.z,fl=Math.hypot(fx,fz)||1;c.dx=fx/fl;c.dz=fz/fl;
      pos(c.L,c.s,PO);c.x=PO.x;c.z=PO.z;c.h=Math.atan2(-c.dx,-c.dz);
      q.setFromAxisAngle(yAx,c.h);pv.set(c.x,ROAD_Y,c.z);mat4.compose(pv,q,sv);
      const M=c.M;M.ib.setMatrixAt(c.slot,mat4);M.ifx.setMatrixAt(c.slot,mat4);M.il.setMatrixAt(c.slot,mat4);for(const im of M.bc)im.setMatrixAt(c.slot,mat4);if(glowOn)M.ig.setMatrixAt(c.slot,mat4)}
    for(const M of MODELS){const n=M.slots.length;for(const im of[M.ib,M.ifx,M.il,M.ig,...M.bc]){im.count=n;im.instanceMatrix.needsUpdate=true}}
    flashT+=dt;const ph=Math.floor(flashT*5)%4;for(const M of MODELS)if(M.bc.length){M.bc[0].visible=ph===0||ph===2;M.bc[1].visible=ph===1||ph===3}
  }
  let flashT=0;

  // ---------------------------------------------------------------- lights
  let glowOn=false;
  function setNight(night){glowOn=night>.05;glowM.opacity=Math.min(1,night)*.8;for(const M of MODELS)M.ig.visible=glowOn;const k=.55+night*2.6;lightM.color.setRGB(k,k,k);bodyM.envMapIntensity=1.2-night*.7}
  {const h=ctx.getHour?ctx.getHour():16.5,t=(h-6)/13.5,elev=Math.sin(Math.PI*Math.min(Math.max(t,-.15),1.15))*62;setNight(1-THREE.MathUtils.smoothstep(elev,-6,6))}

  // ---------------------------------------------------------------- hooks
  ctx.hooks.tileBuilt.push((tile,d)=>{try{buildLanes(tile,d);balT=1}catch(e){console.warn('traffic tile',e)}});
  ctx.hooks.tileDisposed.push(tile=>{try{removeLanes(tile)}catch(e){console.warn('traffic dispose',e)}});
  ctx.hooks.frame.push(dt=>{try{balT+=dt;if(balT>.7){balT=0;rebalance()}step(dt)}catch(e){console.warn('traffic frame',e)}});
  ctx.hooks.timeChanged.push((h,{night})=>{try{setNight(night)}catch(e){}});
  ctx.traffic={get count(){return allCars.length},get cars(){return allCars},lanes:tileLanes,MODELS};
}
