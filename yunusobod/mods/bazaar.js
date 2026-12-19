// bazaar.js — dehqon bozorlari (market ground, stalls, produce) + crowds at hotspots (hs)
// Per tile: 1 market-ground mesh + 6 InstancedMeshes for stalls. Crowds: own 3 InstancedMeshes
// (people.js body + GPU walk cycle), nearest-to-camera budget.
export default async function(ctx){
try{
const THREE=ctx.THREE;
const rnd=Math.random;
const pick=a=>a[(rnd()*a.length)|0];
const TS=ctx.TS||500;
const $=id=>document.getElementById(id);
const hudEl=$('hud');
const isDrive=()=>!!(hudEl&&!hudEl.hidden);
const isWalk=()=>!!(ctx.walk&&ctx.walk.active);
const isG=()=>!!(ctx.tileRoot&&ctx.tileRoot.visible===false);

let hour=12;try{hour=ctx.getHour()}catch(e){}
const marketOpen=h=>{h=((h%24)+24)%24;return h>=6&&h<19.3};
let open=marketOpen(hour);

// ======================= textures =======================
function canvasTex(w,h,draw,rep=true){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping}t.anisotropy=4;return t}
const groundTex=canvasTex(512,512,(g,w,h)=>{
  g.fillStyle='#8d8a84';g.fillRect(0,0,w,h);
  const id=g.getImageData(0,0,w,h),d=id.data;
  for(let i=0;i<d.length;i+=4){const n=(rnd()-0.5)*26;d[i]+=n;d[i+1]+=n;d[i+2]+=n}
  g.putImageData(id,0,0);
  for(let k=0;k<70;k++){const x=rnd()*w,y=rnd()*h,r=10+rnd()*60;const gr=g.createRadialGradient(x,y,0,x,y,r);
    const dark=rnd()<0.6;gr.addColorStop(0,dark?'rgba(40,38,34,0.22)':'rgba(190,185,175,0.18)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r)}
  // concrete slab joints + cracks
  g.strokeStyle='rgba(50,48,44,0.35)';g.lineWidth=2;
  for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*w/4,0);g.lineTo(i*w/4,h);g.stroke();g.beginPath();g.moveTo(0,i*h/4);g.lineTo(w,i*h/4);g.stroke()}
  g.lineWidth=1;g.strokeStyle='rgba(35,33,30,0.4)';
  for(let k=0;k<25;k++){let x=rnd()*w,y=rnd()*h;g.beginPath();g.moveTo(x,y);for(let s=0;s<6;s++){x+=(rnd()-0.5)*30;y+=(rnd()-0.5)*30;g.lineTo(x,y)}g.stroke()}
});
const fabricTex=canvasTex(128,128,(g,w,h)=>{
  g.fillStyle='#f2f2f2';g.fillRect(0,0,w,h);
  for(let x=0;x<w;x+=2){g.fillStyle=`rgba(0,0,0,${0.02+rnd()*0.03})`;g.fillRect(x,0,1,h)}
  for(let k=0;k<8;k++){const y=rnd()*h;g.fillStyle='rgba(0,0,0,0.05)';g.fillRect(0,y,w,3+rnd()*6)}
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(80,70,50,0.12)');gr.addColorStop(0.5,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(80,70,50,0.18)');g.fillStyle=gr;g.fillRect(0,0,w,h)});
const stripeTex=canvasTex(128,128,(g,w,h)=>{
  g.fillStyle='#f4f4f0';g.fillRect(0,0,w,h);
  for(let i=0;i<8;i+=2){g.fillStyle='#8a8a8a';g.fillRect(i*w/8,0,w/8,h)}
  for(let x=0;x<w;x+=2){g.fillStyle=`rgba(0,0,0,${0.02+rnd()*0.03})`;g.fillRect(x,0,1,h)}
  const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(80,70,50,0.12)');gr.addColorStop(1,'rgba(80,70,50,0.2)');g.fillStyle=gr;g.fillRect(0,0,w,h)});

// ======================= materials =======================
const groundMat=new THREE.MeshStandardMaterial({map:groundTex,roughness:0.95,metalness:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const counterMat=new THREE.MeshStandardMaterial({roughness:0.85,metalness:0.05});
const poleMat=new THREE.MeshStandardMaterial({color:0x6d7175,roughness:0.6,metalness:0.5});
const canopyMat=new THREE.MeshStandardMaterial({map:fabricTex,roughness:0.9,side:THREE.DoubleSide});
const stripeMat=new THREE.MeshStandardMaterial({map:stripeTex,roughness:0.9,side:THREE.DoubleSide});
const crateMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.9});
const produceMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.7});

// ======================= stall geometry (local: x along row, z toward aisle, y up) =======================
function mergeGeos(list,withColor){
  let n=0;const gs=list.map(([g,col])=>{g=g.index?g.toNonIndexed():g;n+=g.attributes.position.count;return [g,col]});
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2),colr=withColor?new Float32Array(n*3):null;let o=0;
  for(const [g,col] of gs){const c=g.attributes.position.count;pos.set(g.attributes.position.array,o*3);
    if(!g.attributes.normal)g.computeVertexNormals();nor.set(g.attributes.normal.array,o*3);
    if(g.attributes.uv)uv.set(g.attributes.uv.array,o*2);
    if(colr){for(let i=0;i<c;i++){const cc=typeof col==='function'?col(i):col;colr[(o+i)*3]=cc[0];colr[(o+i)*3+1]=cc[1];colr[(o+i)*3+2]=cc[2]}}
    o+=c}
  const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  if(colr)out.setAttribute('color',new THREE.BufferAttribute(colr,3));out.computeBoundingSphere();return out}
const box=(w,h,d,x,y,z)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);return g};
const CZ=0.2,CD=1.3,CH=0.9,CW=2.8;  // counter centre z, depth, height, width
// counter: top slab + front skirt + side panels
const counterGeo=mergeGeos([
  [box(CW,0.05,CD,0,CH-0.025,CZ)],
  [box(CW,CH-0.1,0.03,0,(CH-0.05)/2,CZ+CD/2-0.03)],
  [box(0.04,CH-0.05,CD,-CW/2+0.02,(CH-0.05)/2,CZ)],[box(0.04,CH-0.05,CD,CW/2-0.02,(CH-0.05)/2,CZ)],
  [box(CW-0.1,0.03,CD-0.1,0,0.25,CZ)]]);
const PX=1.42,PZ0=-1.2,PZ1=1.2,PH=2.4;
const poleGeo=mergeGeos([[-PX,PZ0],[PX,PZ0],[-PX,PZ1],[PX,PZ1]].map(([x,z])=>{const g=new THREE.CylinderGeometry(0.025,0.025,PH,5,1);g.translate(x,PH/2,z);return [g]})
  .concat([[box(2*PX,0.04,0.04,0,PH,PZ0)],[box(2*PX,0.04,0.04,0,PH,PZ1)]]));
// pitched canopy with front valance
function canopyGeometry(){
  const W=1.47,z0=-1.35,z1=1.6,eave=2.4,ridge=2.78,zr=0.05,val=0.28;
  const P=[],U=[];
  const quad=(a,b,c,d,ua,ub,uc,ud)=>{P.push(...a,...b,...c,...a,...c,...d);U.push(...ua,...ub,...uc,...ua,...uc,...ud)};
  quad([-W,eave,z0],[W,eave,z0],[W,ridge,zr],[-W,ridge,zr],[0,0],[1,0],[1,0.48],[0,0.48]);
  quad([-W,ridge,zr],[W,ridge,zr],[W,eave,z1],[-W,eave,z1],[0,0.5],[1,0.5],[1,1],[0,1]);
  quad([-W,eave,z1],[W,eave,z1],[W,eave-val,z1+0.02],[-W,eave-val,z1+0.02],[0,0.9],[1,0.9],[1,1],[0,1]);
  quad([-W,eave,z0],[-W,eave-val*0.6,z0-0.01],[W,eave-val*0.6,z0-0.01],[W,eave,z0],[0,0.9],[0,1],[1,1],[1,0.9]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();g.computeBoundingSphere();return g}
const canopyGeo=canopyGeometry();
// crates: 3 front (tilted display) + 1 back row raised
const crateSpots=[[-0.92,0.55],[0,0.55],[0.92,0.55],[-0.46,-0.1],[0.46,-0.1]];
const woodCol=()=>{const k=0.85+rnd()*0.3;return [0.55*k,0.4*k,0.24*k]};
const crateGeo=mergeGeos(crateSpots.flatMap(([x,z],i)=>{const y=CH+(i>2?0.18:0);const c=woodCol();
  const list=[[box(0.82,0.04,0.5,x,y+0.02,z),c],[box(0.82,0.18,0.03,x,y+0.09,z+0.235),c],[box(0.82,0.18,0.03,x,y+0.09,z-0.235),c],[box(0.03,0.18,0.5,x-0.395,y+0.09,z),c],[box(0.03,0.18,0.5,x+0.395,y+0.09,z),c]];
  if(i>2)list.push([box(0.8,0.18,0.48,x,CH+0.09,z),[0.45,0.45,0.47]]);return list}),true);
// produce heaps: bumpy squashed icospheres (relative to counter top centre so the instance can scale them)
function heap(x,y,z,rx,ry,rz){const g=new THREE.IcosahedronGeometry(1,1).toNonIndexed();const p=g.attributes.position;
  const key=v=>(v[0]*73.1+v[1]*19.7+v[2]*41.3).toFixed(3);const disp=new Map();
  for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i)];const k=key(v);if(!disp.has(k))disp.set(k,0.82+rnd()*0.3);const s=disp.get(k);
    p.setXYZ(i,v[0]*s*rx+x,Math.max(v[1],-0.1)*s*ry+y,v[2]*s*rz+z)}
  g.computeVertexNormals();return g}
const produceGeo=mergeGeos(crateSpots.map(([x,z],i)=>{const y=(i>2?0.18:0)+0.12;const shade=[1,0.86,0.95,0.9,0.8][i];
  return [heap(x,y,z-CZ,0.36,0.13,0.21),j=>{const k=shade*(0.8+rnd()*0.35);return [k,k,k]}]}),true);
produceGeo.translate(0,0,0);
const PROD_ORIGIN=new THREE.Vector3(0,CH,CZ);

const hexC=h=>new THREE.Color(h);
const CANOPY_COLS=['#5f7f9c','#6f8fae','#4b6a8a','#4f7d5a','#6b8f5e','#a8463c','#b65a48','#d8d4c8','#c9c3b5','#3f5f7c','#8a9aa6','#7a6a9a'].map(hexC);
const STRIPE_COLS=['#5d86b0','#b9483c','#4a8a5a','#c98a2a','#3c5d8c'].map(hexC);
const COUNTER_COLS=['#7a5a3a','#8a6a46','#6a4c30','#8c8f92','#a3a6a8','#3f6a8f','#e6e2d8','#5a7f9a'].map(hexC);
const PRODUCE=[
  ['#d8c25a','#3f6d2c','#c9b04a','#4a7a32'],   // 0 melons / watermelons
  ['#c3301f','#b52a1c','#d0452a'],             // 1 tomatoes
  ['#a8302a','#9cb33a','#c2452e','#d1b23a'],   // 2 apples / pears
  ['#4c8a2f','#5d9a3a','#3e7a2a','#7aa83f'],   // 3 greens / herbs / cucumbers
  ['#c7782a','#5a3a22','#d6a24a','#8a5a2e'],   // 4 dried fruit, raisins, nuts
  ['#c9945a','#b0845a','#d8681e','#c8a070','#e0d6b8'], // 5 bread, potatoes, carrots, onions
].map(a=>a.map(hexC));
const GOODS=['#8a6a48','#b0905e','#3a4a6a','#7a2a2a','#2e2e32','#5a6a7a','#c8c0b0','#4a6a3a','#9a7a3a','#606468'].map(hexC);
const PROD_SCALE=[1.45,1,1.05,1.15,0.9,1.1];

// ======================= helpers =======================
const inRing=(r,X,Z)=>{let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const xi=r[i],zi=r[i+1],xj=r[j],zj=r[j+1];if((zi>Z)!==(zj>Z)&&X<(xj-xi)*(Z-zi)/(zj-zi)+xi)c=!c}return c};
function polyList(polys){const out=[];for(const rings of polys||[]){const r=rings&&rings[0];if(!r||r.length<6)continue;let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
  for(let i=0;i<r.length;i+=2){if(r[i]<x0)x0=r[i];if(r[i]>x1)x1=r[i];if(r[i+1]<z0)z0=r[i+1];if(r[i+1]>z1)z1=r[i+1]}out.push({rings,x0,z0,x1,z1})}return out}
const inPolys=(list,x,z)=>{if(!list)return false;const X=x*10,Z=z*10;for(const p of list){if(X<p.x0||X>p.x1||Z<p.z0||Z>p.z1)continue;let c=false;for(const r of p.rings)if(inRing(r,X,Z))c=!c;if(c)return true}return false};
const tkey=(x,z)=>Math.floor(x/TS)+'_'+Math.floor(z/TS);
const tdata=new Map(); // key -> {bld,walk,foot,mp,stalls,meshes,cx,cz}
function td(x,z){return tdata.get(tkey(x,z))}
function inBuilding(x,z){const t=td(x,z);if(!t)return false;return inPolys(t.bld,x,z)||inPolys(t.bld,x+0.4,z)||inPolys(t.bld,x,z+0.4)}
function groundY(x,z){const t=td(x,z);if(!t)return 0;if(inPolys(t.walk,x,z))return 0.16;if(inPolys(t.mp,x,z))return 0.05;if(inPolys(t.foot,x,z))return 0.065;return 0}

// ======================= market ground =======================
function groundMesh(polys){
  const geos=[];
  for(const rings of polys){try{const r=rings[0];if(!r||r.length<6)continue;
    const toV=rr=>{const v=[];for(let i=0;i<rr.length;i+=2)v.push(new THREE.Vector2(rr[i]/10,-rr[i+1]/10));return v};
    const shape=new THREE.Shape(toV(r));for(let k=1;k<rings.length;k++)if(rings[k]&&rings[k].length>=6)shape.holes.push(new THREE.Path(toV(rings[k])));
    const g=new THREE.ShapeGeometry(shape);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/24,uv.getY(i)/24);
    g.rotateX(-Math.PI/2);geos.push(g.index?g.toNonIndexed():g)}catch(e){}}
  if(!geos.length)return null;
  const geo=mergeGeos(geos.map(g=>[g]));geo.translate(0,0.05,0);
  const m=new THREE.Mesh(geo,groundMat);m.receiveShadow=true;m.name='bazaar-ground';return m}

// ======================= stalls per tile =======================
const _m=new THREE.Matrix4(),_m2=new THREE.Matrix4(),_c=new THREE.Color();
function buildStalls(tile,st){
  const n=st.length;if(!n)return null;
  // spatial hash for facing detection
  const H=new Map(),hk=(x,z)=>Math.floor(x/4)+','+Math.floor(z/4);
  st.forEach((s,i)=>{const k=hk(s[0],s[1]);let a=H.get(k);if(!a)H.set(k,a=[]);a.push(i)});
  const near=(x,z,r)=>{const out=[];const gx=Math.floor(x/4),gz=Math.floor(z/4);const R=Math.ceil(r/4);
    for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++){const l=H.get((gx+a)+','+(gz+b));if(l)for(const i of l){const s=st[i];if((s[0]-x)**2+(s[1]-z)**2<r*r)out.push(i)}}return out};
  const stalls=[];
  for(let i=0;i<n;i++){const [x,z,a,v]=st[i];const rx=Math.cos(a),rz=Math.sin(a),nx=-rz,nz=rx;
    let f=0;
    if(near(x+nx*2.5,z+nz*2.5,1.3).length)f=-1;else if(near(x-nx*2.5,z-nz*2.5,1.3).length)f=1;
    else if(near(x+nx*5.7,z+nz*5.7,1.5).length)f=1;else if(near(x-nx*5.7,z-nz*5.7,1.5).length)f=-1;else f=((i*7)%3===0)?-1:1;
    const fx=nx*f,fz=nz*f;
    stalls.push({x,z,a,v,rx,rz,fx,fz,ax:x+fx*2.85,az:z+fz*2.85,cx:x+fx*1.6,cz:z+fz*1.6,nb:null})}
  // aisle neighbours (same aisle line, within 12 m)
  for(const s of stalls){s.nb=[];for(const j of near(s.x,s.z,13)){const o=stalls[j];if(o===s)continue;
    const dx=o.ax-s.ax,dz=o.az-s.az;if(Math.abs(dx*s.fx+dz*s.fz)<0.9&&Math.abs(s.rx*o.rx+s.rz*o.rz)>0.93)s.nb.push(o)}}
  // instanced meshes
  const mk=(geo,mat,count,col,shadow)=>{const m=new THREE.InstancedMesh(geo,mat,Math.max(1,count));m.count=0;
    if(col)m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1,count)*3),3);m.castShadow=shadow;m.receiveShadow=true;m.name='bazaar';tile.group.add(m);return m};
  const nStripe=stalls.filter((s,i)=>((i*2654435761)>>>0)%100<22).length;
  const counter=mk(counterGeo,counterMat,n,true,true),poles=mk(poleGeo,poleMat,n,false,false),
    canopy=mk(canopyGeo,canopyMat,n,true,true),stripe=mk(canopyGeo,stripeMat,nStripe+1,true,true),
    crates=mk(crateGeo,crateMat,n,false,false),produce=mk(produceGeo,produceMat,n,true,false);
  let ci=0;
  stalls.forEach((s,i)=>{const h=((i*2654435761)>>>0);
    // local x = row (sign chosen to keep right-handed), local z = face
    const Xx=s.fz,Xz=-s.fx; // X×Y must equal Z(face)
    _m.set(Xx,0,s.fx,s.x, 0,1,0,0, Xz,0,s.fz,s.z, 0,0,0,1);
    const k=counter.count++;counter.setMatrixAt(k,_m);counter.setColorAt(k,_c.copy(COUNTER_COLS[h%COUNTER_COLS.length]).multiplyScalar(0.85+(h>>>8)%30/100));
    poles.setMatrixAt(poles.count++,_m);
    if(h%100<22){const j=stripe.count++;stripe.setMatrixAt(j,_m);stripe.setColorAt(j,_c.copy(STRIPE_COLS[(h>>>4)%STRIPE_COLS.length]))}
    else{const j=canopy.count++;canopy.setMatrixAt(j,_m);canopy.setColorAt(j,_c.copy(CANOPY_COLS[(h>>>4)%CANOPY_COLS.length]).multiplyScalar(0.8+(h>>>12)%25/100))}
    const empty=(h>>>6)%100<7||(s.v===5&&(h>>>9)%3===0);
    if(!empty){crates.setMatrixAt(crates.count++,_m);
      const food=foodAt(s.x,s.z);const pal=food?(PRODUCE[s.v%6]||PRODUCE[0]):GOODS;const sc=food?(PROD_SCALE[s.v%6]||1):1.35;
      _m2.makeTranslation(PROD_ORIGIN.x,PROD_ORIGIN.y,PROD_ORIGIN.z).multiply(new THREE.Matrix4().makeScale(1,sc,sc>1.2?1.15:1));
      const j=produce.count++;produce.setMatrixAt(j,_m.clone().multiply(_m2));produce.setColorAt(j,_c.copy(pal[(h>>>10)%pal.length]))}});
  for(const m of [counter,poles,canopy,stripe,crates,produce]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.computeBoundingSphere()}
  crates.visible=produce.visible=open;
  return {stalls,near,detail:[crates,produce],all:[counter,poles,canopy,stripe,crates,produce]}}

// ======================= people geometry (copied from people.js) =======================
const parts=[];
function add(g,part,slot,{x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0}={}){
  if(g.index)g=g.toNonIndexed();g.deleteAttribute('uv');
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
const HIP=0.88,SH=1.42;
function legs(trouser,dress){for(const s of [-1,1]){const p=(s<0?1:2)+(dress?4:0);
  add(cyl(0.068,0.052,0.08,HIP,7),p,trouser?2:0,{x:s*0.092});add(new THREE.BoxGeometry(0.1,0.075,0.25),p,4,{x:s*0.092,y:0.04,z:0.035})}}
function arms(sleeveLong){for(const s of [-1,1]){const p=s<0?3:4;
  add(cyl(0.056,0.048,1.13,SH+0.02,6),p,1,{x:s*0.225});add(cyl(0.046,0.04,0.86,1.14,6),p,sleeveLong?1:0,{x:s*0.228});add(new THREE.SphereGeometry(0.045,6,4),p,0,{x:s*0.23,y:0.83})}}
function headNeck(){add(cyl(0.05,0.055,1.44,1.56,6),0,0);add(new THREE.SphereGeometry(0.1,10,8),0,0,{y:1.645,z:0.01,sx:0.88,sy:1.12})}
function torso(r0,r1,y0,y1,slot=1){add(cyl(r1,r0,y0,y1,9),0,slot,{sz:0.62});add(new THREE.SphereGeometry(r1,9,5,0,Math.PI*2,0,Math.PI/2),0,slot,{y:y1,sz:0.62,sy:0.35})}
legs(true);add(new THREE.BoxGeometry(0.33,0.16,0.2),0,2,{y:HIP+0.02});torso(0.165,0.205,0.94,1.42);arms(false);headNeck();
add(new THREE.SphereGeometry(0.108,10,6,0,Math.PI*2,0,Math.PI*0.5),0,3,{y:1.66,z:-0.004,sx:0.9,sy:0.9});
const gMan=merge();
legs(false,true);add(cyl(0.175,0.31,0.12,1.0,10),0,2,{sz:0.88});torso(0.15,0.185,0.98,1.40);arms(true);headNeck();
add(new THREE.SphereGeometry(0.115,10,8),0,3,{y:1.655,z:-0.028,sx:0.95,sy:1.1});add(cyl(0.08,0.2,1.36,1.56,9),0,3,{sz:0.7,z:-0.01});
const gDress=merge();
legs(true);add(new THREE.BoxGeometry(0.31,0.16,0.19),0,2,{y:HIP+0.02});torso(0.15,0.185,0.94,1.40);arms(false);headNeck();
add(new THREE.SphereGeometry(0.112,10,6,0,Math.PI*2,0,Math.PI*0.55),0,3,{y:1.655,z:-0.01,sx:0.95,sy:1.0});add(new THREE.BoxGeometry(0.2,0.26,0.07),0,3,{y:1.5,z:-0.085});
const gCasual=merge();
const uTime={value:0};
const pmat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.88,metalness:0});
pmat.onBeforeCompile=sh=>{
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
pmat.customProgramCacheKey=()=>'ppl1';
const CAP=1500,RADIUS=520;
const meshes=[gMan,gDress,gCasual].map(g=>{
  const geo=g.clone();const at={};
  for(const k of ['iTop','iBot','iHair','iSkin']){at[k]=new THREE.InstancedBufferAttribute(new Float32Array(CAP*3),3);geo.setAttribute(k,at[k])}
  at.iWalk=new THREE.InstancedBufferAttribute(new Float32Array(CAP*2),2);geo.setAttribute('iWalk',at.iWalk);
  const m=new THREE.InstancedMesh(geo,pmat,CAP);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count=0;m.frustumCulled=false;m.castShadow=true;m.receiveShadow=false;m.name='crowd';m.userData.at=at;ctx.scene.add(m);return m});
const hex=h=>{const c=new THREE.Color(h);return [c.r,c.g,c.b]};
const SKIN=['#c99a78','#b98a68','#d6a888','#a87656','#c08e6a','#e0b496','#9c6c4e'].map(hex);
const HAIR=['#16110e','#1d1611','#2a1d14','#0f0d0c','#3a2a1e','#5a5550'].map(hex);
const M_TOP=['#f2f2ee','#eef0f2','#a9c3de','#8eaccc','#5b6f8a','#2b2d33','#7d7f84','#d8cfbd','#3d4a5c','#e8e4da','#6e4b3a','#26364d'].map(hex);
const M_BOT=['#1c1d21','#25272c','#2e3138','#1f2a3e','#3b3f46','#2c3e5c','#3a3026','#4a4e55'].map(hex);
const D_DRESS=['#5a1f2b','#1f2840','#141416','#29402f','#4e2f4f','#6b4a2f','#7a2a35','#2b4a5e','#565a5f','#8a6f55'].map(hex);
const SCARF=['#ece8df','#d9cbb4','#1a1a1c','#9fb4c8','#c9a9a6','#6f6a7a','#e6dccf','#3b4a5a'].map(hex);
const W_TOP=['#efe9e2','#c43f4f','#3f6d9e','#e7c9b8','#2a2b30','#7f9c7a','#d9b45a','#8a6aa0','#f2f2f2','#5f7f9f'].map(hex);
const W_BOT=['#1d1e23','#2a3a58','#3b3f46','#5b4636','#1a1a1c','#6b6e75'].map(hex);
const K_TOP=['#d8433b','#3b7bd8','#f0c23b','#3fa35f','#ffffff','#e57fb0','#2d2f3a','#ff8c3a'].map(hex);
const K_BOT=['#2a3a58','#1d1e23','#4a6fa5','#5b4636','#3b3f46'].map(hex);
const jit=(c,a=0.06)=>{const k=1+(rnd()-0.5)*2*a;return [c[0]*k,c[1]*k,c[2]*k]};
function makeLook(market){
  const r=rnd();let type,top,bot,hair,skin=jit(pick(SKIN),0.05),scale;
  const wDress=market?0.36:0.24;
  if(r<0.46){type=0;top=pick(M_TOP);bot=pick(M_BOT);hair=pick(HAIR);scale=(1.66+rnd()*0.2)/1.75}
  else if(r<0.46+wDress){type=1;top=pick(D_DRESS);bot=rnd()<0.6?top:pick(D_DRESS);hair=pick(SCARF);scale=(1.55+rnd()*0.15)/1.72}
  else if(r<0.92){type=2;top=pick(W_TOP);bot=pick(W_BOT);hair=pick(HAIR);scale=(1.56+rnd()*0.16)/1.72}
  else {type=rnd()<0.6?0:2;top=pick(K_TOP);bot=pick(K_BOT);hair=pick(HAIR);scale=0.62+rnd()*0.17}
  return {type,top:jit(top),bot:jit(bot),hair:jit(hair,0.04),skin,scale}}

// ======================= crowd agents =======================
const tileAgents=new Map();
function randIn(hx,hz,R,tries=10){for(let t=0;t<tries;t++){const a=rnd()*6.283,r=R*Math.sqrt(rnd());const x=hx+Math.cos(a)*r,z=hz+Math.sin(a)*r;if(!inBuilding(x,z))return [x,z]}return null}
function ringPt(hx,hz,R){for(let t=0;t<10;t++){const a=rnd()*6.283,r=R*(0.75+rnd()*0.5);const x=hx+Math.cos(a)*r,z=hz+Math.sin(a)*r;
  if(!inBuilding(x,z)&&!inBuilding((x+hx)/2,(z+hz)/2))return [x,z]}return null}
function setTarget(p,x,z){p.tx=x;p.tz=z;p.state=0;const dx=x-p.x,dz=z-p.z;if(dx*dx+dz*dz>0.01)p.yawT=Math.atan2(dx,dz);p.wdirty=true}
function stand(p,t,yaw){p.state=1;p.timer=t;if(yaw!=null)p.yawT=yaw;p.wdirty=true}
function nextMarket(p){
  const s=p.stall;const opts=s.nb.length?s.nb:[s];
  if(rnd()<0.35){const o=rnd()<0.5?s:pick(opts);p.stall=o;const off=(rnd()-0.5)*1.8;
    setTarget(p,o.cx+o.rx*off,o.cz+o.rz*off);p.atCounter=true}
  else{const o=pick(opts);p.stall=o;const off=(rnd()-0.5)*2.4,lat=(rnd()-0.5)*1.4;
    setTarget(p,o.ax+o.rx*off+o.fx*lat,o.az+o.rz*off+o.fz*lat);p.atCounter=false}}
function arrive(p){
  const k=p.kind;
  if(p.mode==='mk'){if(p.atCounter){stand(p,4+rnd()*16,Math.atan2(-p.stall.fx,-p.stall.fz));p.atCounter=false;return}
    if(rnd()<0.2){stand(p,2+rnd()*6);return}nextMarket(p);return}
  if(k==='e'||k==='s'&&p.stream){
    if(p.toCentre){const q=ringPt(p.hx,p.hz,p.R*2.6);if(q){p.x=p.tx=q[0];p.z=p.tz=q[1]}else{p.x=p.hx;p.z=p.hz}
      // reverse stream: next goes from centre outward half the time
      if(rnd()<0.5){p.x=p.hx+(rnd()-0.5)*2;p.z=p.hz+(rnd()-0.5)*2;const q2=ringPt(p.hx,p.hz,p.R*2.6);if(q2){p.toCentre=false;setTarget(p,q2[0],q2[1]);return}}
      p.toCentre=true;setTarget(p,p.hx+(rnd()-0.5)*2,p.hz+(rnd()-0.5)*2);return}
    else{p.x=p.hx+(rnd()-0.5)*2;p.z=p.hz+(rnd()-0.5)*2;const q=ringPt(p.hx,p.hz,p.R*2.6);if(q){setTarget(p,q[0],q[1]);return}p.toCentre=true;setTarget(p,p.hx,p.hz);return}}
  // wander
  if(p.state===0&&rnd()<(k==='p'?0.45:0.4)){stand(p,(k==='p'?6:3)+rnd()*18);return}
  const q=randIn(p.hx,p.hz,p.R);if(q)setTarget(p,q[0],q[1]);else stand(p,5)}
function makeAgents(tile,d,stallInfo){
  const out=[];
  for(const h of d.hs||[]){try{
    const [hx,hz,R0,cnt0,kind]=h;const R=Math.max(6,R0||10);const cnt=Math.min(600,cnt0|0);
    let stalls=null;
    if(kind==='m'){const t=tdata.get(tkey(hx,hz));const si=t&&t.stallInfo||stallInfo;if(si){stalls=si.near(hx,hz,R*1.15).map(i=>si.stalls[i])}}
    for(let k=0;k<cnt;k++){
      const look=makeLook(kind==='m');const v=(kind==='p'?0.8:kind==='m'?0.75:1.15)+rnd()*0.4;
      const p={kind,hx,hz,R,look,v,x:hx,z:hz,tx:hx,tz:hz,state:0,timer:0,yaw:0,yawT:rnd()*6.28,r:rnd(),slot:-1,
        freq:Math.PI*2*v/(1.35*look.scale+0.1),ph:rnd()*6.28,y:0,wdirty:true};
      if(stalls&&stalls.length){p.mode='mk';const s=pick(stalls);p.stall=s;const off=(rnd()-0.5)*2.4;
        p.x=s.ax+s.rx*off+s.fx*(rnd()-0.5)*1.2;p.z=s.az+s.rz*off+s.fz*(rnd()-0.5)*1.2;
        if(rnd()<0.4){p.x=s.cx+s.rx*off*0.7;p.z=s.cz+s.rz*off*0.7;stand(p,rnd()*15,Math.atan2(-s.fx,-s.fz))}else nextMarket(p)}
      else if(kind==='e'||(kind==='s'&&rnd()<0.5)){p.stream=true;const q=ringPt(hx,hz,R*2.6);if(!q)continue;const f=rnd();
        p.x=hx+(q[0]-hx)*f;p.z=hz+(q[1]-hz)*f;if(rnd()<0.5){p.toCentre=true;setTarget(p,hx+(rnd()-0.5)*2,hz+(rnd()-0.5)*2)}else{p.toCentre=false;setTarget(p,q[0],q[1])}}
      else{const q=randIn(hx,hz,R);if(!q)continue;p.x=q[0];p.z=q[1];if(rnd()<0.45)stand(p,rnd()*20);else{const q2=randIn(hx,hz,R);if(q2)setTarget(p,q2[0],q2[1]);else stand(p,10)}}
      p.y=groundY(p.x,p.z);p.yaw=p.yawT;out.push(p)}
  }catch(e){console.warn('bazaar hs',e)}}
  return out}
function step(p,dt){
  if(p.state===1){p.timer-=dt;if(p.timer<=0)arrive(p);return}
  const dx=p.tx-p.x,dz=p.tz-p.z,l=Math.hypot(dx,dz);const s=p.v*dt;
  if(l<=s+0.05){p.x=p.tx;p.z=p.tz;arrive(p);return}
  p.x+=dx/l*s;p.z+=dz/l*s;p.yawT=Math.atan2(dx,dz)}

// ======================= density by time =======================
function densFor(h,kind){h=((h%24)+24)%24;
  if(kind==='m'){if(h<6||h>=19.5)return 0;if(h<7.5)return (h-6)/1.5;if(h>=18)return Math.max(0,1-(h-18)/1.5);return 1}
  if(kind==='e'||kind==='s'){if(h<5.5||h>=23.8)return 0.02;}
  if(h<5)return 0.05;if(h<6.5)return 0.12+(h-5)/1.5*0.35;if(h<8)return 0.5+(h-6.5)/1.5*0.5;
  if(h<19)return 1;if(h<22)return 1-(h-19)/3*(kind==='p'?0.5:0.7);return (kind==='p'?0.5:0.3)-(h-22)/2*0.24}
const dens={};const kinds=['m','c','s','e','p'];
function updDens(){for(const k of kinds)dens[k]=densFor(hour,k)}
updDens();

// ======================= tile hooks =======================
ctx.hooks.tileBuilt.push((tile,d)=>{try{
  const cx=(+tile.key.split('_')[0]+0.5)*TS,cz=(+tile.key.split('_')[1]+0.5)*TS;
  const t={bld:polyList((d.b||[]).map(o=>o[0])),walk:polyList(d.w),foot:polyList(d.f),mp:polyList(d.mp),stallInfo:null,cx,cz};
  tdata.set(tile.key,t);
  if(d.mp&&d.mp.length){const g=groundMesh(d.mp);if(g)tile.group.add(g)}
  if(d.st&&d.st.length)t.stallInfo=buildStalls(tile,d.st);
  for(const m of d.mk||[])addMarket(m);
  if(d.hs&&d.hs.length){tileAgents.set(tile.key,makeAgents(tile,d,t.stallInfo));dirty=true}
}catch(e){console.warn('bazaar tile',e)}});
ctx.hooks.tileDisposed.push(tile=>{try{tdata.delete(tile.key);if(tileAgents.delete(tile.key))dirty=true}catch(e){}});
ctx.hooks.timeChanged.push((h)=>{try{hour=h;updDens();dirty=true;const o=marketOpen(h);if(o!==open){open=o;for(const t of tdata.values())if(t.stallInfo)for(const m of t.stallInfo.detail)m.visible=open}}catch(e){}});

// ======================= market labels + search =======================
const MARKETS=new Map();
function marketType(n){n=String(n);
  if(/texno|fleshka|telefon/i.test(n))return ['Texnika bozori',false];
  if(/строит|qurilish/i.test(n))return ['Qurilish bozori',false];
  if(/вещев|kiyim/i.test(n))return ['Kiyim-kechak bozori',false];
  if(/majmua/i.test(n))return ['Savdo majmuasi',false];
  if(/оптов|ulgurji/i.test(n))return ['Ulgurji bozor',true];
  if(/dehqon|oloy|bozor/i.test(n))return ['Dehqon bozori',true];
  return ['Bozor',true]}
function foodAt(x,z){let best=null,bd=1e18;for(const e of MARKETS.values()){const d=(e.x-x)**2+(e.z-z)**2;if(d<bd){bd=d;best=e}}return !best||bd>500*500||best.food}
const css=document.createElement('style');
css.textContent=`#bzl{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.bztag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;font:700 13px Manrope,system-ui,sans-serif;color:#fff;background:rgba(120,62,20,.78);padding:3px 9px;border-radius:6px;border-left:3px solid #f2b45a;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.bztag small{display:block;font-weight:500;font-size:10.5px;opacity:.85}`;
document.head.appendChild(css);
const lay=document.createElement('div');lay.id='bzl';(ctx.labelsLayer&&ctx.labelsLayer.parentNode||document.body).appendChild(lay);
// known markets (from tile data) so search works before their tiles stream in
[['Oloy Bozori',-109.2,3889.0],['Fleshka texno-bozori (Malika)',-1228.3,1762.3],['Yunusobod dehqon bozori',418.6,-1187.1],['Строительный рынок',282.0,-1394.5],
 ['Ахмад-Дониш - вещевой',730.5,-1720.1],['Uch Qahramon savdo majmuasi',705.8,-3377.7],['Bozor',3216.4,-1949.1],['Юнусабадский оптовый рынок на реконструкции',4002.2,-177.0],['Bozor',4546.9,-392.1]]
 .forEach(m=>addMarket([m[0],m[1],m[2],10000],true));
function addMarket(m,pre){try{const [name,x,z,area]=m;if(!name)return;const key=name+'|'+Math.round(x/50)+'|'+Math.round(z/50);
  let e=MARKETS.get(key);if(e){if(!pre)e.area=area;return}
  const el=document.createElement('div');el.className='bztag';el.style.display='none';
  const nm=/bozor|рынок|majmua/i.test(name)?name:name+' bozori';const ty=marketType(nm);el.textContent=nm;const sm=document.createElement('small');sm.textContent=ty[0];el.appendChild(sm);
  lay.appendChild(el);MARKETS.set(key,{name:nm,x,z,area,el,vis:false,type:ty[0],food:ty[1]})}catch(e){}}
const _v=new THREE.Vector3();let lblAcc=0;
function updLabels(dt){lblAcc+=dt;
  const hide=isDrive()||isWalk()||isG();
  const cp=ctx.camera.position,W=innerWidth,H=innerHeight;
  for(const e of MARKETS.values()){let show=false;
    if(!hide){const d=Math.hypot(e.x-cp.x,e.z-cp.z,cp.y);if(d<600){_v.set(e.x,14,e.z).project(ctx.camera);
      if(_v.z<1&&_v.x>-1.1&&_v.x<1.1&&_v.y>-1.1&&_v.y<1.1){show=true;e.el.style.transform=`translate(${((_v.x+1)/2*W).toFixed(1)}px,${((1-_v.y)/2*H).toFixed(1)}px) translate(-50%,-100%)`}}}
    if(show!==e.vis){e.vis=show;e.el.style.display=show?'block':'none'}}}
// search integration: append markets to search.json results (search.js loads it lazily on first query)
try{const of=window.fetch.bind(window);
  window.fetch=function(u,o){try{const s=typeof u==='string'?u:(u&&u.url)||'';
    if(/(^|\/)search\.json(\?|$)/.test(s))return of(u,o).then(r=>r.json()).then(a=>{try{for(const e of MARKETS.values())a.unshift([e.name,e.type.toLowerCase(),Math.round(e.x),Math.round(e.z),5])}catch(_){}
      return new Response(JSON.stringify(a),{headers:{'Content-Type':'application/json'}})})}catch(e){}
    return of(u,o)}}catch(e){console.warn('bazaar search',e)}

// ======================= per-frame =======================
let active=[],dirty=true,acc=0,lastCam=new THREE.Vector3(1e9,0,0);
const cand=[];
function refresh(){
  const cp=ctx.camera.position;lastCam.copy(cp);const R2=RADIUS*RADIUS;cand.length=0;
  for(const arr of tileAgents.values())for(const p of arr){
    if(p.r>(dens[p.kind]??1))continue;const dx=p.x-cp.x,dz=p.z-cp.z;const d2=dx*dx+dz*dz;if(d2<R2){p.d2=d2;cand.push(p)}}
  if(cand.length>CAP){cand.sort((a,b)=>a.d2-b.d2);cand.length=CAP}
  for(const p of active)p.slot=-1;
  active=cand.slice();const cnt=[0,0,0];
  for(const p of active){const t=p.look.type,m=meshes[t],k=cnt[t]++;p.slot=k;const at=m.userData.at,L=p.look;
    at.iTop.array.set(L.top,k*3);at.iBot.array.set(L.bot,k*3);at.iHair.array.set(L.hair,k*3);at.iSkin.array.set(L.skin,k*3);
    at.iWalk.array[k*2]=p.state===0?p.freq:0;at.iWalk.array[k*2+1]=p.ph;p.wdirty=false;p.y=groundY(p.x,p.z)}
  meshes.forEach((m,t)=>{m.count=cnt[t];for(const a of Object.values(m.userData.at))a.needsUpdate=true});
  dirty=false}
let T=0,lodAcc=0;
ctx.hooks.frame.push(dt=>{try{
  dt=Math.min(dt,0.1);
  const vis=!isG();meshes.forEach(m=>m.visible=vis);lay.style.display=vis?'':'none';if(!vis)return;
  T+=dt;uTime.value=T;
  for(const arr of tileAgents.values())for(const p of arr)step(p,dt);
  acc+=dt;
  if(dirty||acc>0.5||ctx.camera.position.distanceToSquared(lastCam)>400){acc=0;refresh()}
  const k=Math.min(1,dt*6);const wUp=[false,false,false];
  for(const p of active){
    let da=p.yawT-p.yaw;da=Math.atan2(Math.sin(da),Math.cos(da));p.yaw+=da*k;
    const m=meshes[p.look.type];
    if(p.wdirty){m.userData.at.iWalk.array[p.slot*2]=p.state===0?p.freq:0;p.wdirty=false;wUp[p.look.type]=true}
    const e=m.instanceMatrix.array,o=p.slot*16,sc=p.look.scale,c=Math.cos(p.yaw)*sc,s=Math.sin(p.yaw)*sc;
    e[o]=c;e[o+1]=0;e[o+2]=-s;e[o+3]=0;e[o+4]=0;e[o+5]=sc;e[o+6]=0;e[o+7]=0;
    e[o+8]=s;e[o+9]=0;e[o+10]=c;e[o+11]=0;e[o+12]=p.x;e[o+13]=p.y;e[o+14]=p.z;e[o+15]=1}
  meshes.forEach((m,i)=>{if(m.count)m.instanceMatrix.needsUpdate=true;if(wUp[i])m.userData.at.iWalk.needsUpdate=true});
  // LOD: produce/crates only near camera
  lodAcc+=dt;if(lodAcc>0.4){lodAcc=0;const cp=ctx.camera.position;
    for(const t of tdata.values())if(t.stallInfo){const near=Math.hypot(t.cx-cp.x,t.cz-cp.z)<600&&cp.y<500;for(const m of t.stallInfo.detail)m.visible=open&&near}}
  updLabels(dt);
}catch(e){console.warn('bazaar frame',e)}});

ctx.bazaar={meshes,tileAgents,tdata,markets:MARKETS,get active(){return active.length},get total(){let n=0;for(const a of tileAgents.values())n+=a.length;return n}};
}catch(e){console.warn('bazaar module',e)}}
