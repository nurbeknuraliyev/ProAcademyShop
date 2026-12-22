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

  // ================================================================ smooth lofted sedan bodies
  // Each body is a loft of rounded sections along the length (u = metres from the front bumper), driven by
  // per-model side-profile / plan splines. Faces are split into body (instance colour), glass and trim.
  function mono(P){ // monotone cubic (Fritsch–Carlson) through [[x,y],...]
    P=P.slice().sort((a,b)=>a[0]-b[0]);const n=P.length,X=P.map(p=>p[0]),Y=P.map(p=>p[1]);if(n===1)return()=>Y[0];
    const d=[],m=new Array(n);for(let i=0;i<n-1;i++)d.push((Y[i+1]-Y[i])/((X[i+1]-X[i])||1e-6));
    m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;
    for(let i=0;i<n-1;i++){if(d[i]===0){m[i]=m[i+1]=0;continue}const a=m[i]/d[i],b=m[i+1]/d[i],s=a*a+b*b;if(s>9){const t=3/Math.sqrt(s);m[i]=t*a*d[i];m[i+1]=t*b*d[i]}}
    return x=>{if(x<=X[0])return Y[0];if(x>=X[n-1])return Y[n-1];let k=0;while(x>X[k+1])k++;const h=X[k+1]-X[k],t=(x-X[k])/h,t2=t*t,t3=t2*t;
      return (2*t3-3*t2+1)*Y[k]+(t3-2*t2+t)*h*m[k]+(-2*t3+3*t2)*Y[k+1]+(t3-t2)*h*m[k+1]}}
  const COL={glass:'#0a0e12',trim:'#0b0c0d'};
  // push a triangle list into a part list {p:[],n:[],c:[]|null}
  function part(withColor){return {p:[],n:[],c:withColor?[]:null}}
  function toGeo(pt){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pt.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(pt.n,3));
    if(pt.c)g.setAttribute('color',new THREE.Float32BufferAttribute(pt.c,3));return g}
  function tri(pt,a,b,c,na,nb,nc,hex){pt.p.push(...a,...b,...c);pt.n.push(...na,...nb,...nc);if(pt.c){tmpC.set(hex);for(let k=0;k<3;k++)pt.c.push(tmpC.r,tmpC.g,tmpC.b)}}
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};

  function sedan(S){
    const L=S.L,W2=S.W/2,crown=S.crown||.035;
    const ytF=mono(S.deck),ybF=mono(S.sill),roofF=mono(S.roof),wrF=mono(S.roofW),wF=mono(S.plan||[[0,W2],[L,W2]]);
    const leanF=mono(S.leanF),leanR=mono(S.leanR),SEC=S.sec,k=SEC.length;
    // optional second cross-section blended in along the length (e.g. tapering D-pillars of a hatchback)
    const secMx=S.sec2?mono(S.secMix):null;
    const secAt=u=>{if(!secMx)return SEC;const t=Math.max(0,Math.min(1,secMx(u)));return SEC.map((p,q)=>[p[0]+(S.sec2[q][0]-p[0])*t,p[1]+(S.sec2[q][1]-p[1])*t])};
    const [uWs0,uWs1]=S.ws,[uRs1,uRs0]=S.rs,uSW=S.sw; // side glass from uWs0 to uSW
    const wheelsU=[S.wf,S.wr],ra=S.ra;
    const yr=u=>u<=uWs0||u>=uRs0?ytF(u):Math.max(ytF(u),roofF(u)-crown);
    const halfW=u=>{const d=Math.min(u,L-u),rc=u<L/2?S.rcF:S.rcR;let w=wF(u);if(d<rc)w=w-rc+Math.sqrt(Math.max(0,rc*rc-(rc-d)*(rc-d)));return w};
    const ybU=u=>{let y=ybF(u);for(const xw of wheelsU){const dx=Math.abs(u-xw);if(dx<ra)y=Math.max(y,S.rt+Math.sqrt(ra*ra-dx*dx)*(S.archK||1))}return y};
    const warp=(u,y)=>{if(u<.7)return u+(1-u/.7)**2*leanF(y);if(u>L-.7)return u-(1-(L-u)/.7)**2*leanR(y);return u};
    // stations
    const req=[0,L,uWs0,uWs1,uRs1,uRs0,uSW,...(S.bp||[])];
    for(const xw of wheelsU)req.push(xw-ra,xw-ra+.006,xw+ra-.006,xw+ra);
    const creaseU=[];for(const xw of wheelsU)creaseU.push(xw-ra,xw-ra+.006,xw+ra-.006,xw+ra);
    const N=S.N||34,US=req.slice();
    for(let i=1;i<N;i++){const t=i/N,u=L*(.55*t+.45*(.5-.5*Math.cos(Math.PI*t)));if(req.every(r=>Math.abs(r-u)>.04))US.push(u)}
    US.sort((a,b)=>a-b);
    const ST=US.map(u=>{
      const w=halfW(u),yb=ybU(u),yt=ytF(u),yrv=yr(u),g=yrv-yt,pts=[];
      const SU=secAt(u);pts.push([0,yb+.03]);for(const [fx,fy] of SU)pts.push([fx*w,yb+fy*(yt-yb)]);
      const we=SU[k-1][0]*w,T=l=>yrv+crown*(1-(l/we)**2);
      const wb=we-S.ledge*Math.min(1,g/.05),wrv=Math.min(wrF(u),wb-.012);
      pts.push([wb,T(wb)-g],[wb-.004,T(wb)-g+Math.min(.035,g*.08)],[wrv+.03,T(wrv+.03)-Math.min(.05,g*.1)],[wrv,T(wrv)],[Math.max(.02,wrv-.07),T(wrv-.07)],[0,T(0)]);
      return {u,pts:pts.map(p=>[p[0],p[1],warp(u,p[1])]),ymid:(yb+yrv)/2}});
    const R=k+7,M=2*R-2,n=ST.length;
    const ring=i=>{const P=ST[i].pts,o=[];for(let j=0;j<R;j++)o.push(P[j]);for(let j=R-2;j>=1;j--){const p=P[j];o.push([-p[0],p[1],p[2]])}return o};
    const rings=ST.map((s,i)=>ring(i));
    const hbOf=m=>m<R-1?m:2*R-3-m;
    const bSeal=k+1,bSide=k+2,bScr=k+5;
    const bandGroup=[];{let g=0;for(let b=0;b<R-1;b++){if((S.creases||[]).includes(b))g++;bandGroup.push(g)}}
    const stGroup=[];{let g=0;for(let i=0;i<n;i++){if(creaseU.some(c=>Math.abs(c-ST[i].u)<1e-4))g++;stGroup.push(g)}}
    const inBp=u=>{const bp=S.bp||[];for(let q=0;q+1<bp.length;q+=2)if(u>bp[q]&&u<bp[q+1])return true;return false};
    const cls=(hb,um)=>{
      if(hb===bSide&&um>uWs0&&um<uSW)return inBp(um)?'trim':'glass';
      if(hb===bSeal&&um>uWs0&&um<uSW)return 'trim';
      if(hb===bScr&&((um>uWs0&&um<uWs1)||(um>uRs1&&um<uRs0)))return 'glass';
      return 'body'};
    const V=(i,j)=>{const p=rings[i][j];return [p[0],p[1],p[2]-L/2]};
    const faces=[]; // {v:[[i,j]x3], key, cls, out}
    const acc=new Map();
    for(let i=0;i+1<n;i++)for(let m=0;m<M;m++){
      const m2=(m+1)%M,hb=hbOf(m),um=(ST[i].u+ST[i+1].u)/2,c=cls(hb,um);
      const key=c+'|'+bandGroup[hb]+'|'+(hb<k?stGroup[i]:0);
      const A=[i,m],B=[i+1,m],C=[i+1,m2],D=[i,m2];
      for(const t of[[A,B,C],[A,C,D]]){let P=t.map(q=>V(q[0],q[1]));let nn=cross(sub(P[1],P[0]),sub(P[2],P[0]));
        const cen=[(P[0][0]+P[1][0]+P[2][0])/3,(P[0][1]+P[1][1]+P[2][1])/3];const out=[cen[0],cen[1]-(ST[i].ymid+ST[i+1].ymid)/2,0];
        let tt=t;if(dot(nn,out)<0){tt=[t[0],t[2],t[1]];nn=[-nn[0],-nn[1],-nn[2]]}
        if(Math.hypot(...nn)<1e-10)continue;
        faces.push({t:tt,key,c});for(const q of tt){const kk=q[0]+','+q[1]+','+key;const a=acc.get(kk);if(a){a[0]+=nn[0];a[1]+=nn[1];a[2]+=nn[2]}else acc.set(kk,nn.slice())}}}
    const B=part(false),F=part(true),Lt=part(true);
    for(const f of faces){const P=f.t.map(q=>V(q[0],q[1])),Nn=f.t.map(q=>nrm(acc.get(q[0]+','+q[1]+','+f.key)));
      if(f.c==='body')tri(B,P[0],P[1],P[2],Nn[0],Nn[1],Nn[2]);else tri(F,P[0],P[1],P[2],Nn[0],Nn[1],Nn[2],COL[f.c])}
    // end caps: horizontal strips between mirrored ring points (planar per height, matches the outline sampler)
    for(const [i,sz] of[[0,-1],[n-1,1]]){const P=ST[i].pts.map(p=>[p[0],p[1],p[2]-L/2]),Q=P.map(p=>[-p[0],p[1],p[2]]),fn=[];
      for(let j=0;j+1<R;j++){const a=P[j],b=P[j+1];let nn=cross(sub(b,a),sub(Q[j],a));if(nn[2]*sz<0)nn=nn.map(v=>-v);fn.push(nrm(nn))}
      const vn=j=>{const v=j===0?fn[1]:j>=R-1?fn[R-2]:[fn[j-1][0]+fn[j][0],fn[j-1][1]+fn[j][1],fn[j-1][2]+fn[j][2]];v[0]=0;return Math.hypot(v[1],v[2])<1e-6?[0,0,sz]:nrm(v)};
      for(let j=0;j+1<R;j++){const a=P[j],b=P[j+1],c=Q[j+1],d=Q[j],na=vn(j),nb=vn(j+1);
        for(const t of[[a,b,c,na,nb,nb],[a,c,d,na,nb,na]]){let [x,y,z,n1,n2,n3]=t;const fnn=cross(sub(y,x),sub(z,x));if(Math.hypot(...fnn)<1e-12)continue;if(fnn[2]*sz<0){[y,z]=[z,y];[n2,n3]=[n3,n2]}tri(B,x,y,z,n1,n2,n3)}}}
    // ------------------------------------------------ surface samplers (car-local coords, right side lateral +)
    const findI=u=>{let i=0;while(i<n-2&&ST[i+1].u<u)i++;return i};
    const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    function sideOf(i,y){const P=ST[i].pts;for(let j=1;j<=k;j++){const a=P[j],b=P[j+1];if(y<=b[1]||j===k){const t=Math.max(0,Math.min(1,(y-a[1])/((b[1]-a[1])||1e-6)));return lerp3(a,b,t)}}return P[k]}
    const side=(u,y)=>{const i=findI(u),t=Math.max(0,Math.min(1,(u-ST[i].u)/(ST[i+1].u-ST[i].u)));const p=lerp3(sideOf(i,y),sideOf(i+1,y),t);return [p[0],y,p[2]-L/2]};
    const perim=new Map();
    function outline(y){const key=Math.round(y*400);let o=perim.get(key);if(o)return o;const pts=[];
      const p0=sideOf(0,y);pts.push([0,p0[2]]);for(let i=0;i<n;i++){const p=sideOf(i,y);pts.push([p[0],p[2]])}const pe=sideOf(n-1,y);pts.push([0,pe[2]]);
      const S=[0];for(let q=1;q<pts.length;q++)S.push(S[q-1]+Math.hypot(pts[q][0]-pts[q-1][0],pts[q][1]-pts[q-1][1]));o={pts,S,A:S[S.length-1]};perim.set(key,o);return o}
    function perimAt(a,y){const o=outline(y),sg=a<0?-1:1;a=Math.min(o.A,Math.abs(a));let q=1;while(q<o.S.length-1&&o.S[q]<a)q++;const t=(a-o.S[q-1])/((o.S[q]-o.S[q-1])||1e-6);
      const lat=o.pts[q-1][0]+(o.pts[q][0]-o.pts[q-1][0])*t,u=o.pts[q-1][1]+(o.pts[q][1]-o.pts[q-1][1])*t;return [sg*lat,y,u-L/2]}
    const front=(a,y)=>perimAt(a,y),rear=(a,y)=>{const o=outline(y);const s=a<0?-1:1,p=perimAt(s*(o.A-Math.abs(a)),y);return p};
    function topOf(i,l){const P=ST[i].pts;let best=null;for(let j=k;j<R-1;j++){const a=P[j],b=P[j+1];const lo=Math.min(a[0],b[0]),hi=Math.max(a[0],b[0]);if(l<lo-1e-6||l>hi+1e-6)continue;
        const t=(l-a[0])/((b[0]-a[0])||1e-6);const p=lerp3(a,b,Math.max(0,Math.min(1,t)));if(!best||p[1]>best[1])best=p}return best||P[R-1]}
    const top=(u,l)=>{const i=findI(u),t=Math.max(0,Math.min(1,(u-ST[i].u)/(ST[i+1].u-ST[i].u))),al=Math.abs(l);const p=lerp3(topOf(i,al),topOf(i+1,al),t);return [l,p[1],p[2]-L/2]};
    // greenhouse side sampler: t=0 at the belt seal, t=1 at the roof edge (right side)
    const ghOf=(i,t)=>lerp3(ST[i].pts[k+2],ST[i].pts[k+3],t);
    const gh=(u,t)=>{const i=findI(u),s=Math.max(0,Math.min(1,(u-ST[i].u)/(ST[i+1].u-ST[i].u)));const p=lerp3(ghOf(i,t),ghOf(i+1,t),s);return [p[0],p[1],p[2]-L/2]};
    return {B,F,L:Lt,side,front,rear,top,gh,yt:ytF,yr,halfW,ST}}

  // generic surface patch: fn(s,t)->[x,y,z]; offset along outward normal; optional mirror to the other side
  function patch(pt,fn,ns,nt,off,hex,o={}){
    const G=[];const e=1e-3;
    for(let a=0;a<=ns;a++){const row=[];for(let b=0;b<=nt;b++){const s=a/ns,t=b/nt,p=fn(s,t);
      const pu=sub(fn(Math.min(1,s+e),t),fn(Math.max(0,s-e),t)),pv=sub(fn(s,Math.min(1,t+e)),fn(s,Math.max(0,t-e)));let nn=nrm(cross(pu,pv));
      const hint=o.hint?o.hint(p):[p[0],p[1]-.6,0];if(dot(nn,hint)<0)nn=nn.map(v=>-v);row.push([[p[0]+nn[0]*off,p[1]+nn[1]*off,p[2]+nn[2]*off],o.flat?null:nn])}G.push(row)}
    const sides=o.mirror?[1,-1]:[1];
    for(const sg of sides)for(let a=0;a<ns;a++)for(let b=0;b<nt;b++){
      const q=[G[a][b],G[a+1][b],G[a+1][b+1],G[a][b+1]].map(([p,nn])=>[[p[0]*sg,p[1],p[2]],nn?[nn[0]*sg,nn[1],nn[2]]:null]);
      for(const t of[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){let P=t.map(v=>v[0]);let fnr=cross(sub(P[1],P[0]),sub(P[2],P[0]));if(Math.hypot(...fnr)<1e-12)continue;
        const avg=nrm([t[0][1]?t[0][1][0]+t[1][1][0]+t[2][1][0]:0,t[0][1]?t[0][1][1]+t[1][1][1]+t[2][1][1]:0,t[0][1]?t[0][1][2]+t[1][1][2]+t[2][1][2]:0]);
        let tt=t;const ref=t[0][1]?avg:nrm(fnr);if(dot(fnr,ref)<0){tt=[t[0],t[2],t[1]]}
        const Pn=tt.map(v=>v[1]||nrm(dot(fnr,ref)<0?fnr.map(x=>-x):fnr));tri(pt,tt[0][0],tt[1][0],tt[2][0],Pn[0],Pn[1],Pn[2],hex)}}}
  // shaped region helpers: a range + y-limits as functions/splines of a
  const fy=v=>typeof v==='function'?v:Array.isArray(v)?mono(v):()=>v;
  const reg=(surf,a0,a1,lo,hi)=>{const L_=fy(lo),H_=fy(hi);return (s,t)=>{const a=a0+(a1-a0)*s,y0=L_(a),y1=H_(a);return surf(a,y0+(y1-y0)*t)}};
  // flat quad facing ±z (plates etc): centre x,y,z, size w,h
  function quad(pt,x,y,z,w,h,face,hex){const a=[x-w/2,y-h/2,z],b=[x+w/2,y-h/2,z],c=[x+w/2,y+h/2,z],d=[x-w/2,y+h/2,z],nn=[0,0,face];
    if(face<0){tri(pt,a,c,b,nn,nn,nn,hex);tri(pt,a,d,c,nn,nn,nn,hex)}else{tri(pt,a,b,c,nn,nn,nn,hex);tri(pt,a,c,d,nn,nn,nn,hex)}}
  // Uzbek licence plate (white, region block at left with divider, flag + UZ block at right; no real characters)
  function plate(pt,x,y,z,face){const d=face*.004,lx=face<0?1:-1;quad(pt,x,y,z,.535,.125,face,'#111214');quad(pt,x,y,z+d,.52,.112,face,'#f2f2ee');
    quad(pt,x+lx*.19,y,z+2*d,.006,.1,face,'#1a1a1a');
    for(const dx of[.236,.214])quad(pt,x+lx*dx,y,z+2*d,.017,.06,face,'#2a2b2e');
    for(const dx of[.158,.12,.088,.056,.012,-.024,-.06])quad(pt,x+lx*dx,y-.005,z+2*d,.026,.06,face,'#2a2b2e');
    const fx=x-lx*.215;quad(pt,fx,y+.03,z+2*d,.05,.012,face,'#1d8fd6');quad(pt,fx,y+.018,z+2*d,.05,.012,face,'#f7f7f7');quad(pt,fx,y+.006,z+2*d,.05,.012,face,'#20a050');
    quad(pt,fx,y-.026,z+2*d,.044,.022,face,'#30343a')}
  // tyre + rim
  function wheel(F,x,z,r,w,style,sg){
    const o=x+sg*w/2; // outer face lateral
    if(style==='lo'){const t=new THREE.CylinderGeometry(r,r,w,10);t.rotateZ(Math.PI/2);t.translate(x,r,z);F.push(colorize(t,'#17181a'));
      const d=new THREE.CircleGeometry(r*.62,8);d.rotateY(sg*Math.PI/2);d.translate(o+sg*.004,r,z);F.push(colorize(d,'#9a9ea3'));return}
    const prof=[[r*.66,-w/2],[r*.92,-w/2],[r,-w*.25],[r,w*.25],[r*.92,w/2],[r*.66,w/2]].map(p=>new THREE.Vector2(p[0],p[1]));
    const t=new THREE.LatheGeometry(prof,14);t.rotateZ(Math.PI/2);t.translate(x,r,z);F.push(colorize(t,'#17181a'));
    const disc=new THREE.CircleGeometry(r*.67,12);disc.rotateY(sg*Math.PI/2);disc.translate(o-sg*.035,r,z);F.push(colorize(disc,style==='cap'?'#9b9ea2':'#33353a'));
    if(style==='cap'){const c=new THREE.CylinderGeometry(r*.6,r*.66,.03,14,1,true);c.rotateZ(Math.PI/2);c.translate(o-sg*.012,r,z);F.push(colorize(c,'#a9acb0'));
      const f=new THREE.CircleGeometry(r*.6,14);f.rotateY(sg*Math.PI/2);f.translate(o+sg*.003,r,z);F.push(colorize(f,'#a9acb0'));
      for(let q=0;q<6;q++){const a=q/6*Math.PI*2,g=new THREE.PlaneGeometry(.022,.05);g.rotateY(sg*Math.PI/2);g.translate(0,r*.42,0);g.rotateX(a);g.translate(o+sg*.006,r,z);F.push(colorize(g,'#3a3c40'))}
      const hb=new THREE.CircleGeometry(r*.17,8);hb.rotateY(sg*Math.PI/2);hb.translate(o+sg*.008,r,z);F.push(colorize(hb,'#c4c7cb'));return}
    const rim=new THREE.LatheGeometry([[r*.6,-.04],[r*.67,-.03],[r*.67,0],[r*.58,.004]].map(p=>new THREE.Vector2(p[0],p[1])),14);rim.rotateZ(-sg*Math.PI/2);rim.translate(o-sg*.012,r,z);F.push(colorize(rim,'#b9bdc2'));
    const nsp=style==='spoke10'?8:style==='spoke6'?6:5,wid=style==='spoke10'?.032:.055;
    for(let q=0;q<nsp;q++){const a=q/nsp*Math.PI*2,g=new THREE.BoxGeometry(.03,r*.5,wid);g.translate(0,r*.34,0);g.rotateX(a);g.translate(o-sg*.022,r,z);F.push(colorize(g,'#c3c7cc'))}
    const hb=new THREE.CylinderGeometry(r*.16,r*.2,.04,8,1,true);hb.rotateZ(Math.PI/2);hb.translate(o-sg*.02,r,z);F.push(colorize(hb,'#aeb2b7'));
    const hc=new THREE.CircleGeometry(r*.16,8);hc.rotateY(sg*Math.PI/2);hc.translate(o-sg*.0,r,z);F.push(colorize(hc,'#aeb2b7'))}
  function wheels4(F,S,style){for(const u of[S.wf,S.wr])for(const sg of[-1,1])wheel(F,sg*S.track/2,u-S.L/2,S.rt,S.tw,style,sg);
    // dark wheel-well liners
    for(const u of[S.wf,S.wr]){const g=new THREE.BoxGeometry(2*(S.track/2-.1),S.ra+.02,2*S.ra-.04);g.translate(0,S.rt+(S.ra+.02)/2-.03,u-S.L/2);F.push(colorize(g,'#0a0a0b'))}}
  function finish(C,extraF,extraL){const geo=[toGeo(C.B)],fx=[toGeo(C.F),...extraF.map(g=>g)],li=[toGeo(C.L)];
    return {body:mergeGeometries(geo.concat(C.extraB||[])),fixed:mergeGeometries(fx),lights:mergeGeometries(li.concat(extraL||[]))}}
  const bg=g=>{g=g.toNonIndexed();g.deleteAttribute('uv');return g};
  // shared detailing for the lofted sedans
  function detail(C,S,D,lod){
    const F=C.F,Lt=C.L,B=C.B,eF=[],eB=[],L=S.L;
    const R=(a0,a1,lo,hi)=>reg(C.front,a0,a1,lo,hi),RR=(a0,a1,lo,hi)=>reg(C.rear,a0,a1,lo,hi);
    const sideR=(u0,u1,lo,hi)=>{const L_=fy(lo),H_=fy(hi);return (s,t)=>{const u=u0+(u1-u0)*s;return C.side(u,L_(u)+(H_(u)-L_(u))*t)}};
    const fh=p=>[p[0],0,-1],rh=p=>[p[0],0,1],sh=p=>[p[0],0,0];
    const nsA=it=>lod?Math.max(2,Math.ceil(Math.abs(it[1]-it[0])/.1)):Math.max(it[7]||4,Math.ceil(Math.abs(it[1]-it[0])/.05));
    const ntA=it=>{if(lod)return 1;const lo=fy(it[2]),hi=fy(it[3]);let m=0;for(let q=0;q<=4;q++){const a=it[0]+(it[1]-it[0])*q/4;m=Math.max(m,hi(a)-lo(a))}return Math.max(it[8]||1,Math.ceil(m/.07))};
    for(const it of D.front||[])patch(it[6]==='L'?Lt:F,R(it[0],it[1],it[2],it[3]),nsA(it),ntA(it),it[4]+.002,it[5],{mirror:it[0]>=0,hint:fh});
    for(const it of D.rear||[])patch(it[6]==='L'?Lt:F,RR(it[0],it[1],it[2],it[3]),nsA(it),ntA(it),it[4]+.002,it[5],{mirror:it[0]>=0,hint:rh});
    for(const it of D.side||[])patch(it[6]==='B'?B:it[6]==='L'?Lt:F,sideR(it[0],it[1],it[2],it[3]),it[7]||6,it[8]||1,it[4],it[5],{mirror:true,hint:sh});
    for(const it of D.top||[]){const [u0,u1,l0,l1,off,hex]=it;patch(F,(s,t)=>C.top(u0+(u1-u0)*s,l0+(l1-l0)*t),it[6]||6,1,off,hex,{mirror:it[7]!==false,hint:p=>[0,1,0]})}
    // door / panel cut lines: [u,yFrom,yTo,(u2)]
    for(const ln of D.cuts||[]){const [u,y0,y1,u2]=ln;patch(F,(s,t)=>{const y=y0+(y1-y0)*t,uu=u+((u2===undefined?u:u2)-u)*t+(s-.5)*.007;return C.side(uu,y)},1,8,.005,'#0b0c0d',{mirror:true,hint:sh})}
    // plates
    if(D.plateF!==undefined){const p=C.front(0,D.plateF);plate(F,0,D.plateF,p[2]-.012,-1)}
    if(D.plateR!==undefined){const p=C.rear(0,D.plateR);plate(F,0,D.plateR,p[2]+.012,1)}
    // mirrors: [u, y, colour|'body']
    if(D.mirror){const [u,y,col]=D.mirror;const sp=C.side(u,y-.08);
      for(const sg of[-1,1]){const head=new THREE.BoxGeometry(.11,.1,.15);head.translate(sg*(sp[0]+.1),y,u-L/2+.03);const arm=new THREE.BoxGeometry(.1,.05,.09);arm.translate(sg*(sp[0]+.03),y-.03,u-L/2+.05);
        const gl=new THREE.BoxGeometry(.09,.08,.01);gl.translate(sg*(sp[0]+.1),y,u-L/2+.108);eF.push(colorize(gl,'#2b3036'));
        if(col==='body')eB.push(bg(head),bg(arm));else eF.push(colorize(head,col),colorize(arm,col))}}
    C.extraB=eB;return eF}
  function buildSedan(S,D,style){const C=sedan(S);const eF=detail(C,S,D);const W=[];wheels4(W,S,style);return {...finish(C,eF.concat(W)),C}}
  // low-detail version for distant parked cars: coarse loft, main lamps + black parts only, simple wheels
  function buildSedanLod(S,D,ex){const C=sedan({...S,N:10,lod:1});const keep=it=>it[6]==='L'?it===D.front[0]||it===D.rear[0]||it[5]===RED:it[5]==='#1b1c1e'||it[5]===BLK;
    const D2={front:(D.front||[]).filter((it,i)=>i===0||keep(it)).map(it=>{const c=it.slice();c[7]=2;c[8]=1;return c}),rear:(D.rear||[]).filter((it,i)=>i===0||keep(it)).map(it=>{const c=it.slice();c[7]=2;c[8]=1;return c}),
      side:(D.side||[]).filter(it=>it[5]==='#1b1c1e'&&it[1]-it[0]>1)};
    const eF=detail(C,S,D2,true);if(ex)ex(C,S,eF,true);const W=[];wheels4(W,S,'lo');return finish(C,eF.concat(W))}

  // ---------------------------------------------------------------- the four sedans
  // u = metres from the front bumper; y = height; plan/roofW = half widths. Lamps: [a0,a1,yLo,yHi,offset,colour,part,ns,nt]
  // where a = arc length around the plan outline from the front (or rear) centre line.
  const HL='#7d848c',HLC='#c9ced4',LAMP='#fff6df',AMB='#ffa22e',RED='#d9150f',REV='#f0f0f0',BLK='#121314',CHR='#c8ccd1';
  // Chevrolet Cobalt (T250-based, 2011+, UzAuto Asaka): 4479 x 1735 x 1514, wb 2620
  const S_COBALT={L:4.479,W:1.735,wf:.87,wr:3.49,rt:.315,tw:.195,track:1.5,ra:.37,ledge:.07,
    sill:[[0,.24],[.3,.22],[.7,.24],[1.3,.23],[3,.23],[3.9,.25],[4.2,.26],[4.479,.32]],
    deck:[[0,.75],[.1,.8],[.4,.85],[.9,.9],[1.42,.96],[2.3,1.0],[3.2,1.055],[3.76,1.09],[4.3,1.105],[4.43,1.095],[4.479,1.075]],
    roof:[[1.42,.96],[1.7,1.2],[2,1.39],[2.25,1.48],[2.7,1.514],[3.05,1.495],[3.25,1.455],[3.5,1.3],[3.76,1.09]],ws:[1.42,2.25],rs:[3.25,3.76],sw:3.34,bp:[2.4,2.5,3.02,3.055],
    roofW:[[0,.66],[1.42,.71],[2.25,.6],[2.7,.585],[3.25,.6],[3.76,.7],[4.5,.7]],
    plan:[[0,.8],[.4,.85],[1,.8675],[3.6,.8675],[4.2,.855],[4.479,.83]],rcF:.38,rcR:.26,
    sec:[[.9,0],[.975,.1],[1,.42],[.995,.66],[.975,.86],[.94,1]],creases:[1,6,7],
    leanF:[[.2,.08],[.3,.03],[.45,0],[.6,.02],[.8,.12]],leanR:[[.25,.12],[.4,.04],[.6,0],[.9,0],[1.05,.02],[1.12,.05]]};
  const D_COBALT={
    // big swept-back headlights climbing up the front wing; split grille with a thick body-colour bar + chrome; fog lamps
    front:[[.3,1.0,[[.3,.635],[.6,.65],[1.0,.75]],[[.3,.755],[.6,.785],[1.0,.83]],.006,HL,'F',12,3],
      [.36,.5,.665,.74,.011,LAMP,'L',3,2],[.52,.66,.67,.755,.011,LAMP,'L',3,2],[.3,.7,.745,.758,.011,HLC,'F',6,1],[.88,.98,[[.88,.73],[.98,.75]],[[.88,.8],[.98,.82]],.011,AMB,'L',2,2],
      [-.29,.29,.665,.738,.006,BLK,'F',6,1],[-.3,.3,.738,.754,.009,CHR,'F',6,1],[-.3,.3,.598,.61,.007,CHR,'F',6,1],
      [-.45,.45,[[0,.3],[.45,.33]],[[0,.57],[.45,.54]],.006,BLK,'F',8,2],[.6,.78,.32,.42,.006,'#1a1b1d','F',3,1],[.64,.74,.345,.395,.01,'#f4f1e6','L',2,1]],
    // tall wrap-around tail lamps on the rear wings, chrome strip on the high trunk lid
    rear:[[.47,1.08,[[.47,.8],[.8,.82],[1.08,.87]],[[.47,1.045],[.8,1.065],[1.08,1.06]],.006,RED,'L',10,4],
      [.52,.72,.86,.9,.01,REV,'L',3,1],[.5,.8,.98,1.0,.01,'#7a0a08','L',3,1],[.7,.9,.42,.45,.006,'#a5100c','L',3,1],[-.32,.32,.985,1.0,.006,CHR,'F',6,1],[-.62,.62,.28,.33,.006,'#1c1d1f','F',8,1]],
    side:[[1.72,1.87,.91,.94,.012,'body','B',2,1],[2.82,2.97,.945,.975,.012,'body','B',2,1]],
    top:[[.2,1.36,.8,.79,.004,'#0d0e0f',6],[3.82,4.42,.67,.66,.004,'#0d0e0f',4]],
    cuts:[[1.33,.3,.94],[2.45,.28,.975],[3.1,.68,1.01],[3.1,.3,.68,3.13]],plateF:.44,plateR:.905,mirror:[1.55,1.04,'body']};
  // Daewoo/Chevrolet Gentra (Lacetti J200 sedan): 4515 x 1725 x 1445, wb 2600
  const S_GENTRA={L:4.515,W:1.725,wf:.9,wr:3.5,rt:.305,tw:.195,track:1.48,ra:.365,ledge:.06,
    sill:[[0,.24],[.4,.22],[.9,.24],[3.6,.24],[4.2,.28],[4.515,.36]],
    deck:[[0,.6],[.1,.67],[.5,.76],[1,.84],[1.55,.915],[2.4,.95],[3.3,.98],[3.92,.995],[4.3,.99],[4.45,.965],[4.515,.92]],
    roof:[[1.55,.915],[1.9,1.15],[2.2,1.33],[2.5,1.42],[2.85,1.445],[3.15,1.42],[3.35,1.35],[3.65,1.16],[3.92,.995]],ws:[1.55,2.5],rs:[3.15,3.92],sw:3.32,bp:[2.45,2.55,3.1,3.13],
    roofW:[[0,.66],[1.55,.7],[2.5,.585],[2.85,.575],[3.15,.59],[3.92,.68],[4.5,.66]],
    plan:[[0,.76],[.5,.85],[1.1,.8625],[3.5,.8625],[4.2,.84],[4.515,.77]],rcF:.45,rcR:.5,
    sec:[[.9,0],[.97,.1],[.995,.35],[1,.55],[.98,.82],[.94,1]],creases:[1,6,7],
    leanF:[[.2,.07],[.35,.02],[.45,0],[.55,.03],[.68,.18]],leanR:[[.3,.1],[.45,.03],[.6,0],[.8,.04],[.95,.12]]};
  const D_GENTRA={
    // large smooth headlights reaching far back, slim grille with a chrome bar, wide lower intake with round fogs
    front:[[.27,1.1,[[.27,.57],[.7,.59],[1.1,.68]],[[.27,.66],[.7,.73],[1.1,.78]],.006,HL,'F',12,3],
      [.33,.5,.59,.65,.011,LAMP,'L',3,2],[.53,.72,.605,.7,.011,LAMP,'L',3,2],[.95,1.08,[[.95,.66],[1.08,.69]],[[.95,.74],[1.08,.77]],.011,AMB,'L',2,1],
      [-.27,.27,[[0,.56],[.27,.575]],[[0,.665],[.27,.655]],.006,BLK,'F',6,1],[-.28,.28,.6,.624,.01,CHR,'F',6,1],[-.28,.28,.66,.672,.01,CHR,'F',6,1],
      [-.55,.55,[[0,.29],[.55,.31]],[[0,.42],[.55,.41]],.006,BLK,'F',8,1],[.64,.78,.31,.42,.007,'#1a1b1d','F',3,1],[.67,.75,.335,.395,.011,'#f4f1e6','L',2,1]],
    // tail lamps spanning wing and trunk lid
    rear:[[.25,1.02,[[.25,.77],[.7,.76],[1.02,.79]],[[.25,.9],[.6,.93],[1.02,.9]],.006,RED,'L',10,3],
      [.3,.46,.78,.82,.01,REV,'L',3,1],[.62,.8,.8,.88,.012,'#ff5a3a','L',3,1],[-.24,.24,.915,.93,.006,CHR,'F',6,1],[.66,.86,.4,.43,.006,'#a5100c','L',3,1]],
    side:[[1.78,1.93,.84,.865,.012,'body','B',2,1],[2.85,3.0,.875,.9,.012,'body','B',2,1],[1.3,3.1,.47,.485,.006,CHR,'F',8,1]],
    top:[[.25,1.48,.79,.77,.004,'#0d0e0f',6],[3.96,4.42,.6,.58,.004,'#0d0e0f',4],[.15,1.45,.27,.285,.003,'#b4b8bd',6]],
    cuts:[[1.33,.3,.87],[2.5,.28,.91],[3.14,.66,.95],[3.14,.3,.66,3.16]],plateF:.48,plateR:.84,mirror:[1.68,.98,'body']};
  // Chevrolet Nexia 3 (Aveo T250 sedan, UzAuto 2016+): 4310 x 1710 x 1505, wb 2480
  const S_NEXIA3={L:4.31,W:1.71,wf:.82,wr:3.3,rt:.3,tw:.185,track:1.46,ra:.36,ledge:.065,
    sill:[[0,.25],[.35,.22],[.8,.24],[3.5,.24],[4,.27],[4.31,.33]],
    deck:[[0,.76],[.1,.83],[.4,.89],[.8,.94],[1.22,.995],[2.2,1.035],[3,1.075],[3.62,1.095],[4.15,1.105],[4.26,1.09],[4.31,1.06]],
    roof:[[1.22,.995],[1.5,1.2],[1.8,1.39],[2.05,1.475],[2.4,1.505],[2.78,1.485],[2.98,1.45],[3.3,1.27],[3.62,1.095]],ws:[1.22,2.05],rs:[2.98,3.62],sw:3.05,bp:[2.18,2.28],
    roofW:[[0,.66],[1.22,.7],[2.05,.59],[2.4,.58],[2.95,.6],[3.55,.68],[4.3,.68]],
    plan:[[0,.78],[.4,.84],[1,.855],[3.4,.855],[4,.84],[4.31,.8]],rcF:.4,rcR:.3,
    sec:[[.9,0],[.975,.1],[1,.45],[.99,.7],[.97,.88],[.935,1]],creases:[1,6,7],
    leanF:[[.2,.07],[.35,.02],[.45,0],[.6,.03],[.82,.12]],leanR:[[.3,.1],[.45,.03],[.6,0],[.9,0],[1.05,.03],[1.12,.05]]};
  const D_NEXIA3={
    // very large teardrop headlights running up the wing to the windscreen side, small upper grille, big lower grille
    front:[[.24,1.3,[[.24,.6],[.6,.615],[1.0,.72],[1.3,.86]],[[.24,.8],[.6,.85],[1.0,.9],[1.3,.92]],.006,HL,'F',14,3],
      [.3,.47,.66,.77,.012,LAMP,'L',4,3],[.5,.68,.67,.79,.012,LAMP,'L',4,3],[.3,.75,.785,.8,.012,HLC,'F',6,1],[1.0,1.2,[[1.0,.76],[1.2,.83]],[[1.0,.86],[1.2,.89]],.011,AMB,'L',2,1],
      [-.23,.23,.7,.785,.006,BLK,'F',6,1],[-.24,.24,.73,.752,.01,CHR,'F',6,1],
      [-.47,.47,[[0,.3],[.47,.32]],[[0,.6],[.47,.555]],.006,BLK,'F',8,2],[.58,.72,.32,.42,.006,'#1a1b1d','F',3,1]],
    // big corner tail lamps, high compact trunk
    rear:[[.4,1.02,[[.4,.84],[1.02,.86]],[[.4,1.035],[.7,1.06],[1.02,1.06]],.006,RED,'L',10,3],
      [.45,.62,.87,.92,.01,REV,'L',3,1],[.75,.98,.98,1.03,.012,'#ff5a3a','L',3,1],[-.28,.28,.99,1.005,.006,CHR,'F',6,1],[.66,.86,.42,.45,.006,'#a5100c','L',3,1]],
    side:[[1.6,1.74,.945,.97,.012,'body','B',2,1],[2.64,2.78,.975,1.005,.012,'body','B',2,1]],
    top:[[.2,1.18,.79,.78,.004,'#0d0e0f',6],[3.66,4.22,.64,.63,.004,'#0d0e0f',4]],
    cuts:[[1.2,.3,.98],[2.23,.28,1.01],[2.94,.68,1.05],[2.94,.3,.68,2.96]],plateF:.44,plateR:.92,mirror:[1.38,1.08,'body']};
  // Daewoo Nexia (classic N100/N150, Opel Kadett E based, UzDaewoo Asaka): 4482 x 1662 x 1393, wb 2520
  const S_NEXIA1={L:4.482,W:1.662,wf:.84,wr:3.36,rt:.29,tw:.175,track:1.4,ra:.35,ledge:.035,crown:.022,N:30,
    sill:[[0,.26],[.2,.25],[.8,.26],[3.5,.26],[4.3,.27],[4.482,.29]],
    deck:[[0,.7],[.06,.73],[.3,.76],[1,.82],[1.38,.86],[2.4,.885],[3.4,.925],[3.62,.945],[4.35,.955],[4.44,.95],[4.482,.94]],
    roof:[[1.38,.86],[1.7,1.1],[1.95,1.3],[2.1,1.375],[2.5,1.393],[3,1.39],[3.15,1.36],[3.4,1.15],[3.62,.945]],ws:[1.38,2.1],rs:[3.13,3.62],sw:3.24,bp:[2.36,2.44,2.98,3.02],
    roofW:[[0,.64],[1.38,.68],[2.1,.625],[2.5,.62],[3.13,.625],[3.62,.67],[4.48,.67]],
    plan:[[0,.8],[.3,.825],[1,.831],[3.6,.831],[4.3,.825],[4.482,.815]],rcF:.14,rcR:.12,
    sec:[[.94,0],[.99,.06],[1,.3],[1,.62],[.995,.85],[.975,1]],creases:[1,2,5,6,7],
    leanF:[[.25,.02],[.4,0],[.55,0],[.75,.05]],leanR:[[.3,.02],[.5,0],[.9,0],[.96,.02]]};
  const D_NEXIA1={
    // narrow flush rectangular headlights + wrap-around amber indicators, thin slatted grille, black plastic bumpers and side mouldings
    front:[[.25,.66,.6,.69,.006,HL,'F',6,1],[.28,.45,.612,.678,.01,LAMP,'L',2,1],[.47,.64,.612,.678,.01,LAMP,'L',2,1],[.66,.87,.6,.69,.006,AMB,'L',3,1],
      [-.25,.25,.605,.69,.006,BLK,'F',6,1],[-.25,.25,.67,.678,.01,CHR,'F',6,1],[-.25,.25,.645,.652,.01,CHR,'F',6,1],[-.25,.25,.62,.627,.01,CHR,'F',6,1],
      [-1.15,1.15,.27,.49,.022,'#1b1c1e','F',24,2],[-.42,.42,.33,.38,.03,'#0c0c0d','F',6,1]],
    rear:[[.27,.82,.64,.82,.006,'#d01410','L',8,2],[.27,.4,.65,.72,.01,REV,'L',2,1],[.64,.82,.73,.81,.01,'#ff9a2a','L',3,1],[-.26,.26,.64,.82,.005,'#1d1e20','F',4,1],
      [-1.1,1.1,.28,.51,.022,'#1b1c1e','F',24,2]],
    side:[[1.25,2.96,.46,.52,.014,'#1b1c1e','F',10,1],[1.72,1.84,.785,.81,.01,'#1b1c1e','F',2,1],[2.76,2.88,.805,.83,.01,'#1b1c1e','F',2,1]],
    top:[[.15,1.33,.74,.74,.004,'#0d0e0f',6],[3.66,4.42,.69,.69,.004,'#0d0e0f',4]],
    cuts:[[1.24,.3,.84],[2.4,.3,.875],[3.04,.66,.915],[3.04,.3,.66,3.06]],plateF:.39,plateR:.73,mirror:[1.48,.94,'#1b1c1e']};
  // Chevrolet Spark (M300, UzAuto Asaka 2010+): 3640 x 1597 x 1522, wb 2375. Tall short 5-door hatch: raked screen flowing from a short
  // sloping hood, huge swept-back headlights, small upper slot + big lower trapezoid grille, near-vertical tailgate, tall D-pillar taillights.
  const S_SPARK={L:3.64,W:1.597,wf:.71,wr:3.085,rt:.287,tw:.165,track:1.4,ra:.34,ledge:.055,crown:.03,N:32,
    sill:[[0,.27],[.25,.24],[.6,.22],[1.1,.22],[2.7,.22],[3.25,.25],[3.5,.28],[3.64,.34]],
    deck:[[0,.7],[.08,.77],[.3,.85],[.6,.92],[.95,.975],[1.6,.995],[2.4,1.03],[2.95,1.06],[3.15,1.09],[3.3,1.15],[3.42,1.2],[3.5,1.22],[3.61,1.22],[3.64,1.2]],
    roof:[[.95,.975],[1.2,1.17],[1.5,1.34],[1.8,1.45],[2.1,1.5],[2.6,1.522],[3.1,1.515],[3.36,1.495],[3.46,1.47],[3.61,1.225]],ws:[.95,1.8],rs:[3.46,3.61],sw:3.0,bp:[1.98,2.07],
    roofW:[[0,.66],[.95,.72],[1.8,.61],[2.6,.6],[3.2,.6],[3.64,.6]],
    plan:[[0,.7],[.35,.77],[.8,.7985],[3.1,.7985],[3.45,.785],[3.64,.76]],rcF:.32,rcR:.17,
    sec:[[.9,0],[.97,.1],[1,.4],[.995,.68],[.97,.88],[.93,1]],sec2:[[.9,0],[.97,.08],[1,.3],[.99,.5],[.94,.75],[.8,1]],secMix:[[3.0,0],[3.4,1]],creases:[1,6,7],
    leanF:[[.25,.1],[.4,.03],[.55,0],[.7,.04],[.85,.12]],leanR:[[.3,.05],[.45,.015],[.6,0],[1.0,0],[1.3,.04]]};
  const D_SPARK={
    front:[[.18,1.22,[[.18,.68],[.5,.7],[.9,.77],[1.22,.87]],[[.18,.82],[.5,.86],[.9,.92],[1.22,.95]],.006,'#4a5057','F',14,3],
      [.25,.41,.71,.8,.012,LAMP,'L',3,2],[.46,.64,.73,.84,.012,LAMP,'L',3,2],[.2,.7,.835,.85,.012,HLC,'F',6,1],[.74,1.14,[[.74,.86],[1.14,.89]],[[.74,.885],[1.14,.925]],.012,AMB,'L',4,1],
      [-.17,.17,.72,.79,.006,BLK,'F',6,1],[-.18,.18,.79,.802,.009,CHR,'F',6,1],[-.18,.18,.705,.717,.009,CHR,'F',6,1],
      [-.52,.52,[[0,.31],[.52,.33]],[[0,.6],[.3,.6],[.52,.47]],.006,BLK,'F',8,3],[.56,.7,.34,.43,.006,'#1a1b1d','F',3,1],[.59,.67,.36,.41,.01,'#f4f1e6','L',2,1]],
    rear:[[.46,.86,[[.46,.74],[.86,.7]],[[.46,1.17],[.86,1.18]],.006,RED,'L',10,5],
      [.5,.62,.78,.86,.01,REV,'L',2,1],[.62,.84,1.0,1.12,.01,'#ff5a3a','L',3,2],
      [-.45,.45,1.0,1.21,.004,COL.glass,'F',8,3],[-.2,.2,.92,.94,.007,CHR,'F',4,1],
      [-.62,.62,.28,.46,.006,'#1c1d1f','F',8,2],[.55,.75,.5,.53,.007,'#a5100c','L',3,1]],
    side:[[1.72,1.84,.905,.93,.012,'body','B',2,1]],
    top:[[3.6,3.636,0,.44,.004,COL.glass,2]],
    cuts:[[1.07,.3,.985],[2.03,.27,1.035],[2.97,.66,1.06],[2.74,.3,.66,2.97]],plateF:.44,plateR:.83,mirror:[1.15,1.06,'body']};
  const sideHint=p=>[p[0],0,0];
  // greenhouse patch on both sides: u0..u1 along the car, t0..t1 from the belt (0) to the roof edge (1)
  const ghPatch=(pt,C,u0,u1,t0,t1,off,hex,ns=2,nt=1)=>patch(pt,(s,t)=>C.gh(u0+(u1-u0)*s,t0+(t1-t0)*t),ns,nt,off,hex,{mirror:true,hint:sideHint});
  function X_SPARK(C,S,eF,lod){
    // rear spoiler over the tailgate glass + high-mount stop lamp; hidden rear-door handle in a black C-pillar trim
    const u=3.45,y=C.yr(u)+(S.crown||.03),z=u-S.L/2;
    const sp=new THREE.BoxGeometry(1.1,.045,.24);sp.rotateX(-.06);sp.translate(0,y-.03,z+.02);C.extraB.push(bg(sp));
    if(!lod){eF.push(box(-(z+.16),y-.035,0,.012,.02,.3,'#d0140e'));
      ghPatch(C.F,C,3.0,3.1,.04,.5,.003,'#121314',2,2);ghPatch(C.F,C,3.03,3.08,.3,.36,.006,'#2a2c30')}
    else ghPatch(C.F,C,3.0,3.1,.04,.5,.003,'#121314')}

  // Daewoo/Chevrolet Damas (Suzuki Every based, UzDaewoo/UzAuto Asaka): 3495 x 1400 x 1910, wb 1840. Cab-over microvan.
  const S_DAMAS={L:3.495,W:1.4,wf:.86,wr:2.70,rt:.27,tw:.145,track:1.22,ra:.315,ledge:.02,crown:.025,N:30,archK:.95,
    sill:[[0,.3],[.3,.28],[1,.28],[2.5,.28],[3.3,.3],[3.495,.32]],
    deck:[[0,.93],[.05,.98],[.14,1.02],[.24,1.04],[1.5,1.05],[3.4,1.06],[3.495,1.05]],
    roof:[[.24,1.04],[.45,1.38],[.62,1.66],[.78,1.84],[.95,1.9],[1.5,1.91],[3.3,1.91],[3.42,1.89],[3.48,1.06]],ws:[.24,.78],rs:[3.42,3.48],sw:3.36,
    roofW:[[0,.6],[.24,.62],[.78,.64],[3.4,.645],[3.495,.635]],
    plan:[[0,.68],[.2,.7],[3.495,.7]],rcF:.2,rcR:.1,
    sec:[[.95,0],[.99,.08],[1,.3],[1,.7],[.995,.9],[.98,1]],creases:[1,6,7],
    leanF:[[.3,0],[.5,0],[.8,.03],[1.0,.07]],leanR:[[.3,.02],[.5,0],[1.0,0],[1.06,.01]]};
  const D_DAMAS={
    front:[[.3,.56,.585,.735,.006,'#2a2c2f','F',4,2],[.32,.54,.6,.72,.012,LAMP,'L',3,2],
      [-.29,.29,.6,.72,.006,BLK,'F',6,2],[-.29,.29,.635,.645,.01,'#44474c','F',6,1],[-.29,.29,.675,.685,.01,'#44474c','F',6,1],
      [-1.0,1.0,.3,.49,.02,'#2b2c2e','F',24,2],[.5,.64,.39,.45,.026,AMB,'L',2,1]],
    rear:[[.47,.64,.5,.9,.006,RED,'L',3,4],[.47,.64,.78,.9,.01,AMB,'L',2,1],[.47,.64,.5,.58,.01,REV,'L',2,1],
      [-1.0,1.0,.3,.46,.02,'#2b2c2e','F',24,2],[.425,.44,.47,1.04,.005,'#0b0c0d','F',1,8],[-.44,.44,.47,.478,.005,'#0b0c0d','F',8,1],[-.12,.12,.88,.92,.008,'#1b1c1e','F',3,1]],
    side:[[.62,.74,.86,.89,.01,'#1b1c1e','F',2,1],[1.3,1.42,.86,.89,.01,'#1b1c1e','F',2,1],[2.3,3.3,.985,1.0,.006,'#1b1c1e','F',8,1],[.3,.55,.5,.508,.005,'#0b0c0d','F',3,1]],
    cuts:[[.3,.5,1.045],[1.19,.3,1.05],[1.27,.3,1.05],[2.22,.3,1.055]],plateF:.4,plateR:.66,mirror:[.32,1.12,'#1b1c1e']};
  // ambulance (103 Tez yordam): same Damas, frosted rear windows, red belt stripe, red crosses
  const D_AMB={...D_DAMAS,front:D_DAMAS.front.concat([[-.09,.09,.82,.86,.006,'#c8161d','F',2,1],[-.02,.02,.77,.91,.006,'#c8161d','F',1,2]])};
  const X_DAMAS=amb=>(C,S,eF,lod)=>{
    // body-coloured B and C pillars between the side windows
    for(const [u0,u1] of[[1.15,1.3],[2.2,2.32]])ghPatch(C.B,C,u0,u1,-.03,1.03,.003,'#fff',2,1);
    ghPatch(C.B,C,.5,S.sw+.01,.86,1.03,.0028,'#fff',lod?4:14,1); // roof rim above the side windows
    if(!amb)return;
    const FR='#dfe4e6',RC='#c8161d';
    for(const [u0,u1] of[[1.3,2.2],[2.32,3.36]])ghPatch(C.F,C,u0,u1,0,1,.0025,FR,lod?2:6,1);
    // rear hatch window frosted
    const R0=S.rs[0]+.002,R1=S.rs[1]-.002;
    patch(C.F,(s,t)=>C.top(R0+(R1-R0)*t,-.56+1.12*s),4,1,.0025,FR,{hint:()=>[0,.1,1]});
    // red stripe along the sides
    patch(C.F,(s,t)=>C.side(.24+(S.L-.4)*s,.78+.1*t),lod?6:30,1,.006,RC,{mirror:true,hint:sideHint});
    if(lod)return;
    // crosses on the frosted quarter windows and the rear window
    ghPatch(C.F,C,2.66,3.02,.42,.58,.005,RC,3,1);ghPatch(C.F,C,2.785,2.895,.16,.84,.005,RC,1,3);
    const ym=(C.yr(R0)+C.yt(R1))/2,zr=R1-S.L/2+.03;
    eF.push(box(-zr,ym,0,.01,.1,.34,RC),box(-zr,ym,0,.01,.34,.1,RC))};
  const MODELS=[];
  // Uzbek fleet only: Cobalt, Gentra, Nexia 3, classic Nexia, Spark, Damas, Cobalt police (YPX), Damas ambulance (103) + Isuzu bus/truck (SamAuto)
  const mk4=(S,D,style)=>{const r=buildSedan(S,D,style);return {len:S.L,wid:S.W,ht:Math.max(...S.roof.map(p=>p[1])),body:r.body,fixed:r.fixed,lights:r.lights,C:r.C,lod:buildSedanLod(S,D)}};
  const cob=mk4(S_COBALT,D_COBALT,'spoke10');
  // 0: Chevrolet Cobalt
  MODELS.push({name:'cobalt',kind:'sedan',w:28,colors:'car',...cob});
  // 1: Chevrolet Nexia 3
  MODELS.push({name:'nexia3',kind:'sedan',w:14,colors:'car',...mk4(S_NEXIA3,D_NEXIA3,'spoke6')});
  // 2: Chevrolet Spark (M300)
  const mkX=(S,D,style,ex)=>{const C=sedan(S);const eF=detail(C,S,D);if(ex)ex(C,S,eF,false);const W=[];wheels4(W,S,style);const r=finish(C,eF.concat(W));
    return {len:S.L,wid:S.W,ht:Math.max(...S.roof.map(p=>p[1])),body:r.body,fixed:r.fixed,lights:r.lights,C,lod:buildSedanLod(S,D,ex)}};
  MODELS.push({name:'spark',kind:'small',w:16,colors:'car',...mkX(S_SPARK,D_SPARK,'spoke5',X_SPARK)});
  // 3: Daewoo/Chevrolet Damas (passenger microvan)
  const dam=mkX(S_DAMAS,D_DAMAS,'cap',X_DAMAS(false));
  MODELS.push({name:'damas',kind:'van',w:10,colors:'van',...dam});
  // 4: police Cobalt (YPX): white, blue side stripe, roof light bar red/blue
  {const S=S_COBALT,C=cob.C,uB=2.62,xB=S.L/2-uB,yR=C.yr(uB)+(S.crown||.035)-.004;const P=part(true);
    patch(P,(s,t)=>C.side(.3+3.85*s,.645+.085*t),24,1,.008,'#1f4fa6',{mirror:true,hint:p=>[p[0],0,0]});
    patch(P,(s,t)=>C.side(.3+3.85*s,.615+.022*t),24,1,.008,'#2c8fd6',{mirror:true,hint:p=>[p[0],0,0]});
    const extra=[toGeo(P),box(xB,yR+.035,0,.34,.07,1.16,'#202226'),box(xB+.05,yR+.008,-.45,.05,.04,.05,'#202226'),box(xB+.05,yR+.008,.45,.05,.04,.05,'#202226')];
    MODELS.push({name:'police',kind:'sedan',w:2.5,colors:'white',len:S.L,wid:S.W,ht:yR+.16,body:cob.body,fixed:mergeGeometries([cob.fixed,...extra]),lights:cob.lights,
      beacons:[[box(xB,yR+.11,-.3,.28,.09,.52,'#ff2418')],[box(xB,yR+.11,.3,.28,.09,.52,'#2a5bff')]]})}
  // 5: ambulance Damas (103 Tez yordam): white, frosted rear windows, red stripe + crosses, roof bar with red/blue beacons
  {const A=mkX(S_DAMAS,D_AMB,'cap',X_DAMAS(true)),uB=1.25,xB=S_DAMAS.L/2-uB,yR=A.C.yr(uB)+S_DAMAS.crown-.004;
    A.fixed=mergeGeometries([A.fixed,box(xB,yR+.03,0,.26,.06,1.0,'#202226')]);
    MODELS.push({name:'ambulance',kind:'van',w:1.6,colors:'white',...A,ht:yR+.16,
      beacons:[[box(xB,yR+.1,-.26,.22,.1,.42,'#2a5bff')],[box(xB,yR+.1,.26,.22,.1,.42,'#ff2418')]]})}
  // 6: city bus (Isuzu/SamAuto) 11.9 x 2.5 x 3.1
  MODELS.push({name:'bus',big:true,len:11.9,wid:2.5,ht:3.1,w:4,colors:'bus',...model((B,F,L)=>{
    B.push(prof([[-5.95,.35],[5.95,.35],[5.98,1.15],[-5.95,1.15]],2.5,.08));
    F.push(prof([[-5.9,1.12],[5.98,.75],[5.98,2.65],[-5.9,2.65]],2.46,.04,GLASS));
    B.push(prof([[-5.95,2.6],[5.95,2.6],[5.85,3.0],[-5.9,3.0]],2.5,.1));
    for(const x of[-4.2,-1.6,1.0,3.6])B.push(prof([[x,1.1],[x+.18,1.1],[x+.18,2.65],[x,2.65]],2.49,0));
    B.push(prof([[-5.96,1.1],[-5.75,1.1],[-5.75,2.65],[-5.96,2.65]],2.49,0));
    F.push(box(1.5,3.1,0,2.2,.25,1.8,'#c8c8c8'));
    wheels(F,[4.0,-2.6],.5,.3,1.07);lamps(L,5.97,-5.97,.62,1.0,1.0,.36,.16)})});
  // 7: Isuzu NPR light truck 7.0 x 2.2 x 3.2
  MODELS.push({name:'truck',big:true,len:7.0,wid:2.2,ht:3.2,w:2.5,colors:'truck',...model((B,F,L)=>{
    B.push(prof([[1.6,.6],[3.5,.6],[3.52,1.35],[3.3,1.45],[1.6,1.45]],2.1,.08));
    F.push(prof([[1.6,1.42],[3.32,1.42],[3.05,2.2],[1.6,2.2]],2.04,.04,GLASS));
    B.push(prof([[1.6,2.15],[3.08,2.15],[2.95,2.45],[1.6,2.45]],2.1,.06));
    F.push(prof([[-3.5,.95],[1.5,.95],[1.5,3.2],[-3.5,3.2]],2.2,.05,'#e4e5e2'));
    F.push(box(-1.0,.75,0,5.0,.3,1.2,'#26282a'),box(3.52,.55,0,.08,.2,2.0,TRIM));
    wheels(F,[2.55,-1.9],.42,.28,.86);lamps(L,3.5,-3.52,.9,1.0,.85,.3,.16)})});

  // 8: Daewoo/Chevrolet Gentra, 9: classic Daewoo Nexia
  MODELS.push({name:'gentra',kind:'sedan',w:16,colors:'car',...mk4(S_GENTRA,D_GENTRA,'spoke5')});
  MODELS.push({name:'nexia1',kind:'sedan',w:14,colors:'car',...mk4(S_NEXIA1,D_NEXIA1,'cap')});

  const bodyM=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.55,roughness:.32,envMapIntensity:1.2});
  const fixedM=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.2,roughness:.38});
  const lightM=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:true});
  const beaconM=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  // body uses per-instance colour; geometry colour attribute only to keep merge consistent
  for(const M of MODELS){if(M.body.attributes.color)M.body.deleteAttribute('color');if(M.lod&&M.lod.body.attributes.color)M.lod.body.deleteAttribute('color');delete M.C;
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
    const big=!!M.big,vmax=(big?28:32+Math.random()*28)/3.6;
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
