// street.js — street furniture for Yunusobod 3D: street lamps (with night glow + light pools),
// bus shelters, benches, fountains, roadside railings on long straight sidewalks of big roads,
// pedestrian-crossing signs at zebras. Everything is per-tile InstancedMesh (one per prop part).
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export default async function(ctx){
  const THREE=ctx.THREE;
  const TS=ctx.TS||500;

  // ---------------- helpers ----------------
  const C=new THREE.Color();
  function prep(g,hex,keepUV){g=g.index?g.toNonIndexed():g;if(!keepUV&&g.attributes.uv)g.deleteAttribute('uv');
    if(hex!=null){C.set(hex);const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=C.r;a[i*3+1]=C.g;a[i*3+2]=C.b}g.setAttribute('color',new THREE.BufferAttribute(a,3))}
    return g}
  const box=(w,h,d,x,y,z,hex)=>prep(new THREE.BoxGeometry(w,h,d).translate(x,y,z),hex);
  const cyl=(r0,r1,h,x,y,z,hex,seg=8)=>prep(new THREE.CylinderGeometry(r0,r1,h,seg).translate(x,y,z),hex);
  const merge=a=>{const g=mergeGeometries(a,false);g.computeBoundingSphere();return g};
  function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}

  // ---------------- materials (shared) ----------------
  const vcMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.45});
  const woodMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.1});
  const stoneMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:0});
  const headMat=new THREE.MeshStandardMaterial({color:0x2a2a28,roughness:.35,metalness:.2,emissive:0xffc777,emissiveIntensity:0});
  const glassMat=new THREE.MeshStandardMaterial({color:0x8fb3bd,roughness:.05,metalness:0,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide});
  const waterMat=new THREE.MeshStandardMaterial({color:0x3d6f80,roughness:.06,metalness:.3,envMapIntensity:1.2});
  const sprayMat=new THREE.MeshStandardMaterial({color:0xeaf4f8,roughness:.3,transparent:true,opacity:.45,depthWrite:false});
  const poolTex=canvasTex(128,128,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.75)');r.addColorStop(.55,'rgba(255,255,255,.3)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,h)});
  poolTex.colorSpace=THREE.NoColorSpace;
  const poolMat=new THREE.MeshBasicMaterial({map:poolTex,color:0xffb866,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  poolMat.visible=false;
  const haloMat=new THREE.MeshBasicMaterial({map:poolTex,color:0xffd9a0,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:true});
  haloMat.visible=false;
  // pedestrian crossing sign (blue square, white triangle, black walker on zebra)
  const signTex=canvasTex(128,128,(g,w,h)=>{g.fillStyle='#f4f4f4';g.fillRect(0,0,w,h);g.fillStyle='#1b5fae';g.fillRect(5,5,w-10,h-10);
    g.fillStyle='#ffffff';g.beginPath();g.moveTo(64,14);g.lineTo(116,110);g.lineTo(12,110);g.closePath();g.fill();
    g.fillStyle='#111';g.fillRect(30,98,68,4);for(let i=0;i<5;i++)g.fillRect(34+i*13,92,7,6); // zebra
    g.strokeStyle='#111';g.lineCap='round';g.lineWidth=6;g.beginPath();g.arc(66,42,6,0,Math.PI*2);g.fill();
    g.beginPath();g.moveTo(64,52);g.lineTo(60,70);g.lineTo(50,88);g.moveTo(60,70);g.lineTo(72,86);g.moveTo(63,56);g.lineTo(52,66);g.moveTo(63,56);g.lineTo(74,64);g.stroke()});
  const signMat=new THREE.MeshStandardMaterial({map:signTex,roughness:.5,metalness:.1});
  const picketTex=canvasTex(128,16,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#fff';for(let i=0;i<12;i++)g.fillRect(i*w/12+2,0,3,h)});
  const picketMat=new THREE.MeshStandardMaterial({color:0x8f979b,map:picketTex,alphaTest:.5,side:THREE.DoubleSide,roughness:.5,metalness:.5});

  // ---------------- geometries (shared, local units = metres) ----------------
  const POLE=0x8a8f93, DARK=0x33373a;
  // street lamp: tapered grey steel pole ~9.5 m, base plinth, one curved arm toward +x, cobra head
  const armCurve=new THREE.CubicBezierCurve3(new THREE.Vector3(0,8.9,0),new THREE.Vector3(0,9.7,0),new THREE.Vector3(.7,10.05,0),new THREE.Vector3(2.05,9.86,0));
  const lampG=merge([
    cyl(.07,.13,9.3,0,4.65,0,POLE,10),
    cyl(.2,.23,.55,0,.27,0,0x9b9b97,10),            // concrete footing / flange
    cyl(.16,.16,.08,0,.58,0,POLE,10),
    prep(new THREE.TubeGeometry(armCurve,14,.05,6,false),POLE),
    prep(new THREE.BoxGeometry(.78,.15,.32).translate(2.35,9.82,0).rotateZ(0),DARK),  // luminaire housing
    box(.2,.1,.2,1.98,9.84,0,DARK)
  ]);
  const lensG=prep(new THREE.BoxGeometry(.58,.04,.24).translate(2.38,9.73,0),null);
  const poolG=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const haloG=mergeGeometries([new THREE.PlaneGeometry(1.5,1.1),new THREE.PlaneGeometry(1.5,1.1).rotateY(Math.PI/2)]).translate(2.38,9.6,0);
  const ARM=2.38;

  // bus shelter: 5 m long, open front (+z) facing the road, glass back/sides/roof
  const MET=0x50565b, BLUE=0x1d5aa6, WOOD=0x7b5534;
  const shelterParts=[];
  for(const x of[-2.45,2.45])for(const z of[-.75,.7])shelterParts.push(box(.08,2.6,.08,x,1.3,z,MET));
  shelterParts.push(box(5.1,.1,.1,0,2.62,-.78,MET),box(5.1,.1,.1,0,2.62,.75,MET),box(.1,.1,1.6,-2.5,2.62,0,MET),box(.1,.1,1.6,2.5,2.62,0,MET),
    box(5.2,.3,.05,0,2.52,.82,BLUE),                              // front fascia (route sign strip)
    box(4.9,.06,.06,0,.25,-.78,MET),box(4.9,.06,.06,0,2.32,-.78,MET),  // back panel frame
    box(2.6,.05,.42,0,.46,-.5,WOOD),box(2.6,.32,.04,0,.72,-.73,WOOD),  // bench seat + back
    box(.06,.44,.36,-1.15,.22,-.52,MET),box(.06,.44,.36,1.15,.22,-.52,MET),
    box(.12,1.8,1.25,2.56,1.15,-.05,0xdcdcd4),                     // advertising lightbox
    box(.5,.02,1.0,-1.6,.01,0,0x777777));                          // nothing too big; small floor plate
  const shelterG=merge(shelterParts);
  const shelterGlassG=merge([box(4.85,2.05,.02,0,1.28,-.78,null),box(.02,2.05,1.35,-2.45,1.28,-.03,null),box(5.15,.03,1.65,0,2.69,0,null)]);

  // bench: wooden slats on cast-iron legs, 1.8 m, front +z
  const benchParts=[];
  for(let k=0;k<4;k++)benchParts.push(box(1.8,.035,.085,0,.44,.2-k*.11,WOOD));
  for(let k=0;k<3;k++)benchParts.push(box(1.8,.08,.025,0,.6+k*.13,-.2-k*.035,WOOD));
  for(const x of[-.75,.75]){benchParts.push(box(.06,.42,.5,x,.21,0,0x2a2c2e),box(.05,.5,.05,x,.68,-.24,0x2a2c2e))}
  const benchG=merge(benchParts);

  // fountain: round basin of radius 1 (instance scales x/z by R), central pedestal
  const fsStone=merge([
    prep(new THREE.CylinderGeometry(1,1.02,.55,40,1,true).translate(0,.275,0),0xb9b2a4),
    prep(new THREE.CylinderGeometry(.93,.93,.55,40,1,true).translate(0,.275,0),0xa79f90).scale(1,1,1),
    prep(new THREE.RingGeometry(.93,1.03,40,1).rotateX(-Math.PI/2).translate(0,.55,0),0xc8c1b3),
    cyl(.06,.08,1.1,0,.55,0,0xb0a999,16),
    prep(new THREE.CylinderGeometry(.22,.06,.12,24).translate(0,1.05,0),0xb9b2a4)
  ]);
  // flip inner wall normals: simple approach — render stone double sided
  const stoneMat2=stoneMat.clone();stoneMat2.side=THREE.DoubleSide;
  const fsWaterG=new THREE.CircleGeometry(.93,40).rotateX(-Math.PI/2).translate(0,.42,0);
  const fsSprayG=new THREE.ConeGeometry(.12,1.3,12,1,true).rotateX(Math.PI).translate(0,1.75,0);

  // pedestrian-crossing sign on a pole
  const signPoleG=merge([cyl(.04,.045,3.0,0,1.5,0,POLE,8)]);
  const signFaceG=new THREE.BoxGeometry(.6,.6,.03).translate(0,2.65,.06);

  // railing: one 2 m bay along +x (post + 2 rails) + picket panel
  const railG=merge([box(.06,1.0,.06,0,.5,0,0x8f979b),box(2.0,.05,.05,1,.95,0,0x8f979b),box(2.0,.04,.04,1,.18,0,0x8f979b)]);
  const picketG=new THREE.PlaneGeometry(2.0,.72).translate(1,.56,0);

  // ---------------- night state ----------------
  let night=0;
  function applyNight(n){night=n;headMat.emissiveIntensity=n*7;headMat.color.setHex(n>.3?0x6a6050:0x2a2a28);
    poolMat.opacity=n*.6;poolMat.visible=n>.02;haloMat.opacity=n*.9;haloMat.visible=n>.02}
  ctx.hooks.timeChanged.push((h,o)=>{try{applyNight(o&&typeof o.night==='number'?o.night:0)}catch(e){}});
  try{const h=ctx.getHour();const t=(h-6)/(19.5-6);const elev=Math.sin(Math.PI*Math.min(Math.max(t,-.15),1.15))*62;applyNight(1-THREE.MathUtils.smoothstep(elev,-6,6))}catch(e){}

  // ---------------- raster of road / sidewalk per tile ----------------
  const RES=.5, MARG=12, N=Math.ceil((TS+2*MARG)/RES);
  const BM=new Uint8Array(N*N);
  let bx0=0,bz0=0;
  function rasterize(polys,val){
    if(!polys)return;
    for(const poly of polys){const rows=new Map();
      for(const r of poly){const n=r.length;for(let i=0;i<n;i+=2){const j=(i+2)%n;
        const ax=(r[i]/10-bx0)/RES,az=(r[i+1]/10-bz0)/RES,bx=(r[j]/10-bx0)/RES,bz=(r[j+1]/10-bz0)/RES;
        if(az===bz)continue;const zmin=Math.min(az,bz),zmax=Math.max(az,bz);
        let r0=Math.max(0,Math.ceil(zmin-.5)),r1=Math.min(N-1,Math.ceil(zmax-.5)-1);
        for(let row=r0;row<=r1;row++){const zc=row+.5;const x=ax+(zc-az)/(bz-az)*(bx-ax);let L=rows.get(row);if(!L)rows.set(row,L=[]);L.push(x)}}}
      for(const [row,L] of rows){L.sort((a,b)=>a-b);const base=row*N;
        for(let k=0;k+1<L.length;k+=2){const c0=Math.max(0,Math.ceil(L[k]-.5)),c1=Math.min(N-1,Math.ceil(L[k+1]-.5)-1);for(let c=c0;c<=c1;c++)BM[base+c]=val}}}
  }
  const at=(x,z)=>{const c=Math.floor((x-bx0)/RES),r=Math.floor((z-bz0)/RES);if(c<0||r<0||c>=N||r>=N)return 0;return BM[r*N+c]};

  // spatial hash for de-duplication / clearance
  function Hash(cs){const m=new Map();return{add(x,z,v){const k=Math.floor(x/cs)*73856093^Math.floor(z/cs)*19349663;let L=m.get(k);if(!L)m.set(k,L=[]);L.push([x,z,v])},
    near(x,z,r){const i0=Math.floor((x-r)/cs),i1=Math.floor((x+r)/cs),j0=Math.floor((z-r)/cs),j1=Math.floor((z+r)/cs);
      for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const L=m.get(i*73856093^j*19349663);if(L)for(const p of L)if((p[0]-x)**2+(p[1]-z)**2<r*r)return p}return null}}}

  const M4=new THREE.Matrix4(),Q=new THREE.Quaternion(),S=new THREE.Vector3(),P=new THREE.Vector3(),YAX=new THREE.Vector3(0,1,0);
  function inst(G,geo,mat,list,shadow){ // list: [x,y,z,theta,sx,sy,sz]
    if(!list.length)return null;const m=new THREE.InstancedMesh(geo,mat,list.length);
    for(let i=0;i<list.length;i++){const e=list[i];P.set(e[0],e[1],e[2]);Q.setFromAxisAngle(YAX,e[3]);S.set(e[4]??1,e[5]??1,e[6]??1);M4.compose(P,Q,S);m.setMatrixAt(i,M4)}
    m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.castShadow=!!shadow;m.receiveShadow=!!shadow;m.userData.street=1;G.add(m);return m}

  // nearest point on lane/centre lines
  function nearestLine(d,x,z,maxD){let best=null,bd=maxD*maxD;
    for(const l of d.m||[])for(let i=0;i+3<l.length;i+=2){const ax=l[i]/10,az=l[i+1]/10,bx=l[i+2]/10,bz=l[i+3]/10,dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz;if(L2<1e-4)continue;
      let t=((x-ax)*dx+(z-az)*dz)/L2;t=t<0?0:t>1?1:t;const px=ax+dx*t,pz=az+dz*t,dd=(px-x)**2+(pz-z)**2;if(dd<bd){bd=dd;best=[px,pz,dx/Math.sqrt(L2),dz/Math.sqrt(L2),Math.sqrt(dd)]}}
    return best}
  function nearestEdge(polysList,x,z,maxD){let best=null,bd=maxD*maxD;
    for(const polys of polysList)for(const poly of polys||[])for(const r of poly)for(let i=0;i<r.length;i+=2){const j=(i+2)%r.length;
      const ax=r[i]/10,az=r[i+1]/10,dx=r[j]/10-ax,dz=r[j+1]/10-az,L2=dx*dx+dz*dz;if(L2<1e-4)continue;
      let t=((x-ax)*dx+(z-az)*dz)/L2;t=t<0?0:t>1?1:t;const px=ax+dx*t,pz=az+dz*t,dd=(px-x)**2+(pz-z)**2;if(dd<bd){bd=dd;best=[px,pz,Math.sqrt(dd)]}}
    return best}

  const own=new WeakMap();
  const hsh=(x,z)=>{const s=Math.sin(x*12.9898+z*78.233)*43758.5453;return s-Math.floor(s)};

  // ---------------- per tile build ----------------
  function build(tile,d){
    const [ti,tj]=tile.key.split('_').map(Number);bx0=ti*TS-MARG;bz0=tj*TS-MARG;
    const G=new THREE.Group();G.name='street';
    BM.fill(0);rasterize(d.r,1);rasterize(d.w,2);
    const trees=Hash(4);if(d.t)for(let i=0;i+1<d.t.length;i+=2)trees.add(d.t[i],d.t[i+1]);
    const crossings=[];for(const e of d.z||[])crossings.push([e[0],e[1],e[3]/2+6]);for(const e of d.s||[])crossings.push([e[0],e[1],e[3]/2+5]);
    const nearCross=(x,z)=>crossings.some(c=>(c[0]-x)**2+(c[1]-z)**2<c[2]*c[2]);
    const stops=(d.o||[]).filter(o=>o[0]==='bu');
    const nearStop=(x,z,r)=>stops.some(o=>(o[1]-x)**2+(o[2]-z)**2<r*r);

    const lamps=[],pools=[],rails=[],shelters=[],benches=[],founts=[],sprays=[],signs=[];
    const lampHash=Hash(10);
    function addLamp(x,z,rx,rz){
      if(lampHash.near(x,z,9))return;if(trees.near(x,z,1.3))return;
      lampHash.add(x,z);const th=Math.atan2(-rz,rx);lamps.push([x,0,z,th]);
      pools.push([x+rx*ARM,.175,z+rz*ARM,0,17,1,17]);ctx.addSeg(tile,x,z,x+.01,z)}

    // --- walk sidewalk rings: find road-facing edges
    for(const poly of d.w||[])for(const r of poly){
      const n=r.length/2;if(n<3)continue;const E=[];
      for(let i=0;i<n;i++){const j=(i+1)%n;const ax=r[i*2]/10,az=r[i*2+1]/10,bx=r[j*2]/10,bz=r[j*2+1]/10,dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz);
        if(L<.05){E.push(null);continue}
        const ux=dx/L,uz=dz/L,nx=-uz,nz=ux;let side=0;
        // sample along the edge; decide which side is road, which side sidewalk
        let vr1=0,vr2=0,cnt=0;for(const f of L>6?[.2,.5,.8]:[.5]){const mx=ax+dx*f,mz=az+dz*f;const a=at(mx+nx*.9,mz+nz*.9),b=at(mx-nx*.9,mz-nz*.9);
          if(a===1&&b===2)vr1++;else if(b===1&&a===2)vr2++;cnt++}
        if(vr1*2>cnt)side=1;else if(vr2*2>cnt)side=-1;
        E.push(side?{ax,az,bx,bz,ux,uz,L,rx:nx*side,rz:nz*side}:null)}
      // runs of consecutive road-facing edges (cyclic)
      let start=E.findIndex(e=>!e);const runs=[];
      if(start<0){runs.push(E.slice())}else{let cur=[];for(let k=1;k<=n;k++){const e=E[(start+k)%n];if(e)cur.push(e);else{if(cur.length)runs.push(cur);cur=[]}}if(cur.length)runs.push(cur)}
      for(const run of runs){
        const tot=run.reduce((s,e)=>s+e.L,0);if(tot<10)continue;
        // lamps every ~30 m, starting ~8 m in
        let next=Math.min(8,tot/2),acc=0;
        for(const e of run){while(next<=acc+e.L){const t=next-acc;const px=e.ax+e.ux*t,pz=e.az+e.uz*t;
            const lx=px-e.rx*.75,lz=pz-e.rz*.75;if(at(lx,lz)===2&&!nearCross(lx,lz))addLamp(lx,lz,e.rx,e.rz);next+=30}acc+=e.L}
        // straight sub-runs > 60 m get a low roadside railing
        let i0=0;while(i0<run.length){let i1=i0,len=run[i0].L;const u0=run[i0];
          while(i1+1<run.length){const e=run[i1+1];if(e.ux*u0.ux+e.uz*u0.uz<Math.cos(4*Math.PI/180))break;i1++;len+=e.L}
          let big=false;if(len>60){const e=run[(i0+i1)>>1],mx=e.ax+e.ux*e.L/2,mz=e.az+e.uz*e.L/2;
            const march=(sx,sz,v)=>{let k=1;while(k<90&&at(mx+sx*k*.5,mz+sz*k*.5)===v)k++;return k*.5};
            const roadW=march(e.rx,e.rz,1),walkW=march(-e.rx,-e.rz,2);big=roadW>=12&&walkW>=2.5}
          if(big){for(let k=i0;k<=i1;k++){const e=run[k];const nb=Math.max(1,Math.round(e.L/2));const bl=e.L/nb;
              for(let b=0;b<nb;b++){const sx=e.ax+e.ux*b*bl-e.rx*.28,sz=e.az+e.uz*b*bl-e.rz*.28,mx=sx+e.ux*bl/2,mz=sz+e.uz*bl/2;
                if(nearCross(mx,mz)||nearStop(mx,mz,11))continue;
                rails.push([sx,.16,sz,Math.atan2(-e.uz,e.ux),bl/2,1,1]);ctx.addSeg(tile,sx,sz,sx+e.ux*bl,sz+e.uz*bl)}}}
          i0=i1+1}
      }
    }
    // --- explicit street lamps from data
    for(const o of d.o||[])if(o[0]==='st'){const nl=nearestLine(d,o[1],o[2],40);const rx=nl?(nl[0]-o[1])/(nl[4]||1):1,rz=nl?(nl[1]-o[2])/(nl[4]||1):0;addLamp(o[1],o[2],rx,rz)}

    // --- bus stops
    for(const o of stops){let x=o[1],z=o[2];const nl=nearestLine(d,x,z,45);let fx=0,fz=1;
      if(nl&&nl[4]>.2){fx=(nl[0]-x)/nl[4];fz=(nl[1]-z)/nl[4]}else if(nl){fx=-nl[3];fz=nl[2]}
      // snap stops that sit deep in a yard to the kerb of the nearest road
      if(nl&&nl[4]>4.5&&at(nl[0],nl[1])===1){let ex=nl[0],ez=nl[1],k=0;while(k<70&&at(ex,ez)===1){ex-=fx*.5;ez-=fz*.5;k++}
        const dE=Math.hypot(ex-x,ez-z);if(k<70&&dE>3.5){x=ex-fx*1.9;z=ez-fz*1.9}}
      // step back from the carriageway until clear of the road surface
      for(let k=0;k<40&&at(x,z)===1;k++){x-=fx*.5;z-=fz*.5}
      if(at(x+fx*.9,z+fz*.9)===1||at(x,z)===1){x-=fx*1.0;z-=fz*1.0}
      // keep stop parallel to road (front faces the road)
      const y=at(x,z)===2?.16:0.02;shelters.push([x,y,z,Math.atan2(fx,fz)]);
      const bxv=Math.cos(Math.atan2(fx,fz)),bzv=-Math.sin(Math.atan2(fx,fz)); // local +x in world
      const backx=x-fx*.78,backz=z-fz*.78;ctx.addSeg(tile,backx-bxv*2.5,backz-bzv*2.5,backx+bxv*2.5,backz+bzv*2.5);
      ctx.addSeg(tile,x-bxv*2.5,z-bzv*2.5,x-bxv*2.5+fx*.7,z-bzv*2.5+fz*.7);ctx.addSeg(tile,x+bxv*2.5,z+bzv*2.5,x+bxv*2.5+fx*.7,z+bzv*2.5+fz*.7)}

    // --- benches: face nearest path / sidewalk / road edge
    for(const o of d.o||[])if(o[0]==='be'){const x=o[1],z=o[2];const ne=nearestEdge([d.f,d.w],x,z,10);let th;
      if(ne&&ne[2]>.3)th=Math.atan2(ne[0]-x,ne[1]-z);else th=hsh(x,z)*Math.PI*2;
      benches.push([x,at(x,z)===2?.16:0,z,th]);ctx.addSeg(tile,x,z,x+.01,z)}

    // --- fountains
    for(const o of d.o||[])if(o[0]==='fo'){const x=o[1],z=o[2],R=3+hsh(x,z)*2.5;founts.push([x,0,z,0,R,1,R]);sprays.push([x,0,z,0,2.6,1+R*.1,2.6]);
      for(let k=0;k<10;k++){const a0=k/10*Math.PI*2,a1=(k+1)/10*Math.PI*2;ctx.addSeg(tile,x+Math.cos(a0)*R,z+Math.sin(a0)*R,x+Math.cos(a1)*R,z+Math.sin(a1)*R)}}

    // --- crossing signs: one each side of the zebra
    for(const [x,z,a,w] of d.z||[]){const dx=Math.cos(a),dz=Math.sin(a),nx=-dz,nz=dx;
      for(const side of[-1,1]){let off=w/2+.7;let sx=x+nx*side*off,sz=z+nz*side*off;
        // nudge onto the kerb if the nominal spot is still on the carriageway
        for(let k=0;k<8&&at(sx,sz)===1;k++){off+=.5;sx=x+nx*side*off;sz=z+nz*side*off}
        sx+=dx*side*-2.2;sz+=dz*side*-2.2; // slightly before the crossing for the approaching traffic
        signs.push([sx,at(sx,sz)===2?.16:0,sz,Math.atan2(dx,dz)]);ctx.addSeg(tile,sx,sz,sx+.01,sz)}}

    const made=[
      inst(G,lampG,vcMat,lamps,true),inst(G,lensG,headMat,lamps),inst(G,haloG,haloMat,lamps),inst(G,poolG,poolMat,pools),
      inst(G,shelterG,vcMat,shelters,true),inst(G,shelterGlassG,glassMat,shelters),
      inst(G,benchG,woodMat,benches,true),
      inst(G,fsStone,stoneMat2,founts,true),inst(G,fsWaterG,waterMat,founts),inst(G,fsSprayG,sprayMat,sprays),
      inst(G,signPoleG,vcMat,signs,true),inst(G,signFaceG,signMat,signs,true),
      inst(G,railG,vcMat,rails,true),inst(G,picketG,picketMat,rails)
    ];
    const pm=made[3];if(made[2])made[2].renderOrder=4;if(pm){pm.renderOrder=2;pm.castShadow=pm.receiveShadow=false}
    if(made[5])made[5].renderOrder=3;
    tile.group.add(G);own.set(tile,G);
    tile.streetDbg={shelters,signs,benches,founts};tile.streetStats={lamps:lamps.length,rails:rails.length,shelters:shelters.length,benches:benches.length,founts:founts.length,signs:signs.length};
  }

  ctx.hooks.tileBuilt.push((tile,d)=>{try{build(tile,d)}catch(e){console.warn('street',e)}});
  // remove our objects before core disposal so shared geometries survive
  ctx.hooks.tileDisposed.push(tile=>{try{const G=own.get(tile);if(!G)return;tile.group.remove(G);G.children.forEach(m=>m.dispose&&m.dispose());own.delete(tile)}catch(e){}});
}
