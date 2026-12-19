// parking.js — realistic parking lots: lot asphalt (pk), stall markings (ps), parked cars (shared InstancedMeshes, budgeted by distance)
export default async function(ctx){
  const THREE=ctx.THREE;
  const CAP=2500, Y_LOT=0.085, Y_MARK=0.1, Y_CAR=0.085, NEAR_FULL=110;

  // ---------------------------------------------------------------- lot material (lighter, greyer asphalt with oil stains)
  function lotTexture(){
    const N=512,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');
    g.fillStyle='#77777a';g.fillRect(0,0,N,N);
    const img=g.getImageData(0,0,N,N),a=img.data;let s=12345;const r=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<a.length;i+=4){const n=(r()-.5)*34+(r()<.04?(r()-.5)*60:0);a[i]+=n;a[i+1]+=n;a[i+2]+=n*1.05}
    g.putImageData(img,0,0);
    // large soft tonal patches (patching / wear)
    for(let k=0;k<14;k++){const x=r()*N,y=r()*N,R=40+r()*120,gr=g.createRadialGradient(x,y,0,x,y,R);const v=r()<.5?'90,90,94':'130,130,132';
      gr.addColorStop(0,`rgba(${v},.22)`);gr.addColorStop(1,`rgba(${v},0)`);g.fillStyle=gr;g.fillRect(0,0,N,N)}
    // oil stains: dark blotches roughly where cars stand
    for(let k=0;k<26;k++){const x=r()*N,y=r()*N,R=6+r()*20;g.save();g.translate(x,y);g.rotate(r()*3);g.scale(1,.5+r()*.6);
      const gr=g.createRadialGradient(0,0,0,0,0,R);gr.addColorStop(0,'rgba(25,24,22,.55)');gr.addColorStop(.6,'rgba(30,29,27,.25)');gr.addColorStop(1,'rgba(30,29,27,0)');
      g.fillStyle=gr;g.beginPath();g.arc(0,0,R,0,7);g.fill();g.restore()}
    // hairline cracks
    g.strokeStyle='rgba(40,40,40,.35)';g.lineWidth=1;
    for(let k=0;k<10;k++){let x=r()*N,y=r()*N;g.beginPath();g.moveTo(x,y);for(let j=0;j<8;j++){x+=(r()-.5)*40;y+=(r()-.5)*40;g.lineTo(x,y)}g.stroke()}
    const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.repeat.set(1/24,1/24);
    t.anisotropy=Math.min(8,ctx.renderer.capabilities.getMaxAnisotropy());return t}
  const lotTex=lotTexture();
  const PO=f=>({polygonOffset:true,polygonOffsetFactor:f,polygonOffsetUnits:f});
  const lotM=new THREE.MeshStandardMaterial({map:lotTex,emissive:0x4a3418,emissiveMap:lotTex,emissiveIntensity:0,roughness:.94,...PO(-4)});
  const stallM=new THREE.MeshStandardMaterial({color:0xe9e7e0,roughness:.7,...PO(-7)});

  function triFlat(rings,y,P,U){
    const v2=r=>{const a=[];for(let i=0;i<r.length;i+=2)a.push(new THREE.Vector2(r[i]/10,r[i+1]/10));return a};
    let c=v2(rings[0]);const holes=rings.slice(1).map(v2);if(c.length<3)return;
    if(THREE.ShapeUtils.isClockWise(c))c.reverse();holes.forEach(h=>{if(!THREE.ShapeUtils.isClockWise(h))h.reverse()});
    const all=c.concat(...holes);let tri;try{tri=THREE.ShapeUtils.triangulateShape(c,holes)}catch(e){return}
    for(const t of tri){let [a,b,d]=t.map(i=>all[i]);if(!a||!b||!d)continue;const cr=(b.y-a.y)*(d.x-a.x)-(b.x-a.x)*(d.y-a.y);if(cr<=0)[b,d]=[d,b];
      for(const p of[a,b,d]){P.push(p.x,y,p.y);U.push(p.x,-p.y)}}}
  function flat(P,U,mat){if(!P.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
    const n=new Float32Array(P.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(n,3));
    if(U)g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.matrixAutoUpdate=false;return m}

  // ---------------------------------------------------------------- car models
  const hash=(x,z,k)=>{let h=Math.imul((Math.round(x*10)|0)^0x9e3779b9,0x85ebca6b)^Math.imul((Math.round(z*10)|0)+k*0x27d4eb2f,0xc2b2ae35);
    h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;h=Math.imul(h,0x297a2d39);h^=h>>>15;return (h>>>0)/4294967296};
  let models=[];
  const TM=ctx.traffic&&ctx.traffic.MODELS;
  // parked fleet: private cars picked from the traffic models by name (weights ~ Tashkent street mix)
  const PARK_W={cobalt:30,gentra:17,nexia3:15,nexia1:14,nexia:15,spark:16,damas:8};
  const TMP=TM?TM.filter(m=>m&&m.body&&m.fixed&&PARK_W[m.name]&&!m.big&&!m.beacons):[];
  if(TMP.length){
    models=TMP.map(m=>({name:m.name,len:m.len,wid:m.wid,body:m.body,fixed:m.fixed,lights:m.lights,lod:m.lod||null,w:PARK_W[m.name],bodyMat:m.ib&&m.ib.material,fixedMat:m.ifx&&m.ifx.material}));
  }else{ // fallback: simple sedan
    const b=new THREE.BoxGeometry(1.73,.62,4.4).translate(0,.62,0),cab=new THREE.BoxGeometry(1.5,.48,2.2).translate(0,1.17,.25);
    const {mergeGeometries}=await import('three/addons/utils/BufferGeometryUtils.js');
    const wh=[];for(const x of[-.78,.78])for(const z of[-1.35,1.35])wh.push(new THREE.CylinderGeometry(.31,.31,.2,10).rotateZ(Math.PI/2).translate(x,.31,z));
    models=[{len:4.4,wid:1.73,body:mergeGeometries([b,cab]),fixed:mergeGeometries(wh),lights:null,w:1}];
  }
  const WSUM=models.reduce((a,m)=>a+m.w,0);
  const bodyM=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.55,roughness:.34,envMapIntensity:1.1});
  const fixedM=models[0].fixedMat||new THREE.MeshStandardMaterial({color:0x1a1a1a,vertexColors:!!(models[0].fixed.attributes.color),metalness:.35,roughness:.35});
  const lampM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.25,metalness:.1});
  const IMs=[];
  for(const M of models){
    const mk=(g,m,sh)=>{const im=new THREE.InstancedMesh(g,m,CAP);im.count=0;im.frustumCulled=false;im.castShadow=sh;im.receiveShadow=true;ctx.scene.add(im);IMs.push(im);return im};
    M.ib=mk(M.body,bodyM,true);M.ifx=mk(M.fixed,fixedM,true);M.il=M.lights?mk(M.lights,lampM,false):null;
    M.ib.setColorAt(0,new THREE.Color(1,1,1));
    // distant parked cars use the low-detail version of the same model (no shadows)
    if(M.lod){M.lb=mk(M.lod.body,bodyM,false);M.lfx=mk(M.lod.fixed,fixedM,false);M.ll=mk(M.lod.lights,lampM,false);M.lb.setColorAt(0,new THREE.Color(1,1,1))}
  }
  const PAL=[['#f2f2ef',42],['#c2c5c9',20],['#8e9195',8],['#141517',14],['#3a3d42',6],['#1d2b4a',3],['#c8b89a',3],['#7a1414',2],['#2f4f3a',2]];
  const PSUM=PAL.reduce((a,p)=>a+p[1],0);
  const pick=(arr,sum,u)=>{let s=u*sum;for(let i=0;i<arr.length;i++){s-=arr[i][1]!==undefined&&typeof arr[i][1]==='number'?arr[i][1]:arr[i].w;if(s<=0)return i}return 0};

  // ---------------------------------------------------------------- per tile
  const tiles=new Map(); // tile -> {cx,cz,cars:[{x,z,h,mi,col,occ}]}
  const tmpC=new THREE.Color();
  function build(tile,d){
    const P=[],U=[];
    if(d.pk)for(const r of d.pk)triFlat(r,Y_LOT,P,U);
    const lot=flat(P,U,lotM);if(lot){lot.name='parkLot';tile.group.add(lot)}
    const ps=d.ps;if(!ps||!ps.length)return;
    const MP=[];const cars=[];
    const line=(x0,z0,x1,z1,w)=>{const dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz)||1,nx=-dz/L*w/2,nz=dx/L*w/2;
      MP.push(x0+nx,Y_MARK,z0+nz, x1+nx,Y_MARK,z1+nz, x1-nx,Y_MARK,z1-nz, x0+nx,Y_MARK,z0+nz, x1-nx,Y_MARK,z1-nz, x0-nx,Y_MARK,z0-nz)};
    for(const s of ps){const [x,z,a]=s;const rx=Math.cos(a),rz=Math.sin(a),fx=-rz,fz=rx; // row dir r, depth dir f
      for(const sd of[-1.25,1.25]){const bx=x+rx*sd,bz=z+rz*sd;line(bx-fx*2.5,bz-fz*2.5,bx+fx*2.5,bz+fz*2.5,.12)}
      const u=hash(x,z,1);
      const nose=hash(x,z,2)<.5?1:-1,jit=(hash(x,z,3)-.5)*.3,jd=(hash(x,z,4)-.5)*.3,ja=(hash(x,z,5)-.5)*(6*Math.PI/180);
      const ffx=fx*nose,ffz=fz*nose,h=Math.atan2(-ffx,-ffz)+ja;
      const mi=models.length>1?pick(models,WSUM,hash(x,z,6)):0;const M=models[mi];
      const cx=x+rx*jit+fx*jd,cz=z+rz*jit+fz*jd;
      tmpC.set(PAL[pick(PAL,PSUM,hash(x,z,7))][0]).offsetHSL(0,0,(hash(x,z,8)-.5)*.05);
      const car={x:cx,z:cz,h,mi,col:tmpC.getHex(),u};cars.push(car);
      // collision: cars of the always-present (night) subset — 2 diagonals
      if(u<NIGHT_OCC){const hl=M.len/2,hw=M.wid/2,cf=-Math.sin(h),sf=-Math.cos(h); // forward (cf,sf), right (-sf,cf)
        const c=(l,w)=>[cx+cf*l-sf*w,cz+sf*l+cf*w];const A=c(hl,hw),B=c(-hl,-hw),C=c(hl,-hw),D=c(-hl,hw);
        try{ctx.addSeg(tile,A[0],A[1],B[0],B[1]);ctx.addSeg(tile,C[0],C[1],D[0],D[1])}catch(e){}}
    }
    if(MP.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(MP,3));
      const n=new Float32Array(MP.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(n,3));
      const m=new THREE.Mesh(g,stallM);m.receiveShadow=true;m.matrixAutoUpdate=false;m.name='parkStalls';tile.group.add(m)}
    const [i,j]=String(tile.key).split('_').map(Number);
    tiles.set(tile,{cx:(i+.5)*ctx.TS,cz:(j+.5)*ctx.TS,cars});dirty=true;
  }

  // ---------------------------------------------------------------- occupancy + budget
  const DAY_OCC=.7,NIGHT_OCC=.35;let occ=DAY_OCC;
  function occFor(night){return NIGHT_OCC+(DAY_OCC-NIGHT_OCC)*(1-night)}
  let dirty=true,lastF=null;
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),pv=new THREE.Vector3(),sv=new THREE.Vector3(1,1,1),yAx=new THREE.Vector3(0,1,0),col=new THREE.Color();
  function refill(){
    const drv=ctx.car&&ctx.car.visible&&ctx.cs;const F=drv?ctx.cs:ctx.controls.target;lastF={x:F.x,z:F.z};
    const T=[...tiles.values()].map(t=>({t,d:Math.hypot(t.cx-F.x,t.cz-F.z)})).sort((a,b)=>a.d-b.d);
    const n=models.map(()=>0),nl=models.map(()=>0);let total=0;
    outer:for(const {t} of T)for(const c of t.cars){if(c.u>=occ)continue;if(total>=CAP)break outer;
      const M=models[c.mi];total++;
      q.setFromAxisAngle(yAx,c.h);pv.set(c.x,Y_CAR,c.z);m4.compose(pv,q,sv);col.setHex(c.col);
      if(M.lb&&Math.hypot(c.x-F.x,c.z-F.z)>NEAR_FULL){const k=nl[c.mi]++;M.lb.setMatrixAt(k,m4);M.lfx.setMatrixAt(k,m4);M.ll.setMatrixAt(k,m4);M.lb.setColorAt(k,col);continue}
      const k=n[c.mi]++;M.ib.setMatrixAt(k,m4);M.ifx.setMatrixAt(k,m4);if(M.il)M.il.setMatrixAt(k,m4);M.ib.setColorAt(k,col)}
    models.forEach((M,i)=>{for(const im of[M.ib,M.ifx,M.il]){if(!im)continue;im.count=n[i];im.instanceMatrix.needsUpdate=true}if(M.ib.instanceColor)M.ib.instanceColor.needsUpdate=true;
      if(M.lb){for(const im of[M.lb,M.lfx,M.ll]){im.count=nl[i];im.instanceMatrix.needsUpdate=true}if(M.lb.instanceColor)M.lb.instanceColor.needsUpdate=true}});
    dirty=false;ctx.parking.drawn=total}

  function setNight(night){occ=occFor(night);lotM.emissiveIntensity=ctx.mat&&ctx.mat.road?ctx.mat.road.emissiveIntensity:night*.6;bodyM.envMapIntensity=1.1-night*.7;dirty=true}
  {const h=ctx.getHour?ctx.getHour():16.5,t=(h-6)/13.5,elev=Math.sin(Math.PI*Math.min(Math.max(t,-.15),1.15))*62;setNight(1-THREE.MathUtils.smoothstep(elev,-6,6))}

  ctx.parking={get tiles(){return tiles},drawn:0,models,refresh:()=>{dirty=true}};
  ctx.hooks.tileBuilt.push((tile,d)=>{try{build(tile,d)}catch(e){console.warn('parking tile',e)}});
  ctx.hooks.tileDisposed.push(tile=>{try{if(tiles.delete(tile))dirty=true}catch(e){}});
  let acc=0;
  ctx.hooks.frame.push(dt=>{try{acc+=dt;if(acc<.5)return;acc=0;
    if(!dirty&&lastF){const drv=ctx.car&&ctx.car.visible&&ctx.cs;const F=drv?ctx.cs:ctx.controls.target;if(Math.hypot(F.x-lastF.x,F.z-lastF.z)>50)dirty=true}
    if(dirty)refill()}catch(e){console.warn('parking frame',e)}});
  ctx.hooks.timeChanged.push((h,{night})=>{try{setNight(night)}catch(e){}});
}
