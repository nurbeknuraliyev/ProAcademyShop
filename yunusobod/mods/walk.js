// walk.js – Street View-like pedestrian mode + mouse look-around while driving.
export default async function(ctx){
  const {THREE,camera,canvas,controls,scene}=ctx;
  const EYE=1.7,FOOT=.12,R=.35,TREE_R=.3,SLOW=1.4,FAST=4,FOV_MIN=25,FOV_MAX=75;
  const PMAX=THREE.MathUtils.degToRad(80);
  const st={on:false,x:0,z:0,yaw:0,pitch:0,yawS:0,pitchS:0,fov:60,fovS:60,move:null,anim:null,ptrs:new Map(),drag:null,pinch:0,hoverNdc:null,hoverOk:false,keys:{},savedNear:.5,savedFar:40000,savedFov:50,mine:null};
  const focus=new THREE.Vector3();
  // NOTE: core builds ctx with Object.assign, which turns the `drive` getter into a frozen false; read live state from the HUD instead.
  const hudEl=document.getElementById('hud');
  const driving=()=>{try{const d=Object.getOwnPropertyDescriptor(ctx,'drive');if(d&&d.get)return !!ctx.drive}catch(_){}return hudEl?!hudEl.hidden:!!driving()};

  // ---------- UI ----------
  const css=document.createElement('style');
  css.textContent=`#wpad{display:none;position:fixed;right:16px;bottom:96px;flex-direction:column;gap:10px;z-index:2}
#wpad button{width:68px;height:68px;font-size:24px;border-radius:16px;background:rgba(14,18,24,.6);touch-action:none;user-select:none;-webkit-user-select:none}
body.walking #wpad{display:flex}@media(hover:hover) and (pointer:fine){body #wpad{display:none!important}}
body.walking canvas#c{cursor:grab}body.walking.wdrag canvas#c{cursor:grabbing}
#walkhelp{display:block;margin-top:6px;color:#e8edf2}
body.walking #lbl>.tag{visibility:hidden}`;
  document.head.appendChild(css);
  const btn=document.createElement('button');btn.id='walk';btn.textContent='Piyoda';btn.title='Ko\'cha darajasida piyoda yurish';
  const driveBtn=document.getElementById('drive');
  if(driveBtn&&driveBtn.parentNode===ctx.ui)driveBtn.after(btn);else ctx.ui.appendChild(btn);
  const pad=document.createElement('div');pad.id='wpad';
  pad.innerHTML='<button data-w="f" aria-label="Oldinga">▲</button><button data-w="b" aria-label="Orqaga">▼</button>';
  document.body.appendChild(pad);
  pad.querySelectorAll('button').forEach(b=>{const k=b.dataset.w==='f'?'padF':'padB';
    b.addEventListener('pointerdown',e=>{st.keys[k]=true;try{b.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});
    for(const ev of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>st.keys[k]=false)});
  const help=document.getElementById('help');let helpEl=null;

  // ---------- ground cursor ----------
  const curG=new THREE.Group();
  const ringM=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
  const discM=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
  const shM=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.25,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
  const ring=new THREE.Mesh(new THREE.RingGeometry(.46,.56,56).rotateX(-Math.PI/2),ringM);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.46,48).rotateX(-Math.PI/2),discM);
  const sh=new THREE.Mesh(new THREE.RingGeometry(.56,.62,56).rotateX(-Math.PI/2),shM);
  curG.add(sh,disc,ring);curG.renderOrder=10;curG.traverse(o=>o.renderOrder=10);curG.visible=false;scene.add(curG);
  const dest=new THREE.Mesh(new THREE.RingGeometry(.3,.4,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}));
  dest.renderOrder=10;dest.visible=false;scene.add(dest);

  // ---------- collision helpers (ctx.grid segments [ax,az,bx,bz,tile]) ----------
  const grid=ctx.grid,CELL=ctx.CELL,gkey=ctx.gkey;
  function collide(p){let hit=false;
    for(let it=0;it<2;it++){const ci=Math.floor(p.x/CELL),cj=Math.floor(p.z/CELL);
      for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++){const L=grid.get(gkey(i,j));if(!L)continue;
        for(const s of L){const ax=s[0],az=s[1],dx=s[2]-ax,dz=s[3]-az,l2=dx*dx+dz*dz;
          const rr=l2<.01?R+TREE_R:R;
          // quick reject
          if(p.x<Math.min(ax,s[2])-rr||p.x>Math.max(ax,s[2])+rr||p.z<Math.min(az,s[3])-rr||p.z>Math.max(az,s[3])+rr)continue;
          let t=l2?((p.x-ax)*dx+(p.z-az)*dz)/l2:0;t=t<0?0:t>1?1:t;
          const ex=p.x-(ax+dx*t),ez=p.z-(az+dz*t),dd=Math.hypot(ex,ez);
          if(dd<rr&&dd>1e-5){const k=(rr-dd)/dd;p.x+=ex*k;p.z+=ez*k;hit=true}}}}
    return hit}
  // first building wall crossed by segment (x0,z0)->(x1,z1); returns fraction t or 1
  function wallHit(x0,z0,x1,z1){let best=1;const dx=x1-x0,dz=z1-z0;
    const i0=Math.floor(Math.min(x0,x1)/CELL),i1=Math.floor(Math.max(x0,x1)/CELL),j0=Math.floor(Math.min(z0,z1)/CELL),j1=Math.floor(Math.max(z0,z1)/CELL);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const L=grid.get(gkey(i,j));if(!L)continue;
      for(const s of L){const ex=s[2]-s[0],ez=s[3]-s[1];if(ex*ex+ez*ez<.01)continue;
        const den=dx*ez-dz*ex;if(Math.abs(den)<1e-9)continue;
        const fx=s[0]-x0,fz=s[1]-z0,t=(fx*ez-fz*ex)/den,u=(fx*dz-fz*dx)/den;
        if(t>=0&&t<best&&u>=0&&u<=1)best=t}}
    return best}
  // point inside a building footprint? (ray parity in 4 directions over deduped segments; majority vote)
  function inside(x,z){const seen=new Set(),segs=[],ci=Math.floor(x/CELL),cj=Math.floor(z/CELL),N=6;
    for(let i=ci-N;i<=ci+N;i++)for(const j of[cj]){const L=grid.get(gkey(i,j));if(L)for(const s of L)if(!seen.has(s)){seen.add(s);segs.push(s)}}
    for(let j=cj-N;j<=cj+N;j++){const L=grid.get(gkey(ci,j));if(L)for(const s of L)if(!seen.has(s)){seen.add(s);segs.push(s)}}
    const c=[0,0,0,0];
    for(const [ax,az,bx,bz] of segs){if((bx-ax)**2+(bz-az)**2<.01)continue;
      if((az>z)!==(bz>z)){const cx=ax+(z-az)/(bz-az)*(bx-ax);c[cx>x?0:1]++}
      if((ax>x)!==(bx>x)){const cz=az+(x-ax)/(bx-ax)*(bz-az);c[cz>z?2:3]++}}
    return c.filter(n=>n%2===1).length>=3}
  function nearestStreet(x,z){let best=null,bd=1e9;
    for(const t of ctx.loaded.values())for(const l of t.lines||[]){const d=Math.hypot(l[0]-x,l[1]-z);if(d<bd){bd=d;best=l}}
    return best}

  // ---------- camera helpers ----------
  const eul=new THREE.Euler(0,0,0,'YXZ'),qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),va=new THREE.Vector3(),vb=new THREE.Vector3();
  function eyeQuat(q){eul.set(st.pitchS,st.yawS,0,'YXZ');return q.setFromEuler(eul)}
  function setFov(f){if(Math.abs(camera.fov-f)>1e-3){camera.fov=f;camera.updateProjectionMatrix()}}
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

  // ---------- enter / exit ----------
  function enter(){if(st.on||ctx.gmode)return;
    let x,z,yaw;
    if(driving()){const cs=ctx.cs;x=cs.x;z=cs.z;yaw=cs.h;ctx.stopDrive();
      x+=Math.cos(cs.h)*2.2;z-=Math.sin(cs.h)*2.2;} // step out to the driver's side
    else{const T=controls.target;x=T.x;z=T.z;const f=va.copy(T).sub(camera.position);yaw=Math.atan2(-f.x,-f.z)}
    const p={x,z};
    if(inside(x,z)){const l=nearestStreet(x,z);if(l){p.x=l[0];p.z=l[1];yaw=Math.atan2(-l[2],-l[3])}}
    collide(p);
    st.x=p.x;st.z=p.z;st.yaw=st.yawS=yaw;st.pitch=st.pitchS=0;st.fov=st.fovS=60;st.move=null;
    st.savedNear=camera.near;st.savedFar=camera.far;st.savedFov=camera.fov;
    st.on=true;controls.enabled=false;document.body.classList.add('walking');
    btn.textContent='Piyodadan chiqish';btn.classList.add('on');
    focus.set(st.x,0,st.z);ctx.focusOverride=focus;
    st.anim={t:0,dur:1.4,from:camera.position.clone(),fq:camera.quaternion.clone(),ff:camera.fov,mode:'in'};
    st.mine=override;ctx.cameraOverride=override;
    if(help&&!helpEl){helpEl=document.createElement('span');helpEl.id='walkhelp';
      helpEl.textContent='Piyoda: sichqonchani tortib atrofga qarang, g\'ildirak bilan yaqinlashtiring. W/S yoki ↑/↓ yurish, A/D yonga, ←/→ burilish, Shift tez. Yerga bosing – o\'sha joyga o\'tasiz. Esc – chiqish.';help.appendChild(helpEl)}
    canvas.focus&&canvas.focus()}
  function finishExit(){st.on=false;st.anim=null;if(ctx.cameraOverride===st.mine)ctx.cameraOverride=null;if(ctx.focusOverride===focus)ctx.focusOverride=null;
    camera.near=st.savedNear;camera.far=st.savedFar;camera.fov=st.savedFov;camera.updateProjectionMatrix();camera.rotation.order='XYZ';
    camera.quaternion.normalize();if(!driving()){controls.enabled=true;controls.update()}}
  function exit(instant){if(!st.on)return;
    document.body.classList.remove('walking','wdrag');btn.textContent='Piyoda';btn.classList.remove('on');
    curG.visible=false;dest.visible=false;st.move=null;st.keys={};st.ptrs.clear();st.drag=null;
    if(helpEl){helpEl.remove();helpEl=null}
    const back=vb.set(Math.sin(st.yawS),0,Math.cos(st.yawS));
    controls.target.set(st.x,0,st.z);
    const to=new THREE.Vector3(st.x+back.x*70,65,st.z+back.z*70);
    if(instant){camera.position.copy(to);camera.lookAt(controls.target);finishExit();return}
    // build target quaternion looking at walker from aerial position
    const m=new THREE.Matrix4().lookAt(to,controls.target,camera.up);const tq=new THREE.Quaternion().setFromRotationMatrix(m);
    st.anim={t:0,dur:1.2,from:camera.position.clone(),fq:camera.quaternion.clone(),to,tq,ff:camera.fov,mode:'out'}}
  btn.addEventListener('click',()=>{if(st.anim&&st.anim.mode==='out')return;st.on?exit(false):enter()});
  // other navigation buttons take the camera back immediately
  if(driveBtn)driveBtn.addEventListener('click',()=>{if(st.on)exit(true)},true);
  const go=document.getElementById('go');if(go)go.addEventListener('change',()=>{if(st.on)exit(true)},true);

  // ---------- keyboard ----------
  addEventListener('keydown',e=>{if(!st.on)return;const tg=e.target;if(tg&&/INPUT|SELECT|TEXTAREA/.test(tg.tagName))return;
    if(e.code==='Escape'){exit(false);e.preventDefault();return}
    if(/^(Arrow|Key[WASD]$|Shift)/.test(e.code)){st.keys[e.code]=true;if(!/Shift/.test(e.code)){st.move=null;e.preventDefault()}}});
  addEventListener('keyup',e=>{st.keys[e.code]=false});
  addEventListener('blur',()=>{st.keys={}});

  // ---------- pointer (walk look / pinch / click; drive orbit) ----------
  const dl=ctx.driveLook;let dlRelease=-1e9,dlDrag=null;const now=()=>performance.now();
  function ndcOf(e){const r=canvas.getBoundingClientRect();return new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1)}
  canvas.addEventListener('pointerdown',e=>{
    if(st.on&&!st.anim){st.ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId)}catch(_){}
      if(st.ptrs.size===1)st.drag={x0:e.clientX,y0:e.clientY,lx:e.clientX,ly:e.clientY,t0:now(),moved:0,type:e.pointerType};
      else{st.drag&&(st.drag.moved=99);const a=[...st.ptrs.values()];st.pinch=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}
      return}
    if(driving()&&!st.on&&e.button===0){dlDrag={lx:e.clientX,ly:e.clientY};try{canvas.setPointerCapture(e.pointerId)}catch(_){}}});
  canvas.addEventListener('pointermove',e=>{
    if(st.on){if(e.pointerType==='mouse')st.hoverNdc=ndcOf(e);
      const P=st.ptrs.get(e.pointerId);if(!P)return;P.x=e.clientX;P.y=e.clientY;
      if(st.ptrs.size>=2){const a=[...st.ptrs.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(st.pinch>0&&d>0)st.fov=THREE.MathUtils.clamp(st.fov*st.pinch/d,FOV_MIN,FOV_MAX);st.pinch=d;return}
      const D=st.drag;if(!D)return;const dx=e.clientX-D.lx,dy=e.clientY-D.ly;D.lx=e.clientX;D.ly=e.clientY;
      D.moved=Math.max(D.moved,Math.hypot(e.clientX-D.x0,e.clientY-D.y0));
      if(D.moved>5){document.body.classList.add('wdrag');const k=THREE.MathUtils.degToRad(camera.fov)/canvas.clientHeight;
        st.yaw+=dx*k;st.pitch=THREE.MathUtils.clamp(st.pitch+dy*k,-PMAX,PMAX);curG.visible=false}
      return}
    if(dlDrag&&driving()){const dx=e.clientX-dlDrag.lx,dy=e.clientY-dlDrag.ly;dlDrag.lx=e.clientX;dlDrag.ly=e.clientY;
      dl.yaw=wrap(dl.yaw-dx*.0045);dl.pitch=THREE.MathUtils.clamp(dl.pitch+dy*.004,-.3,1.4);dlRelease=now()}});
  function up(e){
    if(st.on){const D=st.drag;st.ptrs.delete(e.pointerId);if(st.ptrs.size<2)st.pinch=0;
      if(st.ptrs.size===0){st.drag=null;document.body.classList.remove('wdrag');
        if(D&&D.moved<=5&&now()-D.t0<600&&e.type==='pointerup')clickMove(ndcOf(e))}
      return}
    if(dlDrag){dlDrag=null;dlRelease=now()}}
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){st.hoverNdc=null;curG.visible=false}});
  canvas.addEventListener('wheel',e=>{if(!st.on)return;e.preventDefault();st.fov=THREE.MathUtils.clamp(st.fov*Math.exp(e.deltaY*.0012),FOV_MIN,FOV_MAX)},{passive:false});
  canvas.addEventListener('dblclick',e=>{if(driving()&&!st.on){dlRelease=-1e9;e.preventDefault()}});

  // ground point under a screen position, or null (sky / too far)
  const rc=new THREE.Raycaster(),gp=new THREE.Vector3();
  function groundPoint(ndc,out){camera.updateMatrixWorld();rc.setFromCamera(ndc,camera);const d=rc.ray.direction,o=rc.ray.origin;
    if(d.y>-.012)return null;const t=(FOOT-o.y)/d.y;out.set(o.x+d.x*t,FOOT,o.z+d.z*t);
    const dist=Math.hypot(out.x-st.x,out.z-st.z);if(dist>90)return null;
    const w=wallHit(st.x,st.z,out.x,out.z);return {dist,wall:w<1?w:null}}
  function clickMove(ndc){const g=groundPoint(ndc,gp);if(!g)return;
    let tx=gp.x,tz=gp.z;
    if(g.wall!=null){const L=g.dist*g.wall-.8;if(L<.8)return;tx=st.x+(gp.x-st.x)/g.dist*L;tz=st.z+(gp.z-st.z)/g.dist*L}
    if(Math.hypot(tx-st.x,tz-st.z)<.4)return;
    st.move={x:tx,z:tz,stuck:0};dest.position.set(tx,FOOT+.02,tz);dest.visible=true;dest.material.opacity=.9}

  // ---------- per-frame ----------
  const step=(dx,dz)=>{const L=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(L/.2)),p={x:st.x,z:st.z};
    for(let i=0;i<n;i++){p.x+=dx/n;p.z+=dz/n;collide(p)}const moved=Math.hypot(p.x-st.x,p.z-st.z);st.x=p.x;st.z=p.z;return moved};
  function override(dt){try{
    if(!st.on)return false;
    // smoothing
    const a=1-Math.exp(-dt*14);st.yawS+=(st.yaw-st.yawS)*a;st.pitchS+=(st.pitch-st.pitchS)*a;st.fovS+=(st.fov-st.fovS)*(1-Math.exp(-dt*10));
    const K=st.keys;
    if(!st.anim||st.anim.mode==='in'){
      if(K.ArrowLeft)st.yaw+=1.5*dt;if(K.ArrowRight)st.yaw-=1.5*dt;
      if(K.PageUp)st.pitch=Math.min(PMAX,st.pitch+dt);if(K.PageDown)st.pitch=Math.max(-PMAX,st.pitch-dt);
      const spd=(K.ShiftLeft||K.ShiftRight)?FAST:SLOW;
      const f=(K.KeyW||K.ArrowUp||K.padF?1:0)-(K.KeyS||K.ArrowDown||K.padB?1:0),s=(K.KeyD?1:0)-(K.KeyA?1:0);
      if(f||s){st.move=null;const sy=Math.sin(st.yawS),cy=Math.cos(st.yawS),n=Math.hypot(f,s);
        step((-sy*f+cy*s)/n*spd*dt,(-cy*f-sy*s)/n*spd*dt)}
      else if(st.move){const M=st.move,dx=M.x-st.x,dz=M.z-st.z,d=Math.hypot(dx,dz);
        if(d<.05){st.move=null}else{const v=Math.min(9,1.2+d*2.2),s1=Math.min(d,v*dt),moved=step(dx/d*s1,dz/d*s1);
          if(moved<s1*.3){if((M.stuck+=dt)>.4)st.move=null}else M.stuck=0}}}
    if(dest.visible){dest.material.opacity*=Math.exp(-dt*(st.move?.6:5));if(!st.move&&dest.material.opacity<.03)dest.visible=false}
    // camera
    eyeQuat(qb);vb.set(st.x,FOOT+EYE,st.z);
    const A=st.anim;
    if(A){A.t+=dt/A.dur;const k=A.t>=1?1:.5-.5*Math.cos(Math.PI*A.t);
      if(A.mode==='in'){
        // arc down: ease position, look direction catches up at the end
        camera.position.lerpVectors(A.from,vb,1-Math.pow(1-k,2));camera.quaternion.slerpQuaternions(A.fq,qb,k);
        setFov(A.ff+(st.fovS-A.ff)*k);if(k>.85){camera.near=.12;camera.far=9000;camera.updateProjectionMatrix()}
        if(A.t>=1)st.anim=null}
      else{camera.position.lerpVectors(A.from,A.to,k);camera.quaternion.slerpQuaternions(A.fq,A.tq,k);setFov(A.ff+(st.savedFov-A.ff)*k);
        if(k>.15&&camera.near<st.savedNear){camera.near=st.savedNear;camera.far=st.savedFar;camera.updateProjectionMatrix()}
        if(A.t>=1){finishExit();return true}}}
    else{camera.position.copy(vb);camera.quaternion.copy(qb);setFov(st.fovS)}
    // stream / sun around walker (target a bit ahead so shadows cover the view)
    focus.set(st.x,0,st.z);
    controls.target.set(st.x-Math.sin(st.yawS)*40,0,st.z-Math.cos(st.yawS)*40);
    // ground cursor
    if(st.hoverNdc&&!st.drag&&!st.anim){const g=groundPoint(st.hoverNdc,gp);
      if(g&&g.wall==null&&g.dist>.6){curG.position.copy(gp);curG.position.y=FOOT+.03;const s=THREE.MathUtils.clamp(.8+g.dist*.012,.8,1.6);curG.scale.setScalar(s);curG.visible=true}
      else curG.visible=false}
    else if(st.anim)curG.visible=false;
    return true}catch(e){console.warn('walk',e);return false}}

  // drive look-around easing (runs every frame)
  ctx.hooks.frame.push(dt=>{
    if(!driving()){if(!st.on&&(dl.yaw||dl.pitch)){dl.yaw=0;dl.pitch=0}return}
    if(!dlDrag&&now()-dlRelease>1500&&(dl.yaw||dl.pitch)){const k=Math.exp(-dt*3);dl.yaw=wrap(dl.yaw)*k;dl.pitch*=k;
      if(Math.abs(dl.yaw)<1e-3&&Math.abs(dl.pitch)<1e-3){dl.yaw=0;dl.pitch=0}}});

  ctx.walk={enter,exit,get active(){return st.on},state:st};
}
