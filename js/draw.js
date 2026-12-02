/* POSTER — Çiz aracı: altın orana göre kıvrılan eğri motoru. */
(function(){
const PHI=(1+Math.sqrt(5))/2;
const B=Math.log(PHI)/(Math.PI/2); /* altın spiral adımı: çeyrek turda yarıçap φ kat büyür */
const NS='http://www.w3.org/2000/svg';
const $=id=>document.getElementById(id);
let svg,gGrid,gGhost,gComb,gOut,gLive;
let W=800,H=600,strokes=[],live=null;
const S={texture:'solid',close:true,color:'#F2F2F2'};
const fmt=v=>Math.round(v);
const shapeKeys=['smooth','golden','close'];
let dirty=false,queued=false;

/* ---------- geometri ---------- */
const DS=2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function resample(pts,step){
  if(pts.length<2)return pts.slice();
  const out=[pts[0]];let prev=pts[0],acc=0;
  for(let i=1;i<pts.length;i++){
    const p=pts[i];let d=dist(prev,p);
    while(d>0&&acc+d>=step){
      const t=(step-acc)/d,q={x:prev.x+(p.x-prev.x)*t,y:prev.y+(p.y-prev.y)*t};
      out.push(q);prev=q;d=dist(prev,p);acc=0;
    }
    acc+=d;prev=p;
  }
  return out;
}
function kernel(sig){const r=Math.ceil(sig*3),k=[];for(let i=-r;i<=r;i++)k.push(Math.exp(-i*i/(2*sig*sig)));return{r,k};}
function smoothPts(p,sig,closed){
  const n=p.length;if(sig<.5||n<3)return p.slice();
  const{r,k}=kernel(sig),out=[];
  for(let i=0;i<n;i++){
    let x=0,y=0,w=0;
    for(let j=-r;j<=r;j++){
      let q,id=i+j;
      if(closed)q=p[((id%n)+n)%n];
      else if(id<0){const m=p[Math.min(n-1,-id)];q={x:2*p[0].x-m.x,y:2*p[0].y-m.y};}
      else if(id>=n){const m=p[Math.max(0,2*(n-1)-id)];q={x:2*p[n-1].x-m.x,y:2*p[n-1].y-m.y};}
      else q=p[id];
      x+=q.x*k[j+r];y+=q.y*k[j+r];w+=k[j+r];
    }
    out.push({x:x/w,y:y/w});
  }
  if(!closed){out[0]=p[0];out[n-1]=p[n-1];}
  return out;
}
function smooth1(a,sig,closed){
  const n=a.length;if(sig<.5||n<3)return a.slice();
  const{r,k}=kernel(sig),out=new Array(n);
  for(let i=0;i<n;i++){
    let s=0,w=0;
    for(let j=-r;j<=r;j++){
      let id=i+j;
      id=closed?((id%n)+n)%n:Math.max(0,Math.min(n-1,id));
      s+=a[id]*k[j+r];w+=k[j+r];
    }
    out[i]=s/w;
  }
  return out;
}
/* tek işaretli eğrilik kuyruğu φ adımlı logaritmik spiral parçasıyla değiştirilir */
function goldenTail(k,fromEnd,strength){
  const n=k.length,at=i=>fromEnd?n-1-i:i;
  let tip=0;while(tip<n&&Math.abs(k[at(tip)])<1e-5)tip++;
  if(tip>=n)return;
  const sg=Math.sign(k[at(tip)]);
  let cnt=tip,turn=0;
  while(cnt<n&&Math.sign(k[at(cnt)])!==-sg){turn+=k[at(cnt)]*DS;cnt++;}
  turn=Math.abs(turn);
  if(cnt<10)return;
  const third=Math.max(2,Math.floor(cnt/3));let nearK=0,farK=0;
  for(let i=0;i<third;i++){nearK+=Math.abs(k[at(i)]);farK+=Math.abs(k[at(cnt-1-i)]);}
  const ss=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t);};
  strength*=ss(Math.PI*.4,Math.PI*1.1,turn)*ss(1,1.6,nearK/(farK||1e-9));
  if(strength<=0)return;
  const T=cnt*DS,s1=T/(Math.exp(B*turn)-1);
  for(let i=0;i<cnt;i++){
    const kv=sg/(B*(s1+(i+.5)*DS)),j=at(i);
    k[j]+=(kv-k[j])*strength;
  }
}
function procrustes(P,R){
  const m=Math.min(P.length,R.length);
  let px=0,py=0,rx=0,ry=0;
  for(let i=0;i<m;i++){px+=P[i].x;py+=P[i].y;rx+=R[i].x;ry+=R[i].y;}
  px/=m;py/=m;rx/=m;ry/=m;
  let ar=0,ai=0,nn=0;
  for(let i=0;i<m;i++){
    const wx=P[i].x-px,wy=P[i].y-py,zx=R[i].x-rx,zy=R[i].y-ry;
    ar+=wx*zx+wy*zy;ai+=wx*zy-wy*zx;nn+=wx*wx+wy*wy;
  }
  ar/=nn||1;ai/=nn||1;
  return P.map(p=>{const wx=p.x-px,wy=p.y-py;return{x:rx+ar*wx-ai*wy,y:ry+ai*wx+ar*wy};});
}
function processStroke(raw){
  let pts=resample(raw,DS);
  if(pts.length<8)return null;
  const L=(pts.length-1)*DS;
  const closed=S.close&&L>90&&dist(pts[0],pts[pts.length-1])<Math.max(20,L*.08);
  if(closed){pts=resample(pts.concat([pts[0]]),DS);if(dist(pts[0],pts[pts.length-1])<DS*.6)pts.pop();}
  pts=smoothPts(pts,2,closed);
  pts=resample(closed?pts.concat([pts[0]]):pts,DS);
  if(closed&&dist(pts[0],pts[pts.length-1])<DS*.6)pts.pop();
  const n=pts.length;if(n<8)return null;
  const m=closed?n:n-1,th=[];
  for(let i=0;i<m;i++){const a=pts[i],b=pts[(i+1)%n];th.push(Math.atan2(b.y-a.y,b.x-a.x));}
  let k=[];
  const kc=closed?m:m-1;
  for(let i=0;i<kc;i++){let d=th[(i+1)%m]-th[i];while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;k.push(d/DS);}
  const turn0=k.reduce((s,v)=>s+v,0)*DS;
  k=smooth1(k,S.smooth/DS,closed);
  if(!closed&&S.golden>0){
    goldenTail(k,true,S.golden/100);goldenTail(k,false,S.golden/100);
    k=smooth1(k,4,false);
  }
  k=k.map(v=>Math.max(-.3,Math.min(.3,v)));
  const target=closed?Math.round(turn0/(2*Math.PI))*2*Math.PI:turn0;
  const turn1=k.reduce((s,v)=>s+v,0)*DS,fix=(target-turn1)/(k.length*DS);
  k=k.map(v=>v+fix);
  let a=th[0];const P=[{x:pts[0].x,y:pts[0].y}];
  for(let i=0;i<m;i++){
    const p=P[i];P.push({x:p.x+Math.cos(a)*DS,y:p.y+Math.sin(a)*DS});
    if(i<k.length)a+=k[i]*DS;
  }
  let out;
  if(closed){
    const end=procrustes(P,pts.concat([pts[0]]));
    const ex=end[end.length-1].x-end[0].x,ey=end[end.length-1].y-end[0].y;
    out=end.slice(0,n).map((p,i)=>({x:p.x-ex*i/n,y:p.y-ey*i/n}));
  }else out=procrustes(P,pts);
  return{closed,pts:out};
}

/* ---------- çizim ---------- */
function el(tag,attrs,parent){const e=document.createElementNS(NS,tag);for(const q in attrs)e.setAttribute(q,attrs[q]);parent&&parent.appendChild(e);return e;}
const f=p=>p.x.toFixed(1)+','+p.y.toFixed(1);
const polyD=pts=>pts.map((p,i)=>(i?'L':'M')+f(p)).join('');
function curvePath(D,closed){
  const step=3,P=[];
  for(let i=0;i<D.length;i+=step)P.push(D[i]);
  if(!closed&&P[P.length-1]!==D[D.length-1])P.push(D[D.length-1]);
  const n=P.length;if(n<2)return'';
  const g=i=>closed?P[((i%n)+n)%n]:P[Math.max(0,Math.min(n-1,i))];
  let d='M'+f(P[0]);
  const segs=closed?n:n-1;
  for(let i=0;i<segs;i++){
    const p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);
    d+='C'+f({x:p1.x+(p2.x-p0.x)/6,y:p1.y+(p2.y-p0.y)/6})+' '+f({x:p2.x-(p3.x-p1.x)/6,y:p2.y-(p3.y-p1.y)/6})+' '+f(p2);
  }
  return closed?d+'Z':d;
}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(dirty){dirty=false;reprocess();}render();});}
function reprocess(){strokes.forEach(s=>{s.res=processStroke(s.raw);});}
function drawGrid(){
  gGrid.innerHTML='';if(!S.showGrid)return;
  const st={stroke:'var(--grid)','stroke-width':1,fill:'none'},dash={...st,'stroke-dasharray':'3 4'};
  [W/(PHI*PHI),W/PHI].forEach(x=>el('line',{x1:x,y1:0,x2:x,y2:H,...st},gGrid));
  [H/(PHI*PHI),H/PHI].forEach(y=>el('line',{x1:0,y1:y,x2:W,y2:y,...st},gGrid));
  let w,h;if(W/H>PHI){h=H*.92;w=h*PHI;}else{w=W*.92;h=w/PHI;}
  let x=(W-w)/2,y=(H-h)/2,d='';
  el('rect',{x,y,width:w,height:h,...dash},gGrid);
  for(let q=0;q<12;q++){
    const c=q%4;let s,cx,cy,a0;
    if(c===0){s=h;cx=x+s;cy=y+s;a0=Math.PI;el('rect',{x,y,width:s,height:s,...dash},gGrid);x+=s;w-=s;}
    else if(c===1){s=w;cx=x;cy=y+s;a0=1.5*Math.PI;el('rect',{x,y,width:s,height:s,...dash},gGrid);y+=s;h-=s;}
    else if(c===2){s=h;cx=x+w-s;cy=y;a0=0;el('rect',{x:x+w-s,y,width:s,height:s,...dash},gGrid);w-=s;}
    else{s=w;cx=x+s;cy=y+h-s;a0=.5*Math.PI;el('rect',{x,y:y+h-s,width:s,height:s,...dash},gGrid);h-=s;}
    const p0={x:cx+Math.cos(a0)*s,y:cy+Math.sin(a0)*s},p1={x:cx+Math.cos(a0+Math.PI/2)*s,y:cy+Math.sin(a0+Math.PI/2)*s};
    if(!d)d='M'+f(p0);
    d+='A'+s.toFixed(1)+','+s.toFixed(1)+' 0 0 1 '+f(p1);
    if(s<1)break;
  }
  el('path',{d,stroke:'var(--grid)','stroke-width':1.5,fill:'none'},gGrid);
}
function drawComb(D){
  const n=D.length,tips=[];
  for(let i=1;i<n-1;i+=3){
    const a=D[i-1],b=D[i],c=D[i+1];
    const tx=c.x-a.x,ty=c.y-a.y,tl=Math.hypot(tx,ty)||1;
    const cr=((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x));
    const kk=2*cr/(dist(a,b)*dist(b,c)*dist(a,c)||1);
    const nx=-ty/tl,ny=tx/tl,len=-kk*900;
    const tip={x:b.x+nx*len,y:b.y+ny*len};tips.push(tip);
    el('line',{x1:b.x,y1:b.y,x2:tip.x,y2:tip.y,stroke:'var(--accent)','stroke-width':.6,opacity:.6},gComb);
  }
  el('path',{d:polyD(tips),stroke:'var(--accent)','stroke-width':1,fill:'none',opacity:.8},gComb);
}
function render(){
  gGhost.innerHTML='';gComb.innerHTML='';let html='';
  drawGrid();
  for(const s of strokes){
    if(S.showRaw)el('path',{d:polyD(s.raw),stroke:'var(--ghost)','stroke-width':Math.max(1.5,S.width*.6),fill:'none','stroke-linecap':'round','stroke-linejoin':'round'},gGhost);
    if(!s.res)continue;
    html+=strokeMarkup(s,S.color);
    if(S.showComb)drawComb(s.res.pts);
  }
  gOut.innerHTML=html;
  if(S.texture==='melt'){gOut.setAttribute('filter','url(#goo)');const sg=gooSigma(),A=Math.max(40,sg*5);$('gooBlur').setAttribute('stdDeviation',sg.toFixed(2));$('gooMatrix').setAttribute('values',`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${A.toFixed(1)} ${(-A*.475+.5).toFixed(2)}`);}
  else if(S.texture==='pencil'){gOut.setAttribute('filter','url(#grain)');$('grainMatrix').setAttribute('values',grainValues());}
  else gOut.removeAttribute('filter');
  $('texCtl').classList.toggle('off',S.texture==='solid');
}

/* ---------- dokular ---------- */
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function noise(x,seed){const i=Math.floor(x),fr=x-i,u=fr*fr*(3-2*fr),a=hash(i+seed*57.3)*2-1,b=hash(i+1+seed*57.3)*2-1;return a+(b-a)*u;}
const sst=(e0,e1,x)=>{const t=Math.max(0,Math.min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t);};
const r1=v=>v.toFixed(1);
function frame(P,closed){
  const n=P.length,nx=[],ny=[],th=[],sl=[0];
  for(let i=1;i<n;i++)sl.push(sl[i-1]+dist(P[i-1],P[i]));
  for(let i=0;i<n;i++){
    const a=closed?P[(i-1+n)%n]:P[Math.max(0,i-1)],b=closed?P[(i+1)%n]:P[Math.min(n-1,i+1)];
    const tx=b.x-a.x,ty=b.y-a.y,l=Math.hypot(tx,ty)||1;
    nx.push(-ty/l);ny.push(tx/l);th.push(Math.atan2(ty,tx));
  }
  return{nx,ny,th,s:sl,L:sl[n-1]+(closed?dist(P[n-1],P[0]):0)};
}
function outline(P,F,wl,wr,closed){
  const L=[],R=[];
  for(let i=0;i<P.length;i++){
    L.push(r1(P[i].x+F.nx[i]*wl[i])+','+r1(P[i].y+F.ny[i]*wl[i]));
    R.push(r1(P[i].x-F.nx[i]*wr[i])+','+r1(P[i].y-F.ny[i]*wr[i]));
  }
  R.reverse();
  return closed?'M'+L.join('L')+'ZM'+R.join('L')+'Z':'M'+L.join('L')+'L'+R.join('L')+'Z';
}
const grainValues=()=>`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 4 ${(.3-2.6*S.tex/100).toFixed(2)}`;
const gooSigma=()=>.5+S.width*(.1+.22*S.tex/100);
function blobShapes(st){
  const P=st.res.pts,closed=st.res.closed,Wd=S.width,t=S.tex/100,seed=st.seed||1;
  const F=frame(P,closed),n=P.length,Lt=F.L,lam=Wd*4+60,E=Wd*3+24,w=[];
  for(let i=0;i<n;i++){
    const sw=closed?1:1+.55*t*((1-sst(0,E,F.s[i]))+(1-sst(0,E,Lt-F.s[i])));
    w.push(Math.max(.5,Wd/2*(1+.3*t*noise(F.s[i]/lam,seed))*sw));
  }
  const out=[{d:outline(P,F,w,w,closed)}];
  if(!closed){out.push({cx:P[0].x,cy:P[0].y,r:w[0]},{cx:P[n-1].x,cy:P[n-1].y,r:w[n-1]});}
  return out;
}
function boxBlur(a,w,h,r){
  const b=new Float32Array(a.length),iarr=1/(r+r+1);
  for(let y=0;y<h;y++){let o=y*w,acc=0;
    for(let x=-r;x<=r;x++)acc+=a[o+Math.min(w-1,Math.max(0,x))];
    for(let x=0;x<w;x++){b[o+x]=acc*iarr;acc+=a[o+Math.min(w-1,x+r+1)]-a[o+Math.max(0,x-r)];}}
  for(let x=0;x<w;x++){let acc=0;
    for(let y=-r;y<=r;y++)acc+=b[Math.min(h-1,Math.max(0,y))*w+x];
    for(let y=0;y<h;y++){a[y*w+x]=acc*iarr;acc+=b[Math.min(h-1,y+r+1)*w+x]-b[Math.max(0,y-r)*w+x];}}
  return a;
}
function meltExport(color,bx){
  if(!window.d3||!d3.contours)return null;
  const sc=Math.min(2,Math.sqrt(4e6/(bx.w*bx.h))),w=Math.ceil(bx.w*sc),h=Math.ceil(bx.h*sc);
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.scale(sc,sc);x.translate(-bx.x,-bx.y);x.fillStyle='#000';
  for(const s of strokes){if(!s.res)continue;
    for(const sh of blobShapes(s)){if(sh.d)x.fill(new Path2D(sh.d));else{x.beginPath();x.arc(sh.cx,sh.cy,sh.r,0,Math.PI*2);x.fill();}}}
  const img=x.getImageData(0,0,w,h).data,a=new Float32Array(w*h);
  for(let i=0;i<a.length;i++)a[i]=img[i*4+3]/255;
  const sig=gooSigma()*sc,r=Math.max(1,Math.round((Math.sqrt(12*sig*sig/3+1)-1)/2));
  for(let k=0;k<3;k++)boxBlur(a,w,h,r);
  const cs=d3.contours().size([w,h]).thresholds([.475])(Array.from(a));
  const gp=d3.geoPath(d3.geoIdentity().scale(1/sc).translate([bx.x,bx.y]));
  if(gp.digits)gp.digits(1);
  const d=gp(cs[0]);
  return d?`<path d="${d}" fill="${color}" fill-rule="evenodd"/>`:'';
}
function strokeMarkup(st,color){
  const P=st.res.pts,closed=st.res.closed,Wd=S.width,t=S.tex/100,seed=st.seed||1;
  if(S.texture==='solid')return `<path d="${curvePath(P,closed)}" fill="none" stroke="${color}" stroke-width="${Wd}" stroke-linecap="butt" stroke-linejoin="round"/>`;
  const F=frame(P,closed),n=P.length,Lt=F.L;
  const Tl=Math.min(Lt*.22,Wd*5+30);
  const tp=i=>closed?1:sst(0,Tl,F.s[i])*sst(0,Tl,Lt-F.s[i]);
  const fill=d=>`<path d="${d}" fill="${color}"/>`;
  if(S.texture==='calligraphy'){
    const base=1-t*.9,nib=Math.PI*.23,w=[];
    for(let i=0;i<n;i++){const e=closed?1:.15+.85*tp(i);w.push(Math.max(.3,Wd*(base+(1-base)*Math.abs(Math.sin(F.th[i]-nib)))*e/2));}
    return fill(outline(P,F,w,w,closed));
  }
  if(S.texture==='pencil'){const w=P.map(()=>Wd/2);return fill(outline(P,F,w,w,closed));}
  if(S.texture==='melt'){
    return `<g fill="${color}">`+blobShapes(st).map(sh=>sh.d?`<path d="${sh.d}"/>`:`<circle cx="${r1(sh.cx)}" cy="${r1(sh.cy)}" r="${r1(sh.r)}"/>`).join('')+'</g>';
  }
  if(S.texture==='rough'){
    const A=t*(Wd*.32+1.4),l1=Wd*.7+5,l2=Wd*.18+1.6,wl=[],wr=[];
    for(let i=0;i<n;i++){
      const x=F.s[i];
      wl.push(Math.max(.2,Wd/2+A*(.7*noise(x/l1,seed)+.3*noise(x/l2,seed+7))));
      wr.push(Math.max(.2,Wd/2+A*(.7*noise(x/l1,seed+3)+.3*noise(x/l2,seed+11))));
    }
    return fill(outline(P,F,wl,wr,closed));
  }
  if(S.texture==='dots'){
    const D=Math.max(2,Wd*(1+t*2.2)),out=[];let j=0;
    for(let d=0;d<=F.s[n-1]+.01;d+=D){
      while(j<n-2&&F.s[j+1]<d)j++;
      const fr=(d-F.s[j])/((F.s[j+1]-F.s[j])||1),x=P[j].x+(P[j+1].x-P[j].x)*fr,y=P[j].y+(P[j+1].y-P[j].y)*fr;
      out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(Math.max(.5,Wd/2))}"/>`);
    }
    return `<g fill="${color}">${out.join('')}</g>`;
  }
  return fill(outline(P,F,P.map(()=>Wd/2),P.map(()=>Wd/2),closed));
}

function undo(){
  const last=strokes[strokes.length-1];if(!last)return;
  strokes.pop();render();
}
/* dışa aktarma kutusu: içeriğe göre, hiçbir şey kırpılmaz */
function exportBox(){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const s of strokes){if(!s.res)continue;for(const p of s.res.pts){if(p.x<x0)x0=p.x;if(p.y<y0)y0=p.y;if(p.x>x1)x1=p.x;if(p.y>y1)y1=p.y;}}
  if(x0>x1)return{x:0,y:0,w:Math.round(W),h:Math.round(H)};
  const m=S.width*1.3+(S.texture==='melt'?gooSigma()*3:0)+(S.texture==='rough'?S.width*.6:0)+32;
  const x=Math.floor(x0-m),y=Math.floor(y0-m);
  return{x,y,w:Math.ceil(x1+m)-x,h:Math.ceil(y1+m)-y};
}
function svgCode(ink,bg){
  ink=ink||'#000000';
  const b=exportBox(),liv=strokes.filter(s=>s.res);
  let body='';
  if(S.texture==='pencil'){
    body=`  <defs><filter id="grain" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="${grainValues()}" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs>\n  <g filter="url(#grain)">`+liv.map(s=>strokeMarkup(s,ink)).join('')+'</g>';
  }else if(S.texture==='melt'){
    const m=meltExport(ink,b);
    body=m?'  '+m:`  <defs><filter id="goo" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${gooSigma().toFixed(2)}"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${Math.max(40,gooSigma()*5).toFixed(1)} ${(-Math.max(40,gooSigma()*5)*.475+.5).toFixed(2)}"/></filter></defs>\n  <g filter="url(#goo)">`+liv.map(s=>strokeMarkup(s,ink)).join('')+'</g>';
  }else body=liv.map(s=>'  '+strokeMarkup(s,ink)).join('\n');
  const bgRect=bg?`  <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${bg}"/>\n`:'';
  return{code:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${b.w}" height="${b.h}">\n${bgRect}${body}\n</svg>`,box:b};
}
function svgToImage(code){
  return new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(code);});
}
const hasInk=()=>strokes.some(s=>s.res);

/* ---------- giriş ---------- */
function pos(e){const m=svg.getScreenCTM();if(!m){const r=svg.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return{x:q.x,y:q.y};}
let livePath=null,activeId=null;
function finish(e){
  if(!live||(e&&e.pointerId!==activeId))return;
  activeId=null;
  if(live.length>2){const s={raw:live,seed:Math.random()*1000};s.res=processStroke(live);strokes.push(s);}
  live=null;gLive.innerHTML='';render();
}
function setView(x,y,w,h,dw,dh){
  const vb=x.toFixed(2)+' '+y.toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2);
  if(svg.getAttribute('viewBox')!==vb)svg.setAttribute('viewBox',vb);
  if(W!==dw||H!==dh){W=dw;H=dh;render();}
}
/* çizgileri raster katmana çevir (belge koordinatında) */
function commit(){
  if(!hasInk()){return null;}
  const{code,box}=svgCode(S.color);
  const done=svgToImage(code).then(img=>{
    const sc=Math.min(2,4096/Math.max(box.w,box.h)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(box.w*sc));c.height=Math.max(1,Math.round(box.h*sc));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);c._name='Çizim';
    const L=Doc.makeImage(c,{name:'Çizim',x:box.x+box.w/2,y:box.y+box.h/2,w:box.w,h:box.h});
    Doc.layers.push(L);Doc.commit();Editor.layersChanged();
    return L;
  });
  strokes=[];render();
  return done;
}
window.Pen={
  init(){
    svg=$('cv');gGrid=$('gGrid');gGhost=$('gGhost');gComb=$('gComb');gOut=$('gOut');gLive=$('gLive');
    ['smooth','golden','width','tex','showRaw','showComb','showGrid'].forEach(k=>{
      const e=$(k),out=$(k+'Out');
      const upd=()=>{S[k]=e.type==='checkbox'?e.checked:parseFloat(e.value);if(out){out.textContent=fmt(S[k]);const t=(S[k]-e.min)/(e.max-e.min);out.style.left=`calc(${t*100}% + ${5-t*10}px)`;}};
      upd();
      e.addEventListener('input',()=>{upd();if(shapeKeys.includes(k))dirty=true;schedule();});
    });
    document.querySelectorAll('input[name=texture]').forEach(r=>r.addEventListener('change',()=>{S.texture=r.value;schedule();}));
    svg.addEventListener('pointerdown',e=>{
      if(e.button!==0&&e.pointerType==='mouse')return;
      if(Editor.panning())return;
      e.stopPropagation();
      if(live)return;
      activeId=e.pointerId;
      try{svg.setPointerCapture(e.pointerId);}catch(_){}
      live=[pos(e)];
      livePath=el('path',{stroke:'var(--live)','stroke-width':Math.max(1.5,S.width*.6),fill:'none','stroke-linecap':'round','stroke-linejoin':'round'},gLive);
      render();
    });
    svg.addEventListener('pointermove',e=>{
      if(!live||e.pointerId!==activeId)return;
      let evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];if(!evs.length)evs=[e];
      for(const ev of evs)live.push(pos(ev));
      livePath.setAttribute('d',polyD(live));
    });
    svg.addEventListener('pointerup',finish);
    svg.addEventListener('pointercancel',finish);
    $('undo').addEventListener('click',undo);
    $('clear').addEventListener('click',()=>{strokes=[];render();});
    document.querySelectorAll('.dlSvg').forEach(b=>b.addEventListener('click',()=>{
      if(!hasInk())return App.toast('Önce bir şey çiz');
      App.download(App.stamp('poster-cizim')+'.svg',new Blob([svgCode('#000000').code],{type:'image/svg+xml'}));
    }));
    document.querySelectorAll('.dlPng').forEach(b=>b.addEventListener('click',()=>{
      if(!hasInk())return App.toast('Önce bir şey çiz');
      const{code,box}=svgCode('#000000');
      svgToImage(code).then(img=>{
        const sc=2,c=document.createElement('canvas');c.width=Math.round(box.w*sc);c.height=Math.round(box.h*sc);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        c.toBlob(bl=>bl&&App.download(App.stamp('poster-cizim')+'.png',bl),'image/png');
      });
    }));
    $('penCommit').addEventListener('click',()=>{const r=commit();if(r)r.then(L=>{Editor.setTool('select');Editor.select(L.id);App.toast('Çizim katmana dönüştü');});else App.toast('Önce bir şey çiz');});
    const pc=$('penColor');pc.value=S.color;
    pc.addEventListener('input',()=>{S.color=pc.value;render();});
    const row=$('penColorRow');
    ['#F2F2F2','#0A0A0A','#FF4D00','#2B59FF','#FF2E63','#FFE500'].forEach(c=>{const b=document.createElement('button');b.type='button';b.className='chip';b.style.background=c;b.addEventListener('click',()=>{S.color=c;pc.value=c;render();});row.appendChild(b);});
  },
  setView,commit,render,undo,
  hasInk,
  clear(){strokes=[];render();}
};
})();
