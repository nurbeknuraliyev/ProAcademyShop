// landuse.js – real land-use areas (OSM via Overture): school & hospital grounds, cemeteries, fields, orchards,
// industrial yards, construction sites, playgrounds, plazas, running tracks, greenhouses. Tile field `lu`.
export default async function(ctx){
  const {THREE}=ctx;
  let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  function cv(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.userData.rep=rep;return t}
  const speck=(g,w,h,n,cols,r0,r1)=>{for(let i=0;i<n;i++){g.fillStyle=cols[Math.floor(rnd()*cols.length)];g.beginPath();g.arc(rnd()*w,rnd()*h,r0+rnd()*(r1-r0),0,7);g.fill()}};
  const base=(col)=>(g,w,h)=>{g.fillStyle=col;g.fillRect(0,0,w,h)};
  const T={
    // school/hospital grounds: worn asphalt with paint patches and dust
    0:cv(512,512,(g,w,h)=>{base('#a39886')(g,w,h);speck(g,w,h,9000,['rgba(60,60,58,.12)','rgba(200,195,180,.10)'],.6,1.8);
      for(let i=0;i<14;i++){g.fillStyle=`rgba(150,130,100,${.08+rnd()*.1})`;g.beginPath();g.ellipse(rnd()*w,rnd()*h,30+rnd()*90,20+rnd()*60,rnd()*3,0,7);g.fill()}},24),
    // cemetery: dry earth, rows of stones
    1:cv(512,512,(g,w,h)=>{base('#9a8a6c')(g,w,h);speck(g,w,h,7000,['rgba(80,70,50,.16)','rgba(190,175,140,.14)','rgba(90,110,60,.14)'],.8,2.6);
      for(let y=8;y<h;y+=24)for(let x=6;x<w;x+=16){if(rnd()<.18)continue;const v=150+rnd()*70|0;g.fillStyle=`rgb(${v},${v},${v-6})`;g.fillRect(x+rnd()*3,y+rnd()*3,8,4);g.fillStyle='rgba(40,35,25,.35)';g.fillRect(x,y+4,9,2)}},30),
    // fields / meadow: furrows
    2:cv(512,512,(g,w,h)=>{base('#8f8a5a')(g,w,h);for(let y=0;y<h;y+=6){g.fillStyle=`rgba(${70+rnd()*30|0},${80+rnd()*30|0},40,.22)`;g.fillRect(0,y,w,3)}speck(g,w,h,6000,['rgba(80,105,50,.25)','rgba(150,130,90,.2)'],.8,2.4)},40),
    // orchard / garden ground: grass with bare rows
    3:cv(512,512,(g,w,h)=>{base('#6f7a45')(g,w,h);for(let y=0;y<h;y+=32){g.fillStyle='rgba(120,100,70,.35)';g.fillRect(0,y+12,w,8)}speck(g,w,h,8000,['rgba(60,90,40,.3)','rgba(140,150,80,.2)'],.8,2.6)},40),
    // industrial / commercial yard: concrete slabs with stains
    4:cv(512,512,(g,w,h)=>{base('#a29a8c')(g,w,h);speck(g,w,h,8000,['rgba(50,50,50,.12)','rgba(210,205,195,.10)'],.6,1.6);
      g.strokeStyle='rgba(60,58,55,.35)';g.lineWidth=1.5;for(let x=0;x<=w;x+=64){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}for(let y=0;y<=h;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
      for(let i=0;i<25;i++){g.fillStyle=`rgba(40,35,30,${.06+rnd()*.12})`;g.beginPath();g.ellipse(rnd()*w,rnd()*h,8+rnd()*40,6+rnd()*25,rnd()*3,0,7);g.fill()}},40),
    // construction / bare land: dirt with tyre tracks
    5:cv(512,512,(g,w,h)=>{base('#a08868')(g,w,h);speck(g,w,h,10000,['rgba(110,85,55,.25)','rgba(200,180,150,.2)','rgba(90,80,70,.2)'],.8,3);
      g.strokeStyle='rgba(80,62,42,.28)';g.lineWidth=5;for(let i=0;i<6;i++){g.beginPath();const y=rnd()*h;g.moveTo(0,y);g.bezierCurveTo(w*.3,y+rnd()*120-60,w*.7,y+rnd()*120-60,w,y+rnd()*60-30);g.stroke()}},34),
    // playground: rubber + sand
    6:cv(256,256,(g,w,h)=>{base('#b0683f')(g,w,h);speck(g,w,h,5000,['rgba(60,30,20,.18)','rgba(230,160,110,.15)'],.6,1.4);g.fillStyle='rgba(215,190,140,.85)';g.beginPath();g.ellipse(w*.3,h*.65,60,40,0,0,7);g.fill()},14),
    // plaza: stone paving
    7:cv(512,512,(g,w,h)=>{base('#b9b2a4')(g,w,h);for(let y=0;y<h;y+=32)for(let x=(y/32)%2?16:0;x<w;x+=32){const v=165+rnd()*35|0;g.fillStyle=`rgb(${v},${v-5},${v-14})`;g.fillRect(x+1,y+1,30,30)}speck(g,w,h,3000,['rgba(60,55,50,.1)'],.5,1.5)},10),
    // running track
    8:cv(256,256,(g,w,h)=>{base('#a5452f')(g,w,h);speck(g,w,h,4000,['rgba(60,20,10,.2)','rgba(200,100,80,.15)'],.6,1.4);g.fillStyle='rgba(240,240,235,.8)';for(let x=0;x<w;x+=42)g.fillRect(x,0,2,h)},12),
    // greenhouse film (seen from above)
    9:cv(256,256,(g,w,h)=>{base('#d9dde0')(g,w,h);for(let x=0;x<w;x+=32){const gr=g.createLinearGradient(x,0,x+32,0);gr.addColorStop(0,'rgba(120,130,135,.35)');gr.addColorStop(.5,'rgba(255,255,255,.2)');gr.addColorStop(1,'rgba(120,130,135,.35)');g.fillStyle=gr;g.fillRect(x,0,32,h)}},24),
  };T[10]=T[0];
  const M={};for(const k in T)M[k]=new THREE.MeshStandardMaterial({map:T[k],roughness:k==9?.35:.97,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const Y={0:.012,10:.012,1:.014,2:.01,3:.011,4:.013,5:.013,6:.03,7:.015,8:.035,9:.015};

  function tri(list,y,rep,P,U){for(const rings of list){const sh=rings.map(r=>{const a=[];for(let i=0;i+1<r.length;i+=2)a.push(new THREE.Vector2(r[i]/10,r[i+1]/10));return a});
      if(sh[0].length<3)continue;let outer=sh[0];const holes=sh.slice(1).filter(h=>h.length>=3);
      if(THREE.ShapeUtils.isClockWise(outer))outer=outer.slice().reverse();
      const hs=holes.map(h=>THREE.ShapeUtils.isClockWise(h)?h:h.slice().reverse());
      const pts=outer.concat(...hs);let fs;try{fs=THREE.ShapeUtils.triangulateShape(outer,hs)}catch(e){continue}
      for(const f of fs)for(const k of[f[0],f[2],f[1]]){const p=pts[k];P.push(p.x,y,p.y);U.push(p.x/rep,p.y/rep)}}}
  // instanced extras: gravestones, orchard trees, greenhouse tunnels
  const stoneG=new THREE.BoxGeometry(.45,.75,.12);stoneG.translate(0,.37,0);const stoneM=new THREE.MeshStandardMaterial({color:0x9c9a94,roughness:.8});
  const tunnelG=new THREE.CylinderGeometry(1,1,1,12,1,true,-Math.PI/2,Math.PI);tunnelG.rotateZ(Math.PI/2);tunnelG.scale(1,1,1);
  const tunnelM=new THREE.MeshStandardMaterial({color:0xe8eef0,roughness:.3,transparent:true,opacity:.78,side:THREE.DoubleSide});
  function pip(r,x,z){let ins=false;for(let i=0,n=r.length/2,j=n-1;i<n;j=i++){const xi=r[i*2]/10,zi=r[i*2+1]/10,xj=r[j*2]/10,zj=r[j*2+1]/10;if(((zi>z)!==(zj>z))&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)ins=!ins}return ins}
  function inside(rings,x,z){if(!pip(rings[0],x,z))return false;for(let k=1;k<rings.length;k++)if(pip(rings[k],x,z))return false;return true}
  function bb(r){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<r.length;i+=2){const x=r[i]/10,z=r[i+1]/10;if(x<a)a=x;if(x>c)c=x;if(z<b)b=z;if(z>d)d=z}return[a,b,c,d]}
  const hsh=(x,z)=>{let h=Math.imul(Math.floor(x*13)^0x9e37,0x85ebca6b)^Math.imul(Math.floor(z*7)+0x27d4,0xc2b2ae35);h^=h>>>15;return(h>>>0)/4294967296};
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),s=new THREE.Vector3();

  ctx.hooks.tileBuilt.push((tile,d)=>{try{if(!d.lu)return;const G=new THREE.Group();G.name='landuse';
    const by={};for(const [k,r] of d.lu)(by[k]=by[k]||[]).push(r);
    for(const k in by){const P=[],U=[];tri(by[k],Y[k]??.012,T[k].userData.rep,P,U);if(!P.length)continue;
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
      const n=new Float32Array(P.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(n,3));
      const m=new THREE.Mesh(g,M[k]);m.receiveShadow=true;m.matrixAutoUpdate=false;G.add(m)}
    // gravestones (2.6 x 2.2 m grid) and orchard trees (5 m grid) – layout approximated, area is real
    const stones=[],trees=[];
    for(const rings of by[1]||[]){const [x0,z0,x1,z1]=bb(rings[0]);for(let z=z0+1.2;z<z1;z+=2.2)for(let x=x0+1.3;x<x1;x+=2.6){if(hsh(x,z)<.22||!inside(rings,x,z))continue;stones.push([x+(hsh(z,x)-.5)*.4,z])}}
    for(const rings of by[3]||[]){const [x0,z0,x1,z1]=bb(rings[0]);for(let z=z0+2.5;z<z1;z+=5)for(let x=x0+2.5;x<x1;x+=5){if(hsh(x,z)<.08||!inside(rings,x,z))continue;trees.push([x,z,1.5+hsh(z,x)*1.1])}}
    if(stones.length){const im=new THREE.InstancedMesh(stoneG,stoneM,stones.length);stones.forEach((p,i)=>{q.setFromEuler(e.set(0,(hsh(p[0],p[1])-.5)*.12,0));m4.compose(v.set(p[0],0,p[1]),q,s.set(1,.8+hsh(p[1],p[0])*.6,1));im.setMatrixAt(i,m4)});im.castShadow=true;im.receiveShadow=true;G.add(im)}
    if(trees.length&&ctx.tree&&ctx.tree.crownG){const c=new THREE.InstancedMesh(ctx.tree.crownG,ctx.tree.leafM,trees.length),t=new THREE.InstancedMesh(ctx.tree.trunkG,ctx.tree.trunkM,trees.length);
      trees.forEach((p,i)=>{const R=p[2];q.identity();m4.compose(v.set(p[0],R*1.25,p[1]),q,s.set(R,R*.85,R));c.setMatrixAt(i,m4);m4.compose(v.set(p[0],0,p[1]),q,s.set(.13,R*1.3,.13));t.setMatrixAt(i,m4)});
      c.castShadow=t.castShadow=true;c.receiveShadow=true;G.add(c,t)}
    // greenhouse tunnels along the long side of each area
    for(const rings of by[9]||[]){const [x0,z0,x1,z1]=bb(rings[0]);const alongX=(x1-x0)>(z1-z0);const L=alongX?x1-x0:z1-z0,list=[];
      for(let o=(alongX?z0:x0)+2;o<(alongX?z1:x1)-1;o+=4.2){const cx=alongX?(x0+x1)/2:o,cz=alongX?o:(z0+z1)/2;if(inside(rings,cx,cz))list.push([cx,cz])}
      if(!list.length)continue;const im=new THREE.InstancedMesh(tunnelG,tunnelM,list.length);
      list.forEach((p,i)=>{q.setFromEuler(e.set(0,alongX?0:Math.PI/2,0));m4.compose(v.set(p[0],0,p[1]),q,s.set(L*.9,2.4,1.8));im.setMatrixAt(i,m4)});G.add(im)}
    tile.group.add(G)}catch(err){console.warn('landuse tileBuilt',err)}});
  ctx.hooks.tileDisposed.push(tile=>{try{tile.group.traverse(o=>{if(o.parent&&o.parent.name==='landuse'&&o.geometry&&!o.isInstancedMesh)o.geometry.dispose()})}catch(e){}});
}
