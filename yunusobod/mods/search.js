// Yunusobod 3D — qidiruv, bino ma'lumoti va yaqin atrofdagi nomlar
// search box (search.json) + click-to-inspect building card + nearby name labels.
export default async function(ctx){
  const {THREE,camera,controls,canvas,scene}=ctx;
  const TS=ctx.TS||500;
  const $=id=>document.getElementById(id);
  // NB: core builds ctx with Object.assign, which snapshots the drive/gmode getters, so read live state instead
  const hudEl=$('hud');
  const isDrive=()=>!!((ctx.car&&ctx.car.visible)||(hudEl&&!hudEl.hidden));
  const isG=()=>!!(ctx.tileRoot&&ctx.tileRoot.visible===false);

  // ---------- styles ----------
  const css=document.createElement('style');
  css.textContent=`
#go{display:none!important}
#lbl>.tag{display:none!important}
#srch{margin-top:10px;width:min(340px,calc(100vw - 32px));padding:8px;position:relative}
#srch input{width:100%;font:500 16px Manrope,system-ui,sans-serif;color:var(--ink);background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:9px;min-height:44px;padding:0 12px}
#srch input::placeholder{color:#9aa3ad}
#srch ul{list-style:none;margin:6px 0 0;padding:0;max-height:min(60vh,420px);overflow:auto}
#srch ul:empty{display:none}
#srch li{display:flex;flex-direction:column;justify-content:center;min-height:44px;padding:5px 10px;border-radius:8px;cursor:pointer;line-height:1.25}
#srch li b{font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#srch li span{font-size:12px;color:var(--mute)}
#srch li:hover,#srch li.sel{background:rgba(255,255,255,.12)}
#srch .none{font-size:13px;color:var(--mute);padding:6px 10px}
#bcard{position:fixed;right:16px;top:118px;width:min(320px,calc(100vw - 32px));max-height:calc(100vh - 220px);overflow:auto;z-index:3}
#bcard h2{margin:0 44px 4px 0;font-size:17px;line-height:1.25}
#bcard .meta{font-size:13px;color:var(--mute);margin-bottom:6px}
#bcard ul{margin:6px 0 0;padding:0;list-style:none}
#bcard li{font-size:13px;padding:4px 0;border-top:1px solid rgba(255,255,255,.08)}
#bcard li span{color:var(--mute)}
#bcard .stats{display:flex;gap:14px;margin-top:8px;font-size:13px}
#bcard .stats b{display:block;font-size:20px;font-variant-numeric:tabular-nums}
#bcard .x{position:absolute;right:6px;top:6px;width:44px;height:44px;padding:0;font-size:22px;line-height:1;background:transparent;border:0}
#nlbl{position:absolute;inset:0;pointer-events:none}
.ntag.hn{background:rgba(255,255,255,.82);color:#222;border-left-color:#888;font-size:12px;padding:1px 6px}
.ntag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis;font:600 12px Manrope,system-ui,sans-serif;color:#fff;background:rgba(10,14,20,.66);padding:2px 7px;border-radius:5px;border-left:2px solid var(--acc);text-shadow:0 1px 2px rgba(0,0,0,.6)}
.ntag::after{content:"";position:absolute;left:50%;bottom:-5px;width:1px;height:5px;background:rgba(255,255,255,.55)}
@media(max-width:600px){#bcard{top:auto;bottom:150px;right:16px}#srch{width:calc(100vw - 32px)}}
`;
  document.head.appendChild(css);

  // ---------- helpers ----------
  const norm=s=>String(s||'').toLowerCase().replace(/[‘’ʻʼ`´']/g,"'").replace(/ё/g,'е');
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const inRing=(r,x,z)=>{let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const xi=r[i],zi=r[i+1],xj=r[j],zj=r[j+1];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};
  const inPoly=(rings,x,z)=>{const X=x*10,Z=z*10;let c=false;for(const r of rings)if(inRing(r,X,Z))c=!c;return c};

  // ---------- per-tile footprint store ----------
  // tile.key -> {fp:[{rings,x0,z0,x1,z1,cx,cz,h,y0,name,pois,addr}], meshes:[...], named:[fp...]}
  const store=new Map();
  const bldMats=new Set([...(ctx.facMats||[]),ctx.roofMat,ctx.roofTile].filter(Boolean));
  ctx.hooks.tileBuilt.push((tile,d)=>{try{
    const fp=[],named=[];
    for(const o of d.b||[]){const rings=o[0];if(!rings||!rings[0]||rings[0].length<6)continue;const r=rings[0];
      let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,sx=0,sz=0;for(let i=0;i<r.length;i+=2){const x=r[i]/10,z=r[i+1]/10;if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;sx+=x;sz+=z}
      const n=r.length/2,y0=o[2]||0,h=Math.max(o[1]||0,y0+2.4);
      const pois=Array.isArray(o[8])?o[8]:null;const name=o[7]||(pois&&pois[0]&&pois[0][0])||'';
      const type=o[10]||(o[3]===3?"Xususiy uy":(o[3]===1&&h>=9)?"Ko'p qavatli turar-joy":h>=9?'Bino':'Bino');
      const f={rings,x0,z0,x1,z1,cx:sx/n,cz:sz/n,h,y0,name,ownName:o[7]||'',pois,addr:o[9]||'',roof:o[5],type,hn:o[11]?String(o[11]):'',hq:o[12]||0};
      fp.push(f);if(name||f.hn)named.push(f)}
    const meshes=[];tile.group.traverse(m=>{if(m.isMesh&&!m.isInstancedMesh&&(bldMats.has(m.material)||(m.geometry&&m.geometry.type==='SphereGeometry')))meshes.push(m)});
    store.set(tile.key,{fp,named,meshes});
  }catch(e){console.warn('search tileBuilt',e)}});
  ctx.hooks.tileDisposed.push(t=>{store.delete(t.key)});

  function findBuilding(x,z,y){
    const ti=Math.floor(x/TS),tj=Math.floor(z/TS);let best=null,bs=-1;
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){const s=store.get((ti+di)+'_'+(tj+dj));if(!s)continue;
      for(const f of s.fp){if(x<f.x0-.01||x>f.x1+.01||z<f.z0-.01||z>f.z1+.01)continue;if(!inPoly(f.rings,x,z))continue;
        let sc=1;if(y==null||(y>=f.y0-.6&&y<=f.h+4))sc+=2;if(f.pois)sc+=1;if(f.name)sc+=1;if(y==null)sc+=f.h/1000;
        if(sc>bs){bs=sc;best=f}}}
    return best}

  // ---------- highlight (pulsing outline + pin) ----------
  const hlMat=new THREE.LineBasicMaterial({color:0xffd84a,transparent:true,opacity:1,depthTest:false});
  const pinMat=new THREE.MeshBasicMaterial({color:0xffd84a,transparent:true,depthTest:false});
  const pinG=new THREE.ConeGeometry(2.2,6,16).rotateX(Math.PI).translate(0,3,0);
  const pinBall=new THREE.SphereGeometry(2.4,16,12).translate(0,7.5,0);
  let hl=null;
  function clearHL(){if(!hl)return;scene.remove(hl.g);hl.g.traverse(o=>{if(o.geometry&&o.geometry!==pinG&&o.geometry!==pinBall)o.geometry.dispose()});hl=null}
  function highlight(f,x,z,h,dur){clearHL();const g=new THREE.Group();g.renderOrder=999;
    if(f){const P=[];for(const r of f.rings){for(let i=0;i<r.length;i+=2){const j=(i+2)%r.length,ax=r[i]/10,az=r[i+1]/10,bx=r[j]/10,bz=r[j+1]/10;
          P.push(ax,f.h+.3,az,bx,f.h+.3,bz, ax,f.y0+.25,az,bx,f.y0+.25,bz, ax,f.y0+.25,az,ax,f.h+.3,az)}}
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));const ls=new THREE.LineSegments(geo,hlMat);ls.renderOrder=999;g.add(ls);
      x=f.cx;z=f.cz;h=f.h}
    const pin=new THREE.Group();const a=new THREE.Mesh(pinG,pinMat),b=new THREE.Mesh(pinBall,pinMat);a.renderOrder=b.renderOrder=1000;pin.add(a,b);pin.position.set(x,h+6,z);g.add(pin);
    scene.add(g);hl={g,pin,t:0,dur:dur||7,x,z,h,base:h+6,f}}
  function tickHL(dt){if(!hl)return;hl.t+=dt;const k=hl.t/hl.dur;
    const fade=hl.dur===Infinity?1:Math.min(1,Math.max(0,(1-k)*4));
    hlMat.opacity=fade*(.55+.45*Math.sin(hl.t*6)*.5+.225);pinMat.opacity=fade;
    const d=camera.position.distanceTo(hl.pin.position);const s=THREE.MathUtils.clamp(d/150,.6,4);hl.pin.scale.setScalar(s);
    hl.pin.position.y=hl.base+Math.abs(Math.sin(hl.t*3))*3*s;hl.pin.rotation.y+=dt;
    if(k>=1)clearHL()}

  // ---------- camera flight (closer than core flyTo) ----------
  let fly=null,ovCalled=false;
  const prevOv=ctx.cameraOverride;
  ctx.cameraOverride=dt=>{ovCalled=true;
    if(fly){fly.t=(performance.now()-fly.t0)/1000/fly.dur;const k=fly.t>=1?1:.5-.5*Math.cos(Math.PI*fly.t);camera.position.lerpVectors(fly.from,fly.to,k);controls.target.lerpVectors(fly.ft,fly.tt,k);
      if(fly.t>=1){fly=null;controls.update();onArrive&&onArrive();onArrive=null}return true}
    return prevOv?prevOv(dt):false};
  let onArrive=null;
  function flyClose(x,z,h,cb){
    if(isDrive())ctx.stopDrive();
    h=Math.max(3,h||10);const tgt=new THREE.Vector3(x,Math.min(h*.45,60),z);
    const dir=camera.position.clone().sub(controls.target).setY(0);if(dir.lengthSq()<1)dir.set(.4,0,1);dir.normalize();
    const D=Math.max(150,h*1.9);const pos=tgt.clone().addScaledVector(dir,D*.8);pos.y=tgt.y+D*.6;
    const far=camera.position.distanceTo(pos);
    fly={t:0,t0:performance.now(),from:camera.position.clone(),ft:controls.target.clone(),to:pos,tt:tgt,dur:THREE.MathUtils.clamp(1.4+far/1500,1.6,3.2)};onArrive=cb||null;ovCalled=false;
    fly.x=x;fly.z=z;fly.h=h;fly.frames=0}
  canvas.addEventListener('pointerdown',()=>{if(fly){fly=null;onArrive=null}});
  canvas.addEventListener('wheel',()=>{if(fly){fly=null;onArrive=null}},{passive:true});

  // ---------- search UI ----------
  const box=document.createElement('div');box.className='box';box.id='srch';box.setAttribute('role','search');
  box.innerHTML=`<input id="sq" type="search" autocomplete="off" spellcheck="false" placeholder="Bino, joy yoki manzilni qidiring" aria-label="Qidirish" role="combobox" aria-expanded="false" aria-controls="sres" aria-autocomplete="list"><ul id="sres" role="listbox"></ul>`;
  const host=document.querySelector('header>div')||document.body;host.appendChild(box);
  const inp=box.querySelector('input'),ul=box.querySelector('ul');
  let DATA=null,loading=null;
  function load(){if(DATA)return Promise.resolve(DATA);if(loading)return loading;
    loading=fetch('search.json').then(r=>r.json()).then(a=>{const seen=new Set();DATA=[];for(const e of a){if(!e||!e[0])continue;const k=e[0]+'|'+Math.round(e[2])+'|'+Math.round(e[3]);if(seen.has(k))continue;seen.add(k);DATA.push({l:String(e[0]),c:e[1]||'',x:+e[2],z:+e[3],h:+e[4]||10,n:norm(e[0]),nc:norm(e[1])})}return DATA})
      .catch(e=>{console.warn('search.json',e);DATA=[];return DATA});return loading}
  let res=[],sel=-1,noMatch=false;
  function render(){ul.innerHTML='';inp.setAttribute('aria-expanded',res.length?'true':'false');
    if(!res.length){if(noMatch){const li=document.createElement('li');li.className='none';li.textContent='Hech narsa topilmadi';li.setAttribute('aria-disabled','true');ul.appendChild(li)}return}
    res.forEach((e,i)=>{const li=document.createElement('li');li.id='sr'+i;li.setAttribute('role','option');if(i===sel){li.className='sel';li.setAttribute('aria-selected','true')}
      const dk=Math.hypot(e.x-controls.target.x,e.z-controls.target.z);
      li.innerHTML=`<b>${esc(e.l)}</b><span>${esc(e.c||'joy')} · ${dk<1000?Math.round(dk/10)*10+' m':(dk/1000).toFixed(1).replace('.',',')+' km'}</span>`;li.addEventListener('pointerdown',ev=>ev.preventDefault());li.addEventListener('click',()=>choose(e));ul.appendChild(li)});
    inp.setAttribute('aria-activedescendant',sel>=0?'sr'+sel:'')}
  async function query(){const q=norm(inp.value.trim());if(q.length<1){res=[];noMatch=false;sel=-1;render();return}await load();
    if(norm(inp.value.trim())!==q)return;
    const out=[];for(const e of DATA){const i=e.n.indexOf(q);let s;if(i===0)s=0;else if(i>0)s=/[\s"«(\-.,']/.test(e.n[i-1])?1:2;else if(e.nc.indexOf(q)>=0)s=3;else continue;
      if(e.c==='manzil')s+=.5;out.push([s+Math.min(e.l.length,80)/200,e])}
    out.sort((a,b)=>a[0]-b[0]);res=out.slice(0,8).map(a=>a[1]);noMatch=!res.length&&q.length>=2;sel=res.length?0:-1;render()}
  function choose(e){res=[];noMatch=false;sel=-1;render();inp.value=e.l;inp.blur();closeCard();
    const f0=findBuilding(e.x,e.z,null);highlight(f0,e.x,e.z,e.h,8);
    pend=f0?null:{x:e.x,z:e.z,h:e.h,until:performance.now()+15000};
    flyClose(e.x,e.z,f0?f0.h:e.h,()=>{if(hl&&hl.f)hl.t=0})}
  let pend=null,pendAcc=0;
  function tickPend(dt){if(!pend)return;pendAcc+=dt;if(pendAcc<.3)return;pendAcc=0;
    if(performance.now()>pend.until){pend=null;return}
    const f=findBuilding(pend.x,pend.z,null);if(f){const p=pend;pend=null;if(hl&&!hl.f&&Math.hypot(hl.x-p.x,hl.z-p.z)<1)highlight(f,p.x,p.z,p.h,7)}}
  inp.addEventListener('input',query);
  inp.addEventListener('focus',()=>{load();if(inp.value.trim())query()});
  inp.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==inp){res=[];noMatch=false;render()}},150));
  inp.addEventListener('keydown',ev=>{ev.stopPropagation();
    if(ev.key==='ArrowDown'){if(res.length){sel=(sel+1)%res.length;render()}ev.preventDefault()}
    else if(ev.key==='ArrowUp'){if(res.length){sel=(sel-1+res.length)%res.length;render()}ev.preventDefault()}
    else if(ev.key==='Enter'){ev.preventDefault();if(res.length)choose(res[Math.max(0,sel)]);else load().then(()=>{query().then(()=>{if(res.length)choose(res[0])})})}
    else if(ev.key==='Escape'){res=[];noMatch=false;render();inp.blur()}});
  inp.addEventListener('keyup',ev=>ev.stopPropagation());
  setTimeout(()=>load(),3000);

  // ---------- click-to-inspect card ----------
  const card=document.createElement('div');card.className='box';card.id='bcard';card.hidden=true;card.setAttribute('role','dialog');card.setAttribute('aria-label',"Bino ma'lumoti");
  document.body.appendChild(card);
  let cardF=null;
  function closeCard(){card.hidden=true;if(hl&&hl.dur===Infinity)clearHL();cardF=null}
  function openCard(f){cardF=f;const floors=Math.max(1,Math.round(f.h/3.1));
    const title=f.ownName||(f.pois&&f.pois[0]&&f.pois[0][0])||f.type;
    let html=`<button class="x" aria-label="Yopish">×</button><h2>${esc(title)}</h2>`;if(title!==f.type)html+=`<div class="meta">${esc(f.type)}</div>`;
    if(f.addr)html+=`<div class="meta">${esc(f.addr)}</div>`;
    html+=`<div class="stats"><div><b>${f.h<10?f.h.toFixed(1):Math.round(f.h)} m</b>balandlik</div><div><b>${f.hq===1?'':'~'}${floors}</b>qavat</div></div><div class="meta">${f.hq===1?"Balandlik: xarita ma'lumotidan":f.hq===2?"Balandlik: shunday shakldagi qo'shni binolarga qarab baholangan":"Balandlik taxminiy"}</div>`;
    if(f.pois&&f.pois.length){html+='<ul>';for(const [n,c] of f.pois.slice(0,12))html+=`<li>${esc(n)}${c?` <span>· ${esc(c)}</span>`:''}</li>`;if(f.pois.length>12)html+=`<li><span>yana ${f.pois.length-12} ta</span></li>`;html+='</ul>'}
    card.innerHTML=html;const hp=$('help');if(hp&&innerWidth>600){const r=hp.getBoundingClientRect();card.style.top=(r.height?Math.max(118,r.bottom+10):118)+'px'}card.hidden=false;card.querySelector('.x').addEventListener('click',closeCard);
    highlight(f,0,0,0,Infinity)}
  addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!card.hidden)closeCard()});
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  let down=null;
  canvas.addEventListener('pointerdown',e=>{down=(e.button===0&&e.isPrimary)?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null});
  canvas.addEventListener('pointerup',e=>{try{
    if(!down||isDrive()||isG())return;const d=down;down=null;
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>6||e.timeStamp-d.t>800)return;
    const r=canvas.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ndc,camera);ray.far=6000;
    const objs=[];for(const s of store.values())for(const m of s.meshes)objs.push(m);
    const hit=ray.intersectObjects(objs,false)[0];
    if(!hit){closeCard();return}
    // wall normals may face either way depending on ring winding: probe both sides of the hit
    const p=hit.point,n=hit.face?hit.face.normal:null;let f=null;
    if(n&&Math.abs(n.y)<.5){f=findBuilding(p.x-n.x*.4,p.z-n.z*.4,p.y)||findBuilding(p.x+n.x*.4,p.z+n.z*.4,p.y)}
    if(!f)f=findBuilding(p.x,p.z,p.y);if(f)openCard(f);else closeCard();
  }catch(err){console.warn('search click',err)}});

  // ---------- nearby labels ----------
  const lay=document.createElement('div');lay.id='nlbl';(ctx.labelsLayer||document.body).appendChild(lay);
  const MAXL=40,pool=[];for(let i=0;i<MAXL;i++){const d=document.createElement('div');d.className='ntag';d.style.display='none';lay.appendChild(d);pool.push({el:d,f:null,w:0})}
  let shown=[],acc=1,lastDrive=false;const v=new THREE.Vector3();
  function pick(){const T=controls.target,R=350;const cand=[];
    for(const s of store.values())for(const f of s.named){const dx=f.cx-T.x,dz=f.cz-T.z,d2=dx*dx+dz*dz;if(f.name?d2<R*R:d2<130*130)cand.push([f.name?d2:d2+2e4,f])}
    cand.sort((a,b)=>a[0]-b[0]);
    const W=innerWidth,H=innerHeight,rects=[],out=[];
    if(hl&&hl.f&&hl.f.name)cand.unshift([0,hl.f]);
    for(const [,f] of cand){if(out.length>=MAXL)break;if(out.includes(f))continue;
      v.set(f.cx,f.h+3,f.cz).project(camera);if(v.z>1||Math.abs(v.x)>1.02||Math.abs(v.y)>1.02)continue;
      const sx=(v.x+1)/2*W,sy=(1-v.y)/2*H;const w=Math.min(220,(f.name||f.hn).length*6.6+18),h=20;const rc=[sx-w/2-3,sy-h-3,sx+w/2+3,sy+3];
      if(rects.some(q=>rc[0]<q[2]&&rc[2]>q[0]&&rc[1]<q[3]&&rc[3]>q[1]))continue;rects.push(rc);out.push(f)}
    shown=out;pool.forEach((p,i)=>{const f=out[i];if(p.f!==f){p.f=f||null;if(f){p.el.textContent=f.name||f.hn;p.el.title=f.name||f.addr;p.el.classList.toggle('hn',!f.name)}}})}
  function place(){const W=innerWidth,H=innerHeight;
    for(const p of pool){if(!p.f){if(p.el.style.display!=='none')p.el.style.display='none';continue}
      v.set(p.f.cx,p.f.h+3,p.f.cz).project(camera);const vis=v.z<1&&Math.abs(v.x)<1.05&&Math.abs(v.y)<1.05;
      p.el.style.display=vis?'block':'none';if(vis)p.el.style.transform=`translate(${((v.x+1)/2*W).toFixed(1)}px,${((1-v.y)/2*H).toFixed(1)}px) translate(-50%,-100%) translateY(-5px)`}}

  ctx.search={findBuilding,flyTo:flyClose,highlight,openCard,closeCard,get hl(){return hl}};
  ctx.hooks.frame.push(dt=>{try{
    tickHL(dt);tickPend(dt);
    // fallback if another module replaced cameraOverride without chaining ours
    if(fly&&!ovCalled&&++fly.frames>3){const f=fly,cb=onArrive;fly=null;onArrive=null;ctx.flyTo(f.x,f.z,f.h);if(cb)setTimeout(cb,3000)}
    ovCalled=false;
    const drv=isDrive()||isG();
    if(drv){if(!lastDrive){for(const p of pool){p.f=null;p.el.style.display='none'}if(!card.hidden)closeCard()}lastDrive=true;return}
    lastDrive=false;acc+=dt;if(acc>.2){acc=0;pick()}place();
  }catch(e){console.warn('search frame',e)}});
}
