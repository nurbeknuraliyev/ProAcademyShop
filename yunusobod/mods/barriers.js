// barriers.js – walls, fences, hedges (fn), shop signboards / kiosks (sh), bus stop + shop labels (bn, sh)
export default async function(ctx){
  const {THREE}=ctx;
  // ---------- textures ----------
  function cv(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t}
  const rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
  const noise=(g,w,h,n,a)=>{for(let i=0;i<n;i++){const v=rnd()*255|0;g.fillStyle=`rgba(${v},${v},${v},${a})`;g.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}};
  // plastered concrete wall, panel joints every 1/2 texture (texture = 5 m x 2.4 m)
  const wallT=cv(512,256,(g,w,h)=>{g.fillStyle='#bdb5a6';g.fillRect(0,0,w,h);noise(g,w,h,9000,.07);
    for(let i=0;i<40;i++){g.fillStyle=`rgba(90,80,70,${.03+rnd()*.05})`;g.beginPath();g.ellipse(rnd()*w,h*(.55+rnd()*.45),20+rnd()*60,8+rnd()*30,0,0,7);g.fill()}
    const gr=g.createLinearGradient(0,h*.7,0,h);gr.addColorStop(0,'rgba(60,50,40,0)');gr.addColorStop(1,'rgba(60,50,40,.28)');g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.fillStyle='rgba(70,64,58,.55)';for(const x of [0,w/2])g.fillRect(x,0,3,h);g.fillStyle='#a9a294';g.fillRect(0,0,w,10);g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,10,w,3)});
  const stoneT=cv(256,128,(g,w,h)=>{g.fillStyle='#8f8a80';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=21)for(let x=-(y%42?20:0);x<w;x+=40){const v=120+rnd()*40|0;g.fillStyle=`rgb(${v},${v-4},${v-10})`;g.fillRect(x+1,y+1,38,19)}noise(g,w,h,3000,.08)});
  const hedgeT=cv(256,128,(g,w,h)=>{g.fillStyle='#2f4a24';g.fillRect(0,0,w,h);for(let i=0;i<5000;i++){const v=rnd();g.fillStyle=`rgb(${30+v*50|0},${60+v*60|0},${22+v*30|0})`;g.beginPath();g.arc(rnd()*w,rnd()*h,1+rnd()*2.5,0,7);g.fill()}});
  // steel bar fence (texture = 2.5 m wide x 1.8 m high; post at u=0)
  const barT=cv(256,192,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#262b27';g.fillRect(0,0,9,h);g.fillRect(0,10,w,6);g.fillRect(0,h-26,w,6);
    for(let x=18;x<w;x+=13){g.fillRect(x,6,3,h-12);g.beginPath();g.moveTo(x-2,8);g.lineTo(x+1.5,0);g.lineTo(x+5,8);g.fill()}});
  // chain-link mesh on pipes
  const chainT=cv(256,192,(g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='rgba(150,155,155,.95)';g.lineWidth=1.3;
    for(let k=-h;k<w+h;k+=9){g.beginPath();g.moveTo(k,0);g.lineTo(k+h,h);g.stroke();g.beginPath();g.moveTo(k,h);g.lineTo(k+h,0);g.stroke()}
    g.fillStyle='#7d8282';g.fillRect(0,0,8,h);g.fillRect(0,0,w,5);g.fillRect(0,h-5,w,5)});
  const railT=cv(128,64,(g,w,h)=>{g.fillStyle='#9aa0a2';g.fillRect(0,0,w,h);g.fillStyle='#c4c9cb';g.fillRect(0,18,w,10);g.fillStyle='#6e7476';g.fillRect(0,40,w,4);g.fillRect(0,0,6,h)});
  const M=(map,o={})=>new THREE.MeshStandardMaterial(Object.assign({map,roughness:.92,metalness:0},o));
  const KINDS=[ // h, thickness, material
    {h:2.4,t:.22,m:M(wallT),tu:5},         // 0 wall
    {h:1.8,t:0,m:M(barT,{alphaTest:.5,side:THREE.DoubleSide,roughness:.6,metalness:.35}),tu:2.5}, // 1 fence (bars)
    {h:1.3,t:.8,m:M(hedgeT,{roughness:1}),tu:2.5}, // 2 hedge
    {h:1.0,t:.4,m:M(stoneT),tu:2.5},        // 3 retaining wall
    {h:.8,t:.05,m:M(railT,{roughness:.45,metalness:.6}),tu:4}, // 4 guard rail
  ];
  const chainM=M(chainT,{alphaTest:.5,side:THREE.DoubleSide,roughness:.6,metalness:.4});
  const hash=(x,z)=>{let h=(Math.floor(x*7.13)*73856093)^(Math.floor(z*3.71)*19349663);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};

  function Buf(){return{p:[],n:[],u:[],i:[]}}
  function quad(B,a,b,c,d,nx,ny,nz,u0,u1,v0,v1){const k=B.p.length/3;B.p.push(...a,...b,...c,...d);for(let i=0;i<4;i++)B.n.push(nx,ny,nz);B.u.push(u0,v0,u1,v0,u1,v1,u0,v1);
    const e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],cx=e1[1]*e2[2]-e1[2]*e2[1],cy=e1[2]*e2[0]-e1[0]*e2[2],cz=e1[0]*e2[1]-e1[1]*e2[0];
    if(cx*nx+cy*ny+cz*nz>=0)B.i.push(k,k+1,k+2,k,k+2,k+3);else B.i.push(k,k+2,k+1,k,k+3,k+2)}
  function mesh(B,mat,shadow=true){if(!B.i.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(B.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(B.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(B.u,2));g.setIndex(B.i);g.computeBoundingSphere();
    const m=new THREE.Mesh(g,mat);m.castShadow=shadow;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();return m}

  // ---------- signs ----------
  const SIGNCOL=['#1d5fa8','#b3261e','#1f7a3f','#e8a317','#5b2a86','#0f8b8d','#222222','#c2185b','#e65100'];
  function signAtlas(list){ // list of names -> canvas texture with 64 cells 256x64 (atlas 1024 x 1024)
    const N=list.length,cols=4,rows=Math.ceil(N/cols),c=document.createElement('canvas');c.width=1024;c.height=Math.max(64,THREE.MathUtils.ceilPowerOfTwo(rows*64));const g=c.getContext('2d');
    list.forEach((s,i)=>{const x=(i%cols)*256,y=Math.floor(i/cols)*64,bg=SIGNCOL[Math.floor(hash(s.x,s.z)*SIGNCOL.length)];
      g.fillStyle=bg;g.fillRect(x,y,256,64);g.fillStyle='rgba(255,255,255,.12)';g.fillRect(x,y,256,4);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x,y+60,256,4);
      const light=bg==='#e8a317';g.fillStyle=light?'#1a1a1a':'#fff';g.textAlign='center';g.textBaseline='middle';
      let fs=34;const txt=s.name.length>26?s.name.slice(0,25)+'…':s.name;do{g.font=`700 ${fs}px Manrope,Arial,sans-serif`;fs-=2}while(g.measureText(txt).width>240&&fs>12);
      g.fillText(txt,x+128,y+33)});
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return {t,rows:c.height/64}}
  const kioskT=cv(256,128,(g,w,h)=>{g.fillStyle='#d9d6cf';g.fillRect(0,0,w,h);g.fillStyle='#3d4a55';g.fillRect(20,40,w-40,h-40);g.fillStyle='rgba(180,210,230,.55)';g.fillRect(26,46,w-52,50);noise(g,w,h,2000,.05)});
  const kioskM=M(kioskT,{roughness:.7});
  let nightK=0;const signMats=new Set();

  function pip(r,x,z){let ins=false;for(let i=0,n=r.length/2,j=n-1;i<n;j=i++){const xi=r[i*2]/10,zi=r[i*2+1]/10,xj=r[j*2]/10,zj=r[j*2+1]/10;if(((zi>z)!==(zj>z))&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)ins=!ins}return ins}

  // ---------- labels ----------
  const st=document.createElement('style');st.textContent=`.ntag.bs{border-left-color:#3d8bfd}.ntag.bs b,.ntag.sp b{font-weight:500;opacity:.75;margin-right:4px}.ntag.sp{border-left-color:#ff8a3d;background:rgba(30,18,8,.62)}`;document.head.appendChild(st);
  const lay=document.createElement('div');lay.id='xlbl';(ctx.labelsLayer||document.body).appendChild(lay);
  const MAXL=24,pool=[];for(let i=0;i<MAXL;i++){const d=document.createElement('div');d.className='ntag';d.style.display='none';lay.appendChild(d);pool.push({el:d,f:null})}
  const store=new Map(); // tile key -> [{kind,name,sub,x,z,y}]

  ctx.hooks.tileBuilt.push((tile,d)=>{try{
    const G=new THREE.Group();G.name='barriers';const items=[];
    // barriers
    const bufs=KINDS.map(()=>Buf()),chain=Buf();
    for(const [k,f] of d.fn||[]){const K=KINDS[k];if(!K)continue;const ch=k===1&&hash(f[0]/10,f[1]/10)<.4;const B=ch?chain:bufs[k];const H=ch?2.0:K.h;let u=0;
      for(let i=0;i+3<f.length;i+=2){const ax=f[i]/10,az=f[i+1]/10,bx=f[i+2]/10,bz=f[i+3]/10,dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz);if(L<.05)continue;
        const nx=dz/L,nz=-dx/L,u1=u+L/K.tu;ctx.addSeg(tile,ax,az,bx,bz);
        if(!K.t){quad(B,[ax,0,az],[bx,0,bz],[bx,H,bz],[ax,H,az],nx,0,nz,u,u1,0,1)}
        else{const t=K.t/2,ox=nx*t,oz=nz*t;
          quad(B,[ax+ox,0,az+oz],[bx+ox,0,bz+oz],[bx+ox,H,bz+oz],[ax+ox,H,az+oz],nx,0,nz,u,u1,0,1);
          quad(B,[bx-ox,0,bz-oz],[ax-ox,0,az-oz],[ax-ox,H,az-oz],[bx-ox,H,bz-oz],-nx,0,-nz,u1,u,0,1);
          quad(B,[ax+ox,H,az+oz],[bx+ox,H,bz+oz],[bx-ox,H,bz-oz],[ax-ox,H,az-oz],0,1,0,u,u1,.97,1);
          if(i===0)quad(B,[ax-ox,0,az-oz],[ax+ox,0,az+oz],[ax+ox,H,az+oz],[ax-ox,H,az-oz],-dx/L,0,-dz/L,0,.04,0,1);
          if(i+4>=f.length)quad(B,[bx+ox,0,bz+oz],[bx-ox,0,bz-oz],[bx-ox,H,bz-oz],[bx+ox,H,bz+oz],dx/L,0,dz/L,0,.04,0,1)}
        u=u1}}
    bufs.forEach((B,k)=>{const m=mesh(B,KINDS[k].m,k!==4);if(m)G.add(m)});const cm=mesh(chain,chainM);if(cm)G.add(cm);
    // shops: signboard on nearest wall, or a kiosk
    const signs=[];const kb=Buf();
    for(const s of d.sh||[]){const [name,sub,x,z]=s;let best=null;
      for(const b of d.b||[]){if(b[2]>0.5)continue;const r=b[0][0];if(!r)continue;const n=r.length/2;
        for(let i=0;i<n;i++){const j=(i+1)%n,ax=r[i*2]/10,az=r[i*2+1]/10,bx=r[j*2]/10,bz=r[j*2+1]/10,dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz;if(L2<7)continue;
          let t=((x-ax)*dx+(z-az)*dz)/L2;t=Math.max(0,Math.min(1,t));const px=ax+dx*t,pz=az+dz*t,dd=(px-x)**2+(pz-z)**2;
          if(dd<144&&(!best||dd<best.dd))best={dd,ax,az,dx,dz,L:Math.sqrt(L2),t,r,h:b[1]}}}
      if(best){const {ax,az,dx,dz,L}=best;let nx=dz/L,nz=-dx/L;const mx=ax+dx*best.t,mz=az+dz*best.t;if(pip(best.r,mx+nx*.4,mz+nz*.4)){nx=-nx;nz=-nz}
        const w=Math.min(3.2,L-.4),half=w/2,tc=Math.max(half/L,Math.min(1-half/L,best.t)),cx=ax+dx*tc+nx*.09,cz=az+dz*tc+nz*.09,ux=dx/L,uz=dz/L;
        const y0=best.h>4.2?2.9:Math.max(1.6,best.h*.62),hh=w*.25;
        // signs taken by another shop at same place -> skip duplicates
        if(signs.some(q=>(q.cx-cx)**2+(q.cz-cz)**2<9))continue;
        signs.push({name,x,z,cx,cz,ux,uz,nx,nz,half,y0,hh});items.push({kind:'sp',name,sub,x:cx,z:cz,y:y0+hh+.6,nx,nz})}
      else{ // kiosk 2.6 x 2.0 x 2.6, front faces random-ish direction toward nearest road unknown -> hash
        const a=hash(x,z)*Math.PI*2,ux=Math.cos(a),uz=Math.sin(a),nx=uz,nz=-ux,hw=1.3,hd=1.0,H=2.6;
        const P=(i,j,y)=>[x+ux*hw*i+nx*hd*j,y,z+uz*hw*i+nz*hd*j];
        quad(kb,P(-1,1,0),P(1,1,0),P(1,1,H),P(-1,1,H),nx,0,nz,0,1,0,1);quad(kb,P(1,-1,0),P(-1,-1,0),P(-1,-1,H),P(1,-1,H),-nx,0,-nz,0,1,0,.3);
        quad(kb,P(1,1,0),P(1,-1,0),P(1,-1,H),P(1,1,H),ux,0,uz,0,.8,0,.3);quad(kb,P(-1,-1,0),P(-1,1,0),P(-1,1,H),P(-1,-1,H),-ux,0,-uz,0,.8,0,.3);
        quad(kb,P(-1,1,H),P(1,1,H),P(1,-1,H),P(-1,-1,H),0,1,0,0,1,0,.05);
        ctx.addSeg(tile,...[P(-1,1,0),P(1,1,0)].flatMap(p=>[p[0],p[2]]));ctx.addSeg(tile,...[P(-1,-1,0),P(1,-1,0)].flatMap(p=>[p[0],p[2]]));
        const fx=x+nx*(hd+.06),fz=z+nz*(hd+.06);signs.push({name,x,z,cx:fx,cz:fz,ux,uz,nx,nz,half:1.25,y0:2.0,hh:.31});items.push({kind:'sp',name,sub,x:fx,z:fz,y:3.4})}}
    const km=mesh(kb,kioskM);if(km)G.add(km);
    if(signs.length){const {t,rows}=signAtlas(signs);const B=Buf();
      signs.forEach((s,i)=>{const c=i%4,r=Math.floor(i/4),u0=c/4,u1=(c+1)/4,v1=1-r/rows,v0=1-(r+1)/rows;
        const rx=s.nz,rz=-s.nx; const L=[s.cx-rx*s.half,s.y0,s.cz-rz*s.half],R=[s.cx+rx*s.half,s.y0,s.cz+rz*s.half];
        quad(B,L,R,[R[0],s.y0+s.hh*2,R[2]],[L[0],s.y0+s.hh*2,L[2]],s.nx,0,s.nz,u0,u1,v0,v1)});
      const mat=new THREE.MeshStandardMaterial({map:t,emissiveMap:t,emissive:0xffffff,emissiveIntensity:.05+nightK*.9,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2});
      signMats.add(mat);const m=mesh(B,mat,false);m.userData.signMat=mat;G.add(m)}
    for(const b of d.bn||[])items.push({kind:'bs',name:b[0],sub:'Bekat',x:b[1],z:b[2],y:3.6});
    tile.group.add(G);tile._bar={mats:[...G.children].map(m=>m.userData.signMat).filter(Boolean)};store.set(tile.key,items);
  }catch(e){console.warn('barriers tileBuilt',e)}});
  ctx.hooks.tileDisposed.push(tile=>{try{store.delete(tile.key);if(tile._bar)for(const m of tile._bar.mats){m.map.dispose();signMats.delete(m);m.dispose()}
    tile.group.traverse(o=>{if(o.parent&&o.parent.name==='barriers'&&o.geometry)o.geometry.dispose()})}catch(e){}});
  ctx.hooks.timeChanged.push((h,{night})=>{nightK=night||0;for(const m of signMats)m.emissiveIntensity=.05+nightK*.9});
  try{const h=ctx.getHour();nightK=(h<6.2||h>19.3)?1:0}catch(e){}

  const v=new THREE.Vector3();let acc=1,last=false;
  const busy=()=>{try{return ctx.drive||ctx.gmode||(ctx.walk&&ctx.walk.active)}catch(e){return false}};
  function pick(){const T=ctx.controls.target,cam=ctx.camera,W=innerWidth,H=innerHeight;const cd=cam.position.y;
    const cand=[];for(const arr of store.values())for(const f of arr){const d2=(f.x-T.x)**2+(f.z-T.z)**2;const R=f.kind==='bs'?320:170;if(d2<R*R&&cd<450)cand.push([d2*(f.kind==='bs'?.5:1),f])}
    cand.sort((a,b)=>a[0]-b[0]);
    const rects=[...document.querySelectorAll('#nlbl .ntag')].filter(e=>e.style.display!=='none').map(e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom]});
    const out=[];for(const [,f] of cand){if(out.length>=MAXL)break;v.set(f.x,f.y,f.z).project(cam);if(v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1)continue;
      const sx=(v.x+1)/2*W,sy=(1-v.y)/2*H,w=Math.min(230,(f.name.length+f.sub.length)*6.4+26),rc=[sx-w/2-3,sy-24,sx+w/2+3,sy+3];
      if(rects.some(q=>rc[0]<q[2]&&rc[2]>q[0]&&rc[1]<q[3]&&rc[3]>q[1]))continue;rects.push(rc);out.push(f)}
    pool.forEach((p,i)=>{const f=out[i]||null;if(p.f!==f){p.f=f;if(f){p.el.className='ntag '+f.kind;p.el.innerHTML='';const b=document.createElement('b');b.textContent=f.sub;p.el.append(b,f.name);p.el.title=f.sub+': '+f.name}}})}
  ctx.hooks.frame.push(dt=>{try{
    if(busy()){if(!last)for(const p of pool){p.f=null;p.el.style.display='none'}last=true;return}last=false;
    acc+=dt;if(acc>.3){acc=0;pick()}const W=innerWidth,H=innerHeight;
    for(const p of pool){if(!p.f){if(p.el.style.display!=='none')p.el.style.display='none';continue}
      v.set(p.f.x,p.f.y,p.f.z).project(ctx.camera);const vis=v.z<1&&Math.abs(v.x)<1.05&&Math.abs(v.y)<1.05;p.el.style.display=vis?'block':'none';
      if(vis)p.el.style.transform=`translate(${((v.x+1)/2*W).toFixed(1)}px,${((1-v.y)/2*H).toFixed(1)}px) translate(-50%,-100%) translateY(-5px)`}
  }catch(e){console.warn('barriers frame',e)}});
  ctx.barriers={store};
}
