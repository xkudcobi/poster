/* POSTER — editör: tuval görünümü, doğrudan düzenleme (seç/taşı/boyutlandır/döndür),
   akıllı hizalama kılavuzları, yerinde metin düzenleme, katmanlar ve özellikler paneli. */
(function(){
const $=id=>document.getElementById(id);
const E={tool:'select',sel:null,mode:null,zoom:1,px:0,py:0,spaceDown:false,letter:null};
let stage,cv,ctx,off,offx,rq=false,guides=[],hoverId=null,drag=null,editing=null,clip=null,dpr=1,lastPtr=null;
let props,syncers=[],layersDirty=true,fitted=false,lastVer=-1;
const HS=8,ROT_OFF=28,SNAP=6;
const TAU=Math.PI*2;

/* ---------- koordinatlar ---------- */
const toScreen=(x,y)=>({x:E.px+x*E.zoom,y:E.py+y*E.zoom});
const toDoc=(x,y)=>({x:(x-E.px)/E.zoom,y:(y-E.py)/E.zoom});
function evPos(e){const r=stage.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
function toLocal(L,p){const dx=p.x-L.x,dy=p.y-L.y,c=Math.cos(L.rot),s=Math.sin(L.rot);return{x:dx*c+dy*s,y:-dx*s+dy*c};}
function fromLocal(L,q){const c=Math.cos(L.rot),s=Math.sin(L.rot);return{x:L.x+q.x*c-q.y*s,y:L.y+q.x*s+q.y*c};}
function corners(L){return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>fromLocal(L,{x:a*L.w/2,y:b*L.h/2}));}
function aabb(L){const c=corners(L);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of c){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}return{x0,y0,x1,y1,cx:(x0+x1)/2,cy:(y0+y1)/2};}
const sel=()=>E.sel?Doc.find(E.sel):null;

/* ---------- görünüm ---------- */
function fit(){
  const r=stage.getBoundingClientRect();if(!r.width)return;
  const pad=r.width<700?20:56;
  E.zoom=Math.min((r.width-2*pad)/Doc.w,(r.height-2*pad)/Doc.h);
  E.px=(r.width-Doc.w*E.zoom)/2;E.py=(r.height-Doc.h*E.zoom)/2;
  fitted=true;viewChanged();
}
function setZoom(z,cx,cy){
  const r=stage.getBoundingClientRect();
  if(cx===undefined){cx=r.width/2;cy=r.height/2;}
  z=Math.max(.02,Math.min(32,z));
  const d=toDoc(cx,cy);E.zoom=z;E.px=cx-d.x*z;E.py=cy-d.y*z;viewChanged();
}
function viewChanged(){$('tZoom').textContent=Math.round(E.zoom*100)+'%';if(editing)placeEditor();request();}

/* ---------- çizim ---------- */
function request(){if(rq)return;rq=true;requestAnimationFrame(()=>{rq=false;render();});}
let checkerPat=null;
function checker(c){
  if(!checkerPat){const t=document.createElement('canvas');t.width=t.height=16;const x=t.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,16,16);x.fillStyle='#d9d9d9';x.fillRect(0,0,8,8);x.fillRect(8,8,8,8);checkerPat=c.createPattern(t,'repeat');}
  return checkerPat;
}
function render(){
  const r=stage.getBoundingClientRect();if(!r.width)return;
  if(!fitted)fit();
  dpr=Math.min(2,window.devicePixelRatio||1);
  const W=Math.round(r.width*dpr),H=Math.round(r.height*dpr);
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const m=E.mode||{};
  const d0=toScreen(0,0),d1=toScreen(Doc.w,Doc.h);
  /* belge gölgesi */
  ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=40;ctx.shadowOffsetY=14;ctx.fillStyle='#000';ctx.fillRect(d0.x,d0.y,d1.x-d0.x,d1.y-d0.y);ctx.restore();
  const under=m.under?m.under():null;
  const transparent=Doc.transparent||under==='checker';
  if(transparent){ctx.fillStyle=checker(ctx);ctx.fillRect(d0.x,d0.y,d1.x-d0.x,d1.y-d0.y);}
  const vx0=Math.max(0,Math.floor(d0.x)),vy0=Math.max(0,Math.floor(d0.y)),vx1=Math.min(r.width,Math.ceil(d1.x)),vy1=Math.min(r.height,Math.ceil(d1.y));
  if(vx1>vx0&&vy1>vy0){
    const ow=Math.round((vx1-vx0)*dpr),oh=Math.round((vy1-vy0)*dpr);
    if(off.width!==ow||off.height!==oh){off.width=ow;off.height=oh;}
    const s=E.zoom*dpr,o=toDoc(vx0,vy0);
    const bgFill=under==='black'?'#000':under==='white'?'#fff':undefined;
    const time=(window.Motion&&Motion.has())?Motion.time:null;
    Doc.render(offx,s,o.x,o.y,ow,oh,{transparent,bgFill,hide:editing&&editing.id,override:m.override,only:m.only?m.only():null,time});
    ctx.drawImage(off,vx0,vy0,vx1-vx0,vy1-vy0);
  }
  ctx.strokeStyle='rgba(127,127,127,.25)';ctx.lineWidth=1;ctx.strokeRect(Math.round(d0.x)+.5,Math.round(d0.y)+.5,Math.round(d1.x-d0.x)-1,Math.round(d1.y-d0.y)-1);
  if(E.tool==='pen')Pen.setView(-E.px/E.zoom,-E.py/E.zoom,r.width/E.zoom,r.height/E.zoom,Doc.w,Doc.h);
  drawOverlay();
  if(m.overlay)m.overlay(ctx,api);
  if(layersDirty||Doc.version!==lastVer){lastVer=Doc.version;renderLayers();}
}
function strokePoly(pts,color,w,dash){
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  ctx.setLineDash(dash||[]);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
}
function css(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim();}
/* çıktı güvenli alanı: kılavuzlar yalnızca ekranda, dışa aktarmada yok */
function drawSafe(){
  if(!Doc.safe||!window.Out)return;
  const r=Out.safeRect(),d0=toScreen(0,0),d1=toScreen(Doc.w,Doc.h);
  const a=toScreen(r.x0,r.y0),b=toScreen(r.x1,r.y1);
  ctx.save();
  ctx.fillStyle='rgba(255,45,155,.07)';
  ctx.fillRect(d0.x,d0.y,d1.x-d0.x,a.y-d0.y);
  ctx.fillRect(d0.x,b.y,d1.x-d0.x,d1.y-b.y);
  ctx.fillRect(d0.x,a.y,a.x-d0.x,b.y-a.y);
  ctx.fillRect(b.x,a.y,d1.x-b.x,b.y-a.y);
  ctx.strokeStyle=css('--guide');ctx.lineWidth=1;ctx.setLineDash([5,4]);
  ctx.strokeRect(Math.round(a.x)+.5,Math.round(a.y)+.5,Math.round(b.x-a.x),Math.round(b.y-a.y));
  ctx.setLineDash([]);ctx.restore();
}
/* harf kapsamı: her harfin kutusu, seçili olan vurgulu */
function drawLetters(L){
  if(!window.Glyph)return;
  const acc=css('--accent');
  let bs;try{bs=Glyph.boxes(L,Glyph.liveWarp(L));}catch(_){return;}
  for(const b of bs){
    const c=fromLocal(L,{x:b.cx,y:b.cy+b.oy}),p=toScreen(c.x,c.y);
    const w=b.w*E.zoom,hh=b.h*E.zoom,on=E.letter&&E.letter.i===b.i;
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(L.rot+b.rot);
    ctx.strokeStyle=on?acc:'rgba(140,140,140,.6)';ctx.lineWidth=on?2:1;
    if(!on)ctx.setLineDash([3,2]);
    ctx.strokeRect(-w/2,-hh/2,w,hh);
    ctx.setLineDash([]);
    if(on){ctx.fillStyle=acc;const r=3;[[-w/2,-hh/2],[w/2,-hh/2],[w/2,hh/2],[-w/2,hh/2]].forEach(function(q){ctx.fillRect(q[0]-r,q[1]-r,r*2,r*2);});}
    ctx.restore();
  }
}
function drawOverlay(){
  const selC=css('--sel'),gC=css('--guide');
  drawSafe();
  if(hoverId&&hoverId!==E.sel&&!drag&&!(E.mode&&E.mode.noHover)){
    const L=Doc.find(hoverId);if(L&&L.visible)strokePoly(corners(L).map(p=>toScreen(p.x,p.y)),selC,1);
  }
  const L=sel();
  if(L&&L.visible&&!editing&&!(E.mode&&E.mode.noBox)){
    const pts=corners(L).map(p=>toScreen(p.x,p.y));
    strokePoly(pts,selC,1.25);
    const hs=handles(L);
    for(const h of hs){
      ctx.beginPath();
      if(h.id==='rot'){
        const t=hs.find(q=>q.id==='n')||{x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2};
        ctx.moveTo(t.x,t.y);ctx.lineTo(h.x,h.y);ctx.strokeStyle=selC;ctx.lineWidth=1;ctx.stroke();
        ctx.beginPath();ctx.arc(h.x,h.y,5.5,0,TAU);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle=selC;ctx.lineWidth=1.5;ctx.stroke();
      }else{
        ctx.save();ctx.translate(h.x,h.y);ctx.rotate(L.rot);
        const side=h.id.length===1,w=side?(h.id==='n'||h.id==='s'?16:5):HS,hh=side?(h.id==='n'||h.id==='s'?5:16):HS;
        ctx.fillStyle='#fff';ctx.fillRect(-w/2,-hh/2,w,hh);ctx.strokeStyle=selC;ctx.lineWidth=1.25;ctx.strokeRect(-w/2,-hh/2,w,hh);
        ctx.restore();
      }
    }
    if(drag&&(drag.type==='resize'||drag.type==='rotate')){
      const txt=drag.type==='rotate'?Math.round(((L.rot*180/Math.PI)%360+360)%360)+'°':Math.round(L.w)+' × '+Math.round(L.h);
      const b=pts.reduce((a,p)=>p.y>a.y?p:a,pts[0]);
      label(txt,b.x,b.y+22,selC);
    }
  }
  if(E.letter){
    const T=Doc.find(E.letter.id);
    if(T&&T.type==='text'&&T.visible)drawLetters(T);else E.letter=null;
  }
  if(guides.length){
    ctx.strokeStyle=gC;ctx.lineWidth=1;ctx.setLineDash([4,3]);
    for(const g of guides){
      ctx.beginPath();
      if(g.x!==undefined){const p=toScreen(g.x,0);ctx.moveTo(Math.round(p.x)+.5,toScreen(0,g.a).y);ctx.lineTo(Math.round(p.x)+.5,toScreen(0,g.b).y);}
      else{const p=toScreen(0,g.y);ctx.moveTo(toScreen(g.a,0).x,Math.round(p.y)+.5);ctx.lineTo(toScreen(g.b,0).x,Math.round(p.y)+.5);}
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}
function label(txt,x,y,bg){
  ctx.font='500 11px "IBM Plex Mono", monospace';const w=ctx.measureText(txt).width+12;
  ctx.fillStyle=bg;ctx.fillRect(x-w/2,y-10,w,20);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(txt,x,y+.5);
}

/* ---------- tutamaçlar ---------- */
function handleSet(L){
  if(E.mode&&E.mode.handles)return E.mode.handles(L);
  if(L.locked)return[];
  if(L.type==='text')return['nw','ne','se','sw','e','w','rot'];
  return['nw','n','ne','e','se','s','sw','w','rot'];
}
const HDIR={nw:[-1,-1],n:[0,-1],ne:[1,-1],e:[1,0],se:[1,1],s:[0,1],sw:[-1,1],w:[-1,0]};
function handles(L){
  const set=handleSet(L),out=[],sw=L.w*E.zoom,sh=L.h*E.zoom;
  for(const id of set){
    if(id==='rot'){
      const t=fromLocal(L,{x:0,y:-L.h/2}),p=toScreen(t.x,t.y);
      out.push({id,x:p.x+Math.sin(L.rot)*ROT_OFF,y:p.y-Math.cos(L.rot)*ROT_OFF});continue;
    }
    const[a,b]=HDIR[id];
    if(id.length===1&&((a&&sh<28)||(b&&sw<28)))continue;
    const q=fromLocal(L,{x:a*L.w/2,y:b*L.h/2}),p=toScreen(q.x,q.y);
    out.push({id,x:p.x,y:p.y,a,b});
  }
  return out;
}
function handleAt(L,p){
  let best=null,bd=1e9;
  for(const h of handles(L)){const d=Math.hypot(h.x-p.x,h.y-p.y);if(d<(h.id==='rot'?10:9)&&d<bd){bd=d;best=h;}}
  return best;
}
function cursorFor(h,L){
  if(h.id==='rot')return'grab';
  const ang=Math.atan2(h.b,h.a)+L.rot,k=((Math.round(ang/(Math.PI/4))%4)+4)%4;
  return['ew-resize','nwse-resize','ns-resize','nesw-resize'][k];
}

/* ---------- isabet testi ---------- */
const alphaProbe=document.createElement('canvas');alphaProbe.width=alphaProbe.height=1;
const apx=alphaProbe.getContext('2d',{willReadFrequently:true});
function hitLayer(L,p){
  if(!L.visible)return false;
  const q=toLocal(L,p),pad=4/E.zoom;
  if(Math.abs(q.x)>L.w/2+pad||Math.abs(q.y)>L.h/2+pad)return false;
  if(L.type==='image'&&L.cut){
    const c=L.cut;let u=(q.x/L.w+.5)*c.width,v=(q.y/L.h+.5)*c.height;
    if(L.flipX)u=c.width-u;if(L.flipY)v=c.height-v;
    apx.clearRect(0,0,1,1);apx.drawImage(c,Math.floor(u)-3,Math.floor(v)-3,7,7,0,0,1,1);
    return apx.getImageData(0,0,1,1).data[3]>8;
  }
  return true;
}
function hitTest(p){
  for(let i=Doc.layers.length-1;i>=0;i--){const L=Doc.layers[i];if(L.locked)continue;if(hitLayer(L,p))return L;}
  return null;
}

/* ---------- hizalama ---------- */
function snapMove(L,nx,ny,off){
  guides=[];if(off)return{x:nx,y:ny};
  const t=SNAP/E.zoom,b=aabb(Object.assign({},L,{x:nx,y:ny})),hw=(b.x1-b.x0)/2,hh=(b.y1-b.y0)/2;
  const xs=[{v:0},{v:Doc.w/2},{v:Doc.w}],ys=[{v:0},{v:Doc.h/2},{v:Doc.h}];
  for(const o of Doc.layers){if(o.id===L.id||!o.visible)continue;const a=aabb(o);xs.push({v:a.x0,o:a},{v:a.cx,o:a},{v:a.x1,o:a});ys.push({v:a.y0,o:a},{v:a.cy,o:a},{v:a.y1,o:a});}
  let bx=null,by=null;
  for(const e of[-hw,0,hw])for(const c of xs){const d=c.v-(nx+e);if(Math.abs(d)<t&&(!bx||Math.abs(d)<Math.abs(bx.d)))bx={d,v:c.v,o:c.o};}
  for(const e of[-hh,0,hh])for(const c of ys){const d=c.v-(ny+e);if(Math.abs(d)<t&&(!by||Math.abs(d)<Math.abs(by.d)))by={d,v:c.v,o:c.o};}
  if(bx){nx+=bx.d;const y0=Math.min(ny-hh,bx.o?bx.o.y0:0),y1=Math.max(ny+hh,bx.o?bx.o.y1:Doc.h);guides.push({x:bx.v,a:Math.min(y0,0),b:Math.max(y1,Doc.h)});}
  if(by){ny+=by.d;const x0=Math.min(nx-hw,by.o?by.o.x0:0),x1=Math.max(nx+hw,by.o?by.o.x1:Doc.w);guides.push({y:by.v,a:Math.min(x0,0),b:Math.max(x1,Doc.w)});}
  return{x:nx,y:ny};
}

/* ---------- boyutlandırma ---------- */
function doResize(e,dp){
  const L=drag.L,o=drag.o,h=drag.h,a=h.a,b=h.b;
  const q=toLocal(o,dp); /* özgün çerçevede */
  const fromC=e.altKey,isCorner=a&&b;
  let prop=isCorner&&(L.type==='image'||L.type==='text')?!e.shiftKey:e.shiftKey;
  if(L.type==='text'&&!isCorner)prop=false;
  if(E.mode&&E.mode.freeResize)prop=e.shiftKey||(E.mode.lockRatio&&E.mode.lockRatio());
  const min=4;
  let w=o.w,hh=o.h;
  if(fromC){if(a)w=Math.max(min,2*Math.abs(q.x));if(b)hh=Math.max(min,2*Math.abs(q.y));}
  else{if(a)w=Math.max(min,q.x*a+o.w/2);if(b)hh=Math.max(min,q.y*b+o.h/2);}
  if(prop){
    let k;
    if(isCorner){
      const ax=-a*o.w/2,ay=-b*o.h/2,hx=a*o.w/2,hy=b*o.h/2;
      const vx=hx-ax,vy=hy-ay;
      k=fromC?Math.hypot(q.x,q.y)/Math.hypot(o.w/2,o.h/2):((q.x-ax)*vx+(q.y-ay)*vy)/(vx*vx+vy*vy);
    }else k=a?w/o.w:hh/o.h;
    k=Math.max(min/Math.min(o.w,o.h),k);w=o.w*k;hh=o.h*k;
  }
  if(E.mode&&E.mode.clampSize){const c=E.mode.clampSize(L,w,hh);w=c[0];hh=c[1];}
  /* yeni merkez */
  let cx=0,cy=0;
  if(!fromC){if(a)cx=-a*o.w/2+a*w/2;else if(prop)cx=0;if(b)cy=-b*o.h/2+b*hh/2;}
  const c=fromLocal(o,{x:cx,y:cy});
  if(L.type==='text'){
    if(isCorner){const k=w/o.w;L.size=Math.max(2,o.size*k);if(!o.autoW)L.boxW=o.boxW*k;}
    else{L.autoW=false;L.boxW=w;}
    Doc.syncText(L,true);
    /* metin yüksekliği yerleşimden gelir: sabit köşeye/üst kenara göre yeniden konumla */
    let nx=0,ny=0;
    if(!fromC){nx=-a*o.w/2+a*L.w/2;const bb=b||1;ny=-bb*o.h/2+bb*L.h/2;}
    const cc=fromLocal(o,{x:nx,y:ny});L.x=cc.x;L.y=cc.y;
  }else{L.w=w;L.h=hh;L.x=c.x;L.y=c.y;}
  if(E.mode&&E.mode.afterResize)E.mode.afterResize(L);
}

/* ---------- işaretçi ---------- */
function onDown(e){
  if(e.target===$('textEdit'))return;
  if(editing){endEdit();}
  const p=evPos(e),dp=toDoc(p.x,p.y);lastPtr=p;
  if(e.button===1||(e.button===0&&(E.spaceDown||E.tool==='hand'||(E.mode&&E.mode.pan&&E.mode.pan()))&&!(E.mode&&E.mode.wantsPointer&&E.mode.wantsPointer(dp)&&!E.spaceDown))){
    e.preventDefault();drag={type:'pan',sx:e.clientX,sy:e.clientY,px:E.px,py:E.py};stage.classList.add('down');stage.setPointerCapture(e.pointerId);return;
  }
  if(e.button!==0)return;
  if(E.tool==='pen')return;
  if(E.mode&&E.mode.down&&E.mode.down(e,p,dp,api)){drag={type:'mode'};stage.setPointerCapture(e.pointerId);return;}
  const L=sel();
  if(L&&L.visible){
    const h=handleAt(L,p);
    if(h){
      e.preventDefault();stage.setPointerCapture(e.pointerId);
      if(h.id==='rot'){const c=toScreen(L.x,L.y);drag={type:'rotate',L,a0:Math.atan2(p.y-c.y,p.x-c.x),r0:L.rot,moved:false};}
      else drag={type:'resize',L,h,o:Object.assign({},L),moved:false};
      return;
    }
  }
  if(E.mode&&E.mode.lockSelection){
    const M=sel();if(M&&hitLayer(M,dp)&&!M.locked){drag={type:'move',L:M,sx:dp.x,sy:dp.y,x0:M.x,y0:M.y,moved:false};stage.setPointerCapture(e.pointerId);}
    return;
  }
  /* harf kapsamı: tuvalde tek harfi seç ve sürükle */
  if(E.letter){
    const T=Doc.find(E.letter.id);
    if(T&&T.type==='text'&&!T.locked){
      const b=Glyph.hit(T,toLocal(T,dp),Glyph.liveWarp(T));
      if(b){
        e.preventDefault();stage.setPointerCapture(e.pointerId);
        E.letter.i=b.i;
        const g=Glyph.slot(T,b.i);
        drag={type:'letter',L:T,i:b.i,q:toLocal(T,dp),g0:{dx:g.dx||0,dy:g.dy||0},moved:false};
        buildProps();request();return;
      }
      if(!hitLayer(T,dp)){E.letter=null;buildProps();request();}
    }else E.letter=null;
  }
  if(E.tool==='text'){
    const T=Doc.makeText({text:'',size:Math.round(Math.min(Doc.w,Doc.h)*.08),font:'Inter',weight:'900',color:Doc.pal[1],name:'Metin'});
    T.x=dp.x+T.w/2;T.y=dp.y;Doc.layers.push(T);select(T.id);setTool('select');
    requestAnimationFrame(()=>startEdit(T,true));e.preventDefault();return;
  }
  const hit=hitTest(dp);
  if(hit){
    let M=hit;
    if(e.altKey){M=duplicate(hit,true);}
    select(M.id);
    drag={type:'move',L:M,sx:dp.x,sy:dp.y,x0:M.x,y0:M.y,moved:false,dup:e.altKey};
    stage.setPointerCapture(e.pointerId);
  }else{
    select(null);
  }
}
function onMove(e){
  const p=evPos(e),dp=toDoc(p.x,p.y);lastPtr=p;
  if(!drag){
    if(E.mode&&E.mode.hover){const c=E.mode.hover(p,dp,api);if(c!==undefined){stage.style.cursor=c;request();return;}}
    let cur='';
    const L=sel();
    if(L&&!editing&&E.tool!=='pen'){const h=handleAt(L,p);if(h)cur=cursorFor(h,L);}
    if(!cur&&E.tool==='select'&&!E.spaceDown&&!(E.mode&&E.mode.lockSelection)){
      const hit=hitTest(dp);const id=hit?hit.id:null;
      if(id!==hoverId){hoverId=id;request();}
      if(hit)cur='move';
    }else if(hoverId){hoverId=null;request();}
    if(E.mode&&E.mode.lockSelection&&!cur){const M=sel();if(M&&hitLayer(M,dp))cur='move';}
    stage.style.cursor=cur;
    return;
  }
  if(drag.type==='pan'){E.px=drag.px+e.clientX-drag.sx;E.py=drag.py+e.clientY-drag.sy;viewChanged();return;}
  if(drag.type==='mode'){E.mode&&E.mode.move&&E.mode.move(e,p,dp,api);return;}
  if(drag.type==='letter'){
    drag.moved=true;
    const q=toLocal(drag.L,dp),g=Glyph.slot(drag.L,drag.i);
    let dx=q.x-drag.q.x,dy=q.y-drag.q.y;
    if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    g.dx=drag.g0.dx+dx;g.dy=drag.g0.dy+dy;
    request();syncProps();return;
  }
  const L=drag.L;drag.moved=true;
  if(drag.type==='move'){
    let dx=dp.x-drag.sx,dy=dp.y-drag.sy;
    if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    const s=snapMove(L,drag.x0+dx,drag.y0+dy,e.ctrlKey||e.metaKey);
    L.x=s.x;L.y=s.y;
  }else if(drag.type==='resize'){doResize(e,dp);}
  else if(drag.type==='rotate'){
    const c=toScreen(L.x,L.y);let r=drag.r0+Math.atan2(p.y-c.y,p.x-c.x)-drag.a0;
    if(e.shiftKey)r=Math.round(r/(Math.PI/12))*(Math.PI/12);
    else{const q=Math.round(r/(Math.PI/2))*(Math.PI/2);if(Math.abs(r-q)<.05)r=q;}
    L.rot=r;
  }
  request();syncProps();
}
function onUp(e){
  if(!drag)return;
  const d=drag;drag=null;guides=[];stage.classList.remove('down');
  try{stage.releasePointerCapture(e.pointerId);}catch(_){}
  if(d.type==='mode'){E.mode&&E.mode.up&&E.mode.up(e,api);return;}
  if(d.type==='pan')return;
  if(d.moved||d.dup){Doc.commit();layersDirty=true;}
  if(E.mode&&E.mode.afterTransform)E.mode.afterTransform(d.L);
  request();syncProps();
}

/* ---------- yerinde metin düzenleme ---------- */
function startEdit(L,fresh){
  if(!L||L.type!=='text'||L.locked)return;
  if(E.mode)return;
  editing={id:L.id,L,before:L.text,fresh};
  const ta=$('textEdit');ta.hidden=false;ta.value=L.text;
  placeEditor();ta.focus();
  if(!fresh)ta.select();
  request();
}
function placeEditor(){
  if(!editing)return;
  const L=editing.L,ta=$('textEdit'),z=E.zoom,p=toScreen(L.x,L.y);
  const fs=L.size*z,lay=Doc.layoutText(L);
  ta.style.font=Doc.fontStr(L,fs);
  ta.style.lineHeight=(L.size*L.lead*z)+'px';
  ta.style.letterSpacing=(L.track*fs)+'px';
  ta.style.textAlign=L.align;
  ta.style.textTransform=L.upper?'uppercase':'none';
  ta.style.whiteSpace=L.autoW?'pre':'pre-wrap';
  /* dikey dolgu: sıkı satır aralığında aksanlar (Ö, Ü, Ç) kırpılmasın */
  const pad=L.size*.4*z;ta.style.padding=pad+'px 0';
  const w=(L.autoW?lay.w+L.size*.6:L.w)*z,h=Math.max(lay.lh,L.h)*z+2*pad;
  ta.style.width=w+'px';ta.style.height=h+'px';
  /* otomatik genişlikte, hizalamaya göre ekstra boşluk tarafı */
  const extra=L.autoW?(L.size*.6*z):0,shift=L.align==='left'?extra/2:L.align==='right'?-extra/2:0;
  ta.style.left=(p.x-w/2+shift*Math.cos(L.rot))+'px';ta.style.top=(p.y-h/2+shift*Math.sin(L.rot))+'px';
  ta.style.transform=`rotate(${L.rot}rad)`;
  ta.style.color=L.color;
  ta.style.webkitTextStroke=L.style==='outline'?`${Math.max(.5,fs*L.strokeW/100)}px ${L.color}`:'';
  if(L.style==='outline')ta.style.color='transparent';
}
function endEdit(){
  if(!editing)return;
  const ed=editing,L=ed.L,ta=$('textEdit');editing=null;ta.hidden=true;ta.blur();
  if(!L.text.trim()){Doc.layers=Doc.layers.filter(l=>l.id!==L.id);if(E.sel===L.id)E.sel=null;buildProps();Doc.commit();}
  else if(L.text!==ed.before||ed.fresh){if(!L.tpl||ed.fresh)L.name=Doc.nameFromText(L.text);Doc.commit();}
  layersDirty=true;request();syncProps();
}

/* ---------- katman işlemleri ---------- */
function select(id){
  if(E.sel===id)return;
  if(E.letter&&E.letter.id!==id)E.letter=null;
  E.sel=id;layersDirty=true;
  if(!E.mode)buildProps();
  updateRail();request();
}
function add(L,opts){
  Doc.layers.push(L);select(L.id);Doc.commit();layersDirty=true;request();
  if(opts&&opts.edit)requestAnimationFrame(()=>startEdit(L,true));
  return L;
}
function remove(L){
  if(!L)return;
  Doc.layers=Doc.layers.filter(l=>l.id!==L.id);if(E.sel===L.id)E.sel=null;
  Doc.commit();buildProps();layersDirty=true;request();
}
function duplicate(L,quiet){
  const c=Doc.cloneLayer(L);c.id='L'+Math.random().toString(36).slice(2,9);c.tpl=false;
  if(!quiet){c.x+=Math.min(Doc.w,Doc.h)*.02;c.y+=Math.min(Doc.w,Doc.h)*.02;}
  c.name=L.name.replace(/( kopya)?$/,' kopya');
  const i=Doc.layers.indexOf(L);Doc.layers.splice(i+1,0,c);
  if(!quiet){select(c.id);Doc.commit();}
  layersDirty=true;request();return c;
}
function reorder(L,where){
  const a=Doc.layers,i=a.indexOf(L);if(i<0)return;a.splice(i,1);
  let j=where==='top'?a.length:where==='bottom'?0:where==='up'?Math.min(a.length,i+1):Math.max(0,i-1);
  a.splice(j,0,L);Doc.commit();layersDirty=true;request();
}
function alignTo(L,how){
  const b=aabb(L);
  if(how==='l')L.x+=-b.x0;if(how==='c')L.x+=Doc.w/2-b.cx;if(how==='r')L.x+=Doc.w-b.x1;
  if(how==='t')L.y+=-b.y0;if(how==='m')L.y+=Doc.h/2-b.cy;if(how==='b')L.y+=Doc.h-b.y1;
  Doc.commit();request();syncProps();
}
function coverDoc(L,contain){
  const iw=(L.cut||L.src).width,ih=(L.cut||L.src).height,k=contain?Math.min(Doc.w/iw,Doc.h/ih):Math.max(Doc.w/iw,Doc.h/ih);
  L.w=iw*k;L.h=ih*k;L.x=Doc.w/2;L.y=Doc.h/2;L.rot=0;
}
function addImage(img,at){
  const c=img instanceof HTMLCanvasElement&&!img._name?img:App.toCanvas(img);
  const L=Doc.makeImage(c,{name:img._name||c._name||'Görsel'});
  const hasImg=Doc.layers.some(l=>l.type==='image');
  if(!hasImg){coverDoc(L);
    /* ilk görsel: şablon desenlerinin altına, en alta yerleştir */
    Doc.layers.unshift(L);select(L.id);Doc.commit();layersDirty=true;request();
  }else{
    const k=Math.min(Doc.w*.6/c.width,Doc.h*.6/c.height);L.w=c.width*k;L.h=c.height*k;
    if(at){L.x=at.x;L.y=at.y;}
    add(L);
  }
  return L;
}
function trimLayer(L){
  const c=L.cut;if(!c)return;
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=-1,y1=-1;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>6){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(x1<0){App.toast('Görünür piksel yok');return;}
  const pad=2;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(c.width-1,x1+pad);y1=Math.min(c.height-1,y1+pad);
  const nw=x1-x0+1,nh=y1-y0+1,n=document.createElement('canvas');n.width=nw;n.height=nh;n.getContext('2d').drawImage(c,x0,y0,nw,nh,0,0,nw,nh);
  const sx=L.w/c.width,sy=L.h/c.height;
  let lx=(x0+nw/2-c.width/2)*sx,ly=(y0+nh/2-c.height/2)*sy;if(L.flipX)lx=-lx;if(L.flipY)ly=-ly;
  const ctr=fromLocal(L,{x:lx,y:ly});
  n._name=L.name;Doc.bid(n);
  L.src=n;L.cut=null;L.matte=null;L.w=nw*sx;L.h=nh*sy;L.x=ctr.x;L.y=ctr.y;
  Doc.commit();buildProps();layersDirty=true;request();App.toast('Boşluk kırpıldı');
}

/* ---------- harf kapsamı ---------- */
function toggleLetters(L){
  if(!L||L.type!=='text')return;
  if(E.letter&&E.letter.id===L.id)E.letter=null;
  else{
    const ord=Glyph.order(L);
    if(!ord.length){App.toast('Bu katmanda harf yok');return;}
    E.letter={id:L.id,i:ord[0]};
    App.toast('Harf kapsamı — harfi sürükle · [ ] gez · Esc çık',2600);
  }
  buildProps();request();
}
function stepLetter(d){
  if(!E.letter)return;
  const L=Doc.find(E.letter.id);if(!L)return;
  const ord=Glyph.order(L);if(!ord.length)return;
  let i=ord.indexOf(E.letter.i);
  if(i<0)i=0;else i=(i+d+ord.length)%ord.length;
  E.letter.i=ord[i];request();syncProps();
}

/* ---------- araçlar ---------- */
function setTool(t){
  if(t==='image'){App.pickImages().then(a=>a.forEach((img,i)=>{const L=addImage(img);if(i){L.x+=i*30;L.y+=i*30;}}));return;}
  if(E.tool==='pen'&&t!=='pen')Pen.commit();
  if(E.mode&&t!=='select'&&t!=='hand'){E.mode.cancel&&E.mode.cancel();}
  if(editing)endEdit();
  E.tool=t;
  document.querySelectorAll('.tool[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  stage.classList.toggle('t-hand',t==='hand');stage.classList.toggle('t-text',t==='text');stage.classList.toggle('t-pen',t==='pen');
  $('penPanel').hidden=t!=='pen';
  if(t==='pen'){$('props').hidden=true;select(null);}
  else if(!E.mode){$('props').hidden=false;buildProps();}
  if(t==='shape'){select(null);buildProps('shapes');}
  request();
}
function updateRail(){
  const L=sel(),img=L&&L.type==='image';
  $('rBg').disabled=!img&&!(E.mode&&E.mode.name==='bg');$('rCas').disabled=!img&&!(E.mode&&E.mode.name==='cas');
  $('rBg').classList.toggle('on',!!(E.mode&&E.mode.name==='bg'));$('rCas').classList.toggle('on',!!(E.mode&&E.mode.name==='cas'));
}
/* kabuk bir araca geçince rayı o araca indir ve varsayılan aracı seç */
function applyTool(t){
  const railAll=t.rail==='*';
  document.querySelectorAll('.tool[data-tool]').forEach(b=>{
    b.hidden=!railAll&&t.rail.indexOf(b.dataset.tool)<0;
  });
  ['rBg','rCas'].forEach(id=>{const b=$(id);if(b)b.hidden=!railAll&&(t.act||[]).indexOf(id)<0;});
  const sep=document.querySelector('.rail .sep');
  if(sep)sep.hidden=!railAll&&!(t.act&&t.act.length);
  const want=railAll?E.tool:t.rail[0];
  if(want&&want!==E.tool&&want!=='image')setTool(want);
  else if(E.tool==='pen'&&want!=='pen')setTool(want||'select');
  updateRail();
}
/* mod: CAS / BG gibi tam ekran düzenleme durumları */
function setMode(m){
  if(editing)endEdit();
  if(E.tool==='pen')setTool('select');
  E.mode=m;
  ['casPanel','bgPanel','cropPanel'].forEach(id=>{const el=$(id);if(el)el.hidden=!(m&&m.panel===id);});
  $('props').hidden=!!m||E.tool==='pen';
  const mb=$('modebar');
  if(m&&m.bar){mb.hidden=false;mb.innerHTML=m.bar;}else{mb.hidden=true;mb.innerHTML='';}
  if(!m){buildProps();stage.style.cursor='';}
  updateRail();layersDirty=true;request();
}

/* ---------- klavye ---------- */
function onKey(e){
  const tag=(e.target.tagName||'').toLowerCase(),typing=tag==='input'||tag==='textarea'||tag==='select'||e.target.isContentEditable;
  const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
  if(mod&&e.altKey&&e.shiftKey&&e.code==='KeyC'){e.preventDefault();openCAS();return;}
  if(editing){
    if(e.key==='Escape'||(e.key==='Enter'&&mod)){e.preventDefault();endEdit();}
    return;
  }
  if(typing)return;
  if(e.code==='Space'&&e.shiftKey){e.preventDefault();if(window.Motion)Motion.toggle();return;}
  if(e.code==='Space'&&!E.spaceDown){E.spaceDown=true;stage.classList.add('panning');e.preventDefault();return;}
  if(E.mode&&E.mode.key&&E.mode.key(e,api))return;
  if(E.tool==='pen'&&e.key==='Enter'){e.preventDefault();Pen.commit();return;}
  if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}
  if(mod&&k==='y'){e.preventDefault();redo();return;}
  if(mod&&(k==='0')){e.preventDefault();fit();return;}
  if(mod&&k==='1'){e.preventDefault();setZoom(1);return;}
  if(mod&&(k==='='||k==='+')){e.preventDefault();setZoom(E.zoom*1.25);return;}
  if(mod&&k==='-'){e.preventDefault();setZoom(E.zoom/1.25);return;}
  if(mod&&k==='s'){e.preventDefault();exportDoc('image/png');return;}
  const L=sel();
  if(!mod&&!e.altKey){
    const map={v:'select',t:'text',u:'shape',p:'pen',h:'hand',i:'image'};
    if(map[k]&&!(E.mode)){setTool(map[k]);return;}
  }
  if(!L)return;
  if(!mod&&!e.altKey&&k==='l'&&L.type==='text'){e.preventDefault();toggleLetters(L);return;}
  if(E.letter&&E.letter.id===L.id){
    if(e.key==='Escape'){e.preventDefault();E.letter=null;buildProps();request();return;}
    if(!mod&&(e.key==='['||e.key===']')){e.preventDefault();stepLetter(e.key===']'?1:-1);return;}
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();Glyph.reset(L,E.letter.i);Doc.commit();changed();syncProps();return;}
    if(e.key.startsWith('Arrow')&&!L.locked){
      e.preventDefault();const st=e.shiftKey?10:1;
      Glyph.nudge(L,E.letter.i,e.key==='ArrowLeft'?-st:e.key==='ArrowRight'?st:0,e.key==='ArrowUp'?-st:e.key==='ArrowDown'?st:0);
      clearTimeout(E._nt);E._nt=setTimeout(function(){Doc.commit();},400);request();syncProps();return;
    }
  }
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove(L);return;}
  if(mod&&k==='d'){e.preventDefault();duplicate(L);return;}
  if(mod&&k==='c'){clip=Doc.cloneLayer(L);return;}
  if(mod&&e.key===']'){e.preventDefault();reorder(L,e.shiftKey?'top':'up');return;}
  if(mod&&e.key==='['){e.preventDefault();reorder(L,e.shiftKey?'bottom':'down');return;}
  if(e.key==='Enter'&&L.type==='text'){e.preventDefault();startEdit(L);return;}
  if(e.key==='Escape'){select(null);return;}
  if(e.key.startsWith('Arrow')&&!L.locked){
    e.preventDefault();const st=e.shiftKey?10:1;
    if(e.key==='ArrowLeft')L.x-=st;if(e.key==='ArrowRight')L.x+=st;if(e.key==='ArrowUp')L.y-=st;if(e.key==='ArrowDown')L.y+=st;
    clearTimeout(E._nt);E._nt=setTimeout(()=>Doc.commit(),400);request();syncProps();
  }
}
function undo(){if(editing)endEdit();if(E.mode)return;if(Doc.undo()){afterHistory();}}
function redo(){if(E.mode)return;if(Doc.redo()){afterHistory();}}
function afterHistory(){if(E.sel&&!Doc.find(E.sel))E.sel=null;fitIfSize();buildProps();layersDirty=true;request();}
let lastSize='';
function fitIfSize(){const k=Doc.w+'x'+Doc.h;if(k!==lastSize){lastSize=k;$('tDocSize').textContent=Doc.w+' × '+Doc.h+' px';fit();}}

/* ---------- dışa aktarma ---------- */
function exportDoc(type){
  const mult=+$('tMult').value,tr=type==='image/png'&&$('tTransparent').checked;
  App.toast('Hazırlanıyor…',1200);
  setTimeout(()=>{
    const c=Doc.exportCanvas(mult,tr,(window.Motion&&Motion.has())?Motion.time:null);
    c.toBlob(b=>b&&App.download(App.stamp('poster')+(type==='image/png'?'.png':'.jpg'),b),type,.93);
  },30);
}
function exportSVG(){if(window.Proj)Proj.exportSVG();}
function exportVideo(){if(window.Motion)Motion.exportVideo();}
function exportLayer(L){
  const c=document.createElement('canvas'),s=L.cut||L.src;
  const src=Doc.imageSource(L,s.width,s.height);c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(src,0,0);
  c.toBlob(b=>b&&App.download(App.stamp((L.name||'katman').replace(/[^\wçğıöşüÇĞİÖŞÜ-]+/g,'-'))+'.png',b),'image/png');
}

/* ---------- özellikler paneli ---------- */
function h(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
function changed(){request();}
const UI={
  sec(title,sub){const s=h('section','group');if(title)s.appendChild(h('h3',null,title+(sub?`<small>${sub}</small>`:'')));props.appendChild(s);return s;},
  range(par,label,o){
    const c=h('div','ctl'),lab=h('label',null,label),r=h('div','range'),inp=h('input');
    inp.type='range';inp.min=o.min;inp.max=o.max;inp.step=o.step||1;inp.value=o.get();r.append(inp,h('output'));c.append(lab,r);par.appendChild(c);
    const upd=App.bindRange(inp,o.fmt);
    inp.addEventListener('input',()=>{o.set(+inp.value);changed();});
    inp.addEventListener('change',()=>Doc.commit());
    syncers.push(()=>{if(document.activeElement!==inp){inp.value=o.get();upd();}});
    return inp;
  },
  seg(par,label,opts,o,cols){
    const c=h('div','ctl');if(label)c.appendChild(h('label',null,label));
    const g=h('div','toggles t'+(cols||opts.length));
    const btns=opts.map(op=>{const b=h('button','toggle',op.t);b.type='button';if(op.title)b.title=op.title;b.addEventListener('click',()=>{o.set(op.v);Doc.commit();changed();sync();});g.appendChild(b);return b;});
    const sync=()=>btns.forEach((b,i)=>b.classList.toggle('on',o.get()===opts[i].v));
    sync();syncers.push(sync);c.appendChild(g);par.appendChild(c);return g;
  },
  select(par,label,opts,o){
    const c=h('div','ctl');if(label)c.appendChild(h('label',null,label));
    const s=h('select');opts.forEach(op=>{const e=h('option',null,op.t);e.value=op.v;if(op.style)e.style.cssText=op.style;s.appendChild(e);});
    s.value=o.get();s.addEventListener('change',()=>{o.set(s.value);Doc.commit();changed();});
    syncers.push(()=>{if(document.activeElement!==s)s.value=o.get();});
    c.appendChild(s);par.appendChild(c);return s;
  },
  color(par,label,o){
    const c=h('div','ctl');if(label)c.appendChild(h('label',null,label));
    const row=h('div','colorrow'),inp=h('input');inp.type='color';inp.value=norm(o.get());row.appendChild(inp);
    inp.addEventListener('input',()=>{o.set(inp.value);changed();});inp.addEventListener('change',()=>Doc.commit());
    Doc.pal.concat(['#FFFFFF','#000000']).forEach(col=>{const b=h('button','chip');b.type='button';b.style.background=col;b.title=col;b.addEventListener('click',()=>{o.set(col);inp.value=norm(col);Doc.commit();changed();});row.appendChild(b);});
    syncers.push(()=>{if(document.activeElement!==inp)inp.value=norm(o.get());});
    c.appendChild(row);par.appendChild(c);return inp;
  },
  check(par,label,o){
    const l=h('label','toggle'),i=h('input');i.type='checkbox';i.checked=!!o.get();l.append(i,document.createTextNode(label));
    i.addEventListener('change',()=>{o.set(i.checked);Doc.commit();changed();});
    syncers.push(()=>{i.checked=!!o.get();});par.appendChild(l);return l;
  },
  btns(par,list){const a=h('div','actions');list.forEach(b=>{const e=h('button',b.cls||'',b.t);e.type='button';if(b.title)e.title=b.title;e.addEventListener('click',b.fn);a.appendChild(e);});par.appendChild(a);return a;},
  wide(par,t,fn,cls,kbd){const b=h('button','wide'+(cls?' '+cls:''),`<span>${t}</span>`+(kbd?`<kbd>${kbd}</kbd>`:''));b.type='button';b.addEventListener('click',fn);par.appendChild(b);return b;},
  nums(par,fields){
    const g=h('div','row4');
    fields.forEach(f=>{
      const w=h('label','num'),inp=h('input');inp.type='number';inp.step=f.step||1;w.append(h('span',null,f.t),inp);g.appendChild(w);
      const sync=()=>{if(document.activeElement!==inp)inp.value=f.fmt?f.fmt(f.get()):Math.round(f.get());};sync();syncers.push(sync);
      inp.addEventListener('change',()=>{const v=parseFloat(inp.value);if(isFinite(v)){f.set(v);Doc.commit();changed();syncProps();}});
    });
    par.appendChild(g);return g;
  },
  note(par,html){par.appendChild(h('p','note',html));},
  /* açılır bilgilendirme alanı: aracın ne yaptığı ve nasıl kullanıldığı */
  help(par,title,html,open){
    const d=h('details','help');if(open)d.open=true;
    d.appendChild(h('summary',null,title||'Nasıl kullanılır?'));
    d.appendChild(h('div','helpbody',html));
    par.appendChild(d);return d;
  }
};
function norm(c){c=(c||'#000000').trim();if(/^#[0-9a-f]{3}$/i.test(c))c='#'+c.slice(1).split('').map(x=>x+x).join('');return/^#[0-9a-f]{6}$/i.test(c)?c:'#000000';}
function syncProps(){syncers.forEach(f=>f());}
const BLENDS=[['source-over','Normal'],['multiply','Çarp'],['screen','Ekran'],['overlay','Bindirme'],['difference','Fark'],['exclusion','Dışlama'],['soft-light','Yumuşak ışık'],['hard-light','Sert ışık'],['color-dodge','Renk soldurma'],['color-burn','Renk yakma'],['luminosity','Parlaklık'],['color','Renk'],['hue','Ton']].map(([v,t])=>({v,t}));
const ICON={
  al:'<svg viewBox="0 0 24 24"><path d="M4 3v18M8 7h10v4H8zM8 14h6v4H8z"/></svg>',ac:'<svg viewBox="0 0 24 24"><path d="M12 3v18M6 7h12v4H6zM8 14h8v4H8z"/></svg>',ar:'<svg viewBox="0 0 24 24"><path d="M20 3v18M6 7h10v4H6zM10 14h6v4h-6z"/></svg>',
  at:'<svg viewBox="0 0 24 24"><path d="M3 4h18M7 8v10h4V8zM14 8v6h4V8z"/></svg>',am:'<svg viewBox="0 0 24 24"><path d="M3 12h18M7 6v12h4V6zM14 8v8h4V8z"/></svg>',ab:'<svg viewBox="0 0 24 24"><path d="M3 20h18M7 6v10h4V6zM14 10v6h4v-6z"/></svg>'
};
/* bir birim o anki araçta gösteriliyor mu? kabuk yoksa hepsi gösterilir */
const uses=(unit,hasL)=>!window.Shell||!Shell.tool||Shell.shows(unit,hasL);
function buildProps(view){
  syncers=[];props.innerHTML='';
  if(E.mode)return;
  const L=sel();
  if(view==='shapes'||(!L&&E.tool==='shape'&&uses('shapes',false)))return shapesPanel();
  if(!L)return docPanel();
  const typeName={text:'Metin',image:'Görsel',shape:'Şekil',split:'Split Type'}[L.type];
  /* araç katmanın türüyle ilgilenmiyorsa (ör. Split Type alanında bir metin seçtin)
     paneli boşaltmak yerine ne olduğunu söyleyip yolu gösteriyoruz */
  const own={text:'text',image:'image',shape:'shape',split:'split'}[L.type];
  const head=UI.sec(L.name||typeName,typeName);head.querySelector('h3').classList.add('lt');
  /* aracın ilgilendiği tür bu değilse (ör. Split Type alanında bir yazı seçtin)
     paneli sessizce boş bırakmak yerine nereye gideceğini söylüyoruz.
     her türle çalışan araçlarda (poster düzeni, hareket) bu uyarı gürültü olur. */
  const anyType=window.Shell&&Shell.tool&&Shell.BY[Shell.tool].any;
  if(own&&!anyType&&!uses(own,true)&&!uses('ink',true))
    UI.note(head,'Bu katman <b>'+typeName+'</b>, bu araç ise <b>'+
      (window.Shell&&Shell.tool?Shell.BY[Shell.tool].n:'')+'</b>. Ayarları için ana sayfadan '+
      'ilgili aracı ya da <b>Tuval modu</b>nu seç.');
  if(L.type==='text'&&uses('text',true))textPanel(L,head);
  else if(L.type==='image'&&uses('image',true))imagePanel(L,head);
  else if(L.type==='shape'&&uses('shape',true))shapePanel(L,head);
  else if(L.type==='split'&&uses('split',true))splitPanel(L,head);
  /* harf ve hareket yalnız yazıya uygulanır */
  if(L.type==='text'&&uses('letter',true))letterPanel(L);
  if(L.type==='text'&&uses('motion',true))motionPanel(L);
  if(uses('gallery',true))galleryUnit();
  if(window.Bleed&&uses('ink',true))inkPanel(L);
  if(uses('arrange',true))arrangePanel(L);
}
/* şablon birimi: galeriyi açar, hangi tasarımın kurulu olduğunu ve neyin yaklaşık
   olduğunu yazar. Şablonlar aracında hem boş hem dolu belgede görünür. */
function galleryUnit(){
  if(!window.Presets||!window.Gallery)return;
  const list=Presets.list,approx=list.filter(o=>o.part).length;
  const cur=Doc.presetName?Presets.find(Doc.presetName):null;
  const s=UI.sec('Şablonlar',list.length+' hazır tasarım');
  UI.wide(s,'Galeriyi aç',()=>Gallery.open());
  if(cur){
    const t=cur.typo||{};
    UI.note(s,'Kurulu: <b>'+cur.t+'</b> · '+cur.ratio+' · '+cur.w+'×'+cur.h+
      (t.fontApprox?'<br>Yazı tipi yaklaşık: özgün şablon <b>'+t.fontApprox+
        '</b> kullanıyor (ticari yüz), yerine <b>'+t.font+' '+t.weight+'</b> kondu.':'')+
      (cur.part?'<br>Bu şablon ayrıca '+cur.part.map(x=>Presets.label(x)).join(', ')+
        ' katmanına yaslanıyor, o bizde henüz yok.':''));
  }else{
    UI.note(s,'Bir şablona bas, bitmiş tasarım tuvale kurulur: sayfa oranı, zemin, yazı, '+
      'mürekkep ve efekt yığını birden gelir. Sonra her şeyi serbestçe değiştirebilirsin.');
  }
  UI.help(s,'Şablon ne getiriyor?',
    '<p>Bir şablon <b>tam bir durum fotoğrafı</b>: metin, yazı tipi, punto, harf aralığı, '+
    'esnetme, sayfa oranı, renkler ve efekt yığını. Hepsi birden kurulur, o yüzden şablona '+
    'basmak bitmiş bir tasarım açar.</p>'+
    '<p>Bazı tasarımların istediği yüzler ticari olduğu için yerlerine en yakın ücretsiz yüz '+
    'kondu; panel hangisinin yerine geçtiğini yazar.</p>'+
    '<p><b>~</b> işareti o şablonun bizde henüz olmayan bir katmana yaslandığını söyler. '+
    (approx?'Şu an '+approx+' şablonda var.':'Şu an hiçbirinde yok.')+'</p>');
}
/* bir katman seçilmeden önce aracın ne beklediğini söyleyen kısa alanlar */
function emptyPanel(){
  const t=window.Shell&&Shell.tool;
  if(t==='ink'){
    const s=UI.sec('Mürekkep stüdyosu','Önce bir katman seç');
    UI.note(s,'Mürekkep bir <b>katman efekti</b>: tuvalde bir metin, şekil, görsel ya da '+
      'Split Type katmanı seç, ayarlar burada açılır.');
    UI.btns(s,[{t:'Poster düzenine git',fn:()=>Shell.go('poster')}]);
    return true;
  }
  if(t==='presets'){
    galleryUnit();
    return true;
  }
  if(t==='motion'){
    const s=UI.sec('Hareket','Önce bir katman seç');
    UI.note(s,'Hareket katman başına tanımlanır. Bir katman seç, döngü ayarları burada açılır.');
    return true;
  }
  if(t==='type'){
    const s=UI.sec('Tipografi','Yazı ekle ya da seç');
    const row=h('div','row2');s.appendChild(row);
    const addT=(tx,o)=>{const T=Doc.makeText(Object.assign({text:tx},o));T.x=Doc.w/2;T.y=Doc.h/2;add(T,{edit:true});};
    const q=Math.min(Doc.w,Doc.h)/100;
    [['Başlık',()=>addT('BAŞLIK',{font:'Anton',size:q*16,upper:true})],
     ['Alt başlık',()=>addT('Alt başlık',{font:'Inter',weight:'700',size:q*5})],
     ['Gövde metni',()=>addT('Gövde metni',{font:'Inter',weight:'400',size:q*3,lead:1.35})],
     ['Mono etiket',()=>addT('ETİKET',{font:'IBM Plex Mono',weight:'500',size:q*2.2,upper:true,track:.06})]
    ].forEach(([n,fn])=>{const b=h('button','toggle',n);b.type='button';b.addEventListener('click',fn);row.appendChild(b);});
    UI.note(s,'Tuvaldeki bir yazıya tıkla ya da yukarıdan yeni bir tane ekle.');
    return true;
  }
  if(t==='split'){
    const s=UI.sec('Split Type','Katman ekle ya da seç');
    UI.wide(s,'Split Type ekle',()=>{
      const f=currentFont(),tx=Doc.currentTexts();
      const L=Doc.makeSplit({font:f[0],weight:f[1],italic:f[2]==='italic',
        text:(tx.title||'SPLIT\nTYPE').toLocaleUpperCase('tr-TR'),c1:Doc.pal[0],c2:Doc.pal[1]});
      loadFont(L);add(L);
    });
    UI.note(s,'Harfler ızgara hücrelerine tek tek gerilir: her harf kendi kutusunu doldurur, '+
      'bu yüzden satırlar kenardan kenara dolu çıkar.');
    return true;
  }
  if(t==='image'){
    const s=UI.sec('Görsel','Yükle ya da seç');
    UI.btns(s,[{t:'Görsel yükle ↑',fn:()=>setTool('image')},
      {t:'Örnek görsel',fn:()=>{App.toast('Örnek görsel yükleniyor…');App.sample().then(img=>addImage(img));}}]);
    UI.note(s,'Yükledikten sonra kırpma, arka plan kaldırma ve içeriğe duyarlı ölçekleme '+
      'soldaki raydan açılır.');
    return true;
  }
  return false;
}
/* hiçbir katman seçili değilken: her bölüm o anki araçta açıksa çizilir */
function docPanel(){
  if(uses('shapes',false))return shapesPanel();
  if(emptyPanel())return;
  if(uses('size',false))sizePanel();
  if(uses('outputs',false))outputsPanel();
  if(uses('palette',false))palettePanel();
  if(uses('template',false))templatePanel();
  if(uses('add',false))addPanel();
  if(uses('docfx',false))docFxPanel();
  if(uses('project',false))projectPanel();
}
function sizePanel(){
  const s=UI.sec('Belge','Hiçbir şey seçili değil');
  const cur=Doc.SIZES.find(z=>z.w===Doc.w&&z.h===Doc.h);
  UI.select(s,'Boyut',Doc.SIZES.map(z=>({v:z.k,t:`${z.t} — ${z.w}×${z.h}`})).concat(cur?[]:[{v:'custom',t:`Özel — ${Doc.w}×${Doc.h}`}]),{get:()=>cur?cur.k:'custom',set:v=>{const z=Doc.SIZES.find(q=>q.k===v);if(z)resizeDoc(z.w,z.h);}});
  UI.nums(s,[{t:'Genişlik',get:()=>Doc.w,set:v=>resizeDoc(Math.round(v),Doc.h,true)},{t:'Yükseklik',get:()=>Doc.h,set:v=>resizeDoc(Doc.w,Math.round(v),true)}]);
  UI.color(s,'Arka plan',{get:()=>Doc.bg,set:v=>{Doc.bg=v;}});
  UI.check(s,'Şeffaf arka plan',{get:()=>Doc.transparent,set:v=>{Doc.transparent=v;$('tTransparent').checked=v;}});
}
function palettePanel(){
  const p=UI.sec('Palet','Tüm katmanları yeniden renklendirir');
  const sw=h('div','swatches');
  Doc.PALETTES.forEach(pl=>{const b=h('button','swatch');b.type='button';b.innerHTML=pl.map(c=>`<i style="background:${c}"></i>`).join('');b.classList.toggle('on',pl.join()===Doc.pal.join());b.addEventListener('click',()=>{Doc.applyPalette(pl);Doc.commit();buildProps();changed();});sw.appendChild(b);});
  p.appendChild(sw);
}
function templatePanel(){
  const t=UI.sec('Şablon','Metinlerin korunur');
  const g=h('div','tplgrid');
  [['swiss','İsviçre'],['brutal','Brutal'],['center','Merkez'],['vertical','Dikey'],['repeat','Tekrar'],['corner','Köşe']].forEach(([k,n])=>{
    const b=h('button','toggle'+(Doc.tplName===k?' on':''),n);b.type='button';b.addEventListener('click',()=>{Doc.applyTemplate(k,{font:currentFont()});E.sel=null;Doc.commit();buildProps();changed();});g.appendChild(b);
  });
  t.appendChild(g);
  UI.btns(t,[{t:'Rastgele başlık ⚄',fn:()=>{const tx=Doc.currentTexts();Doc.applyTemplate(Doc.tplName||'swiss',{title:pickR(Doc.TITLES),sub:pickR(Doc.SUBS),info:tx.info,font:currentFont()});Doc.commit();buildProps();changed();}},{t:'Şablonu temizle',cls:'danger',fn:()=>{Doc.layers=Doc.layers.filter(l=>!l.tpl);Doc.tplName=null;Doc.commit();buildProps();changed();}}]);
}
function addPanel(){
  const a=UI.sec('Ekle');
  const row=h('div','row2');a.appendChild(row);
  const addT=(t,o)=>{const T=Doc.makeText(Object.assign({text:t},o));T.x=Doc.w/2;T.y=Doc.h/2;add(T,{edit:true});};
  const u=Math.min(Doc.w,Doc.h)/100;
  [['Başlık',()=>addT('BAŞLIK',{font:'Anton',size:u*16,upper:true})],['Alt başlık',()=>addT('Alt başlık',{font:'Inter',weight:'700',size:u*5})],
   ['Gövde metni',()=>addT('Gövde metni',{font:'Inter',weight:'400',size:u*3,lead:1.35})],['Mono etiket',()=>addT('ETİKET',{font:'IBM Plex Mono',weight:'500',size:u*2.2,upper:true,track:.06})]].forEach(([n,fn])=>{const b=h('button','toggle',n);b.type='button';b.addEventListener('click',fn);row.appendChild(b);});
  UI.btns(a,[{t:'Görsel yükle ↑',fn:()=>setTool('image')},{t:'Örnek görsel',fn:()=>{App.toast('Örnek görsel yükleniyor…');App.sample().then(img=>addImage(img));}},{t:'Şekiller',fn:()=>setTool('shape')}]);
  UI.wide(a,'Split Type ekle',()=>{
    const f=currentFont(),tx=Doc.currentTexts();
    const L=Doc.makeSplit({font:f[0],weight:f[1],italic:f[2]==='italic',
      text:(tx.title||'SPLIT\nTYPE').toLocaleUpperCase('tr-TR'),c1:Doc.pal[0],c2:Doc.pal[1]});
    loadFont(L);add(L);
  });
}
function docFxPanel(){
  const fx=UI.sec('Doku','Tüm belgeye');
  UI.range(fx,'Gren',{min:0,max:100,get:()=>Doc.grain,set:v=>Doc.grain=v});
  UI.range(fx,'Glitch',{min:0,max:100,get:()=>Doc.glitch,set:v=>Doc.glitch=v});
  UI.btns(fx,[{t:'Glitch tohumunu değiştir',fn:()=>{Doc.seed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
}
/* ---------- çıktılar: aynı içerik, üç boyut ---------- */
function outputsPanel(){
  const s=UI.sec('Çıktılar','Aynı içerik, üç boyut');
  const g=h('div','tplgrid');
  const act=Out.active();
  Out.FORMATS.forEach(f=>{
    const b=h('button','toggle col'+(act===f.k?' on':''),f.t+'<small>'+f.sub+'</small>');
    b.type='button';b.title=f.t+' — '+f.sub;
    b.addEventListener('click',()=>{Out.go(f.k);});
    g.appendChild(b);
  });
  s.appendChild(g);
  const tg=h('div','toggles t1');s.appendChild(tg);
  UI.check(tg,'Güvenli alan kılavuzu',{get:()=>!!Doc.safe,set:v=>{Doc.safe=v;}});
  UI.btns(s,[
    {t:'Paket indir (ZIP)',fn:()=>Out.pack({mult:+$('tMult').value})},
    {t:'Yerleşimleri sıfırla',fn:()=>{Out.reset();App.toast('Çıktı yerleşimleri sıfırlandı');buildProps();}}
  ]);
  UI.note(s,'Metin, renk ve görseller üç çıktıda ortak; her çıktı yalnızca <b>kendi yerleşimini ve görsel kadrajını</b> saklar. ZIP: üç PNG + düzenlenebilir proje + metinler. Güvenli alan yalnızca ekranda görünür, dışa aktarmaya girmez.');
}
/* ---------- proje ---------- */
function projectPanel(){
  const s=UI.sec('Proje','Kaydet, aç, dışa aktar');
  UI.btns(s,[{t:'Kaydet (.poster)',fn:()=>Proj.save()},{t:'Aç…',fn:()=>Proj.open()}]);
  UI.btns(s,[{t:'SVG indir',fn:exportSVG},{t:'Video indir',fn:exportVideo},{t:'Paket (ZIP)',fn:()=>Out.pack({mult:+$('tMult').value})}]);
  UI.note(s,'<b>.poster</b> görselleri de içine gömer, tek dosyayla taşınır. <b>SVG</b>: metin ve temel şekiller vektör, yazı tipi dosyası gömülü; desen, görsel ve doku raster olarak girer. <b>Video</b>: hareketli metin varsa kusursuz döngü, posterin iki katı çözünürlükte.');
}
function shapesPanel(){
  const s=UI.sec('Şekil ekle','Tıkla → sayfanın ortasına');
  const g=h('div','tplgrid');
  Doc.SHAPES.forEach(sp=>{const b=h('button','toggle',sp.t);b.type='button';b.addEventListener('click',()=>{
    const u=Math.min(Doc.w,Doc.h),pat=Doc.PATTERNS.has(sp.k);
    const L=Doc.makeShape({kind:sp.k,w:pat?Doc.w:u*.4,h:pat?Doc.h:u*.4,x:Doc.w/2,y:Doc.h/2});
    setTool('select');add(L);
  });g.appendChild(b);});
  s.appendChild(g);
  UI.note(s,'Desenler (güneş, halkalar, spiral…) varsayılan olarak tüm sayfayı kaplar; tutamaçlarla küçültebilirsin.');
}
const pickR=a=>a[Math.floor(Math.random()*a.length)];
function currentFont(){const t=Doc.layers.find(l=>l.tpl&&l.role==='title');return t?[t.font,t.weight,t.italic?'italic':'']:Doc.FONTS[0];}
function resizeDoc(w,h,keep){
  w=Math.max(16,Math.min(8000,w));h=Math.max(16,Math.min(8000,h));
  const ow=Doc.w,oh=Doc.h;if(w===ow&&h===oh)return;
  /* katmanları yeni merkeze taşı; tam sayfa öğeleri yeniden kapla */
  for(const L of Doc.layers){
    const full=Math.abs(L.w-ow)<2&&Math.abs(L.h-oh)<2&&!L.rot;
    if(full&&L.type!=='text'){
      if(L.type==='image'){const k=Math.max(w/L.w,h/L.h);L.w*=k;L.h*=k;}else{L.w=w;L.h=h;}
      L.x=w/2;L.y=h/2;
    }else{L.x+=(w-ow)/2;L.y+=(h-oh)/2;}
  }
  Doc.w=w;Doc.h=h;Doc.commit();fitIfSize();if(!keep)buildProps();changed();
}
function fontOptions(){return Doc.FONTS.map((f,i)=>({v:String(i),t:f[0]+(f[1]!=='400'?' '+f[1]:'')+(f[2]?' italik':''),style:`font-family:"${f[0]}"`}));}
function textPanel(L,s){
  const ta=h('textarea');ta.rows=3;ta.value=L.text;ta.spellcheck=false;
  ta.addEventListener('input',()=>{L.text=ta.value;Doc.syncText(L);changed();syncProps();});
  ta.addEventListener('change',()=>{L.name=L.tpl?L.name:Doc.nameFromText(L.text);Doc.commit();layersDirty=true;});
  syncers.push(()=>{if(document.activeElement!==ta)ta.value=L.text;});
  const c=h('div','ctl');c.appendChild(h('label',null,'Metin <span class="px">çift tık: tuvalde düzenle</span>'));c.appendChild(ta);s.appendChild(c);
  const fi=()=>String(Math.max(0,Doc.FONTS.findIndex(f=>f[0]===L.font&&f[1]===L.weight&&(!!f[2])===!!L.italic)));
  UI.select(s,'Yazı tipi',fontOptions(),{get:fi,set:v=>{const f=Doc.FONTS[+v];L.font=f[0];L.weight=f[1];L.italic=f[2]==='italic';loadFont(L);Doc.syncText(L);}});
  UI.range(s,'Boyut',{min:4,max:Math.round(Math.max(Doc.w,Doc.h)*.6),get:()=>L.size,set:v=>{L.size=v;Doc.syncText(L);}});
  UI.range(s,'Satır aralığı',{min:50,max:220,get:()=>Math.round(L.lead*100),set:v=>{L.lead=v/100;Doc.syncText(L);},fmt:v=>v+'%'});
  UI.range(s,'Harf aralığı',{min:-15,max:60,get:()=>Math.round(L.track*100),set:v=>{L.track=v/100;Doc.syncText(L);}});
  UI.seg(s,'Hizalama',[{v:'left',t:'Sol'},{v:'center',t:'Orta'},{v:'right',t:'Sağ'}],{get:()=>L.align,set:v=>{L.align=v;}});
  UI.seg(s,'Stil',[{v:'fill',t:'Dolu'},{v:'outline',t:'Kontur'},{v:'mix',t:'Karışık'}],{get:()=>L.style,set:v=>{L.style=v;}});
  if(L.style!=='fill')UI.range(s,'Kontur kalınlığı',{min:1,max:20,get:()=>L.strokeW,set:v=>L.strokeW=v});
  const tg=h('div','toggles t2');s.appendChild(tg);
  UI.check(tg,'BÜYÜK HARF',{get:()=>L.upper,set:v=>{L.upper=v;Doc.syncText(L);}});
  UI.check(tg,'Otomatik genişlik',{get:()=>L.autoW,set:v=>{L.autoW=v;if(!v)L.boxW=L.w;Doc.syncText(L);}});
  UI.color(s,'Renk',{get:()=>L.color,set:v=>L.color=v});
}
/* ---------- split type: harf başına hücre, sırayla ters renk ---------- */
function splitPanel(L,s){
  const ta=h('textarea');ta.rows=3;ta.value=L.text;ta.spellcheck=false;
  ta.addEventListener('input',()=>{L.text=ta.value;changed();});
  ta.addEventListener('change',()=>{L.name=Doc.nameFromText(L.text);Doc.commit();layersDirty=true;});
  syncers.push(()=>{if(document.activeElement!==ta)ta.value=L.text;});
  const c=h('div','ctl');c.appendChild(h('label',null,'Metin <span class="px">Enter: yeni satır = yeni bant</span>'));c.appendChild(ta);s.appendChild(c);
  const fi=()=>String(Math.max(0,Doc.FONTS.findIndex(f=>f[0]===L.font&&f[1]===L.weight&&(!!f[2])===!!L.italic)));
  UI.select(s,'Yazı tipi',fontOptions(),{get:fi,set:v=>{const f=Doc.FONTS[+v];L.font=f[0];L.weight=f[1];L.italic=f[2]==='italic';loadFont(L);}});
  UI.color(s,'Renk 1',{get:()=>L.c1,set:v=>L.c1=v});
  UI.color(s,'Renk 2',{get:()=>L.c2,set:v=>L.c2=v});
  UI.btns(s,[
    {t:'Renkleri değiştir ⇄',fn:()=>{const t=L.c1;L.c1=L.c2;L.c2=t;Doc.commit();buildProps();changed();}},
    {t:'Sırayı kaydır',title:'İlk hücre hangi renkle başlasın',fn:()=>{L.swap=!L.swap;Doc.commit();changed();}},
    {t:'Sayfayı kapla',fn:()=>{L.w=Doc.w;L.h=Doc.h;L.x=Doc.w/2;L.y=Doc.h/2;L.rot=0;Doc.commit();changed();syncProps();}}
  ]);
  const g=UI.sec('Izgara','Hücre yerleşimi');
  UI.seg(g,'Renk sırası',[{v:'cell',t:'Hücre'},{v:'row',t:'Satır'},{v:'none',t:'Tek'}],{get:()=>L.alt||'cell',set:v=>L.alt=v});
  UI.seg(g,'Harf oturması',[{v:'fill',t:'Esnet'},{v:'fit',t:'Oranı koru'}],{get:()=>L.fit||'fill',set:v=>L.fit=v});
  UI.range(g,'Hücre arası',{min:0,max:Math.round(Math.min(Doc.w,Doc.h)*.1),get:()=>L.gap||0,set:v=>L.gap=v});
  UI.range(g,'İç boşluk',{min:0,max:45,get:()=>L.pad||0,set:v=>L.pad=v,fmt:v=>v+'%'});
  UI.help(g,'Split Type nasıl çalışır?',
    '<p>Her satır bir <b>yatay bant</b>, bandın her harfi <b>eşit genişlikte bir hücre</b> olur. '+
    'Harf, kendi mürekkep sınırlarına göre hücreyi tam dolduracak şekilde yatay ve dikey <i>ayrı ayrı</i> esnetilir — '+
    'harf oranları bilerek bozulur, karakteristik poster görünümü buradan gelir.</p>'+
    '<p>Hücreler sırayla renk değiştirir: tek hücrede zemin <b>Renk 1</b> / harf <b>Renk 2</b>, sonrakinde tersi. '+
    'Sıra satır sonunda sıfırlanmaz, tüm hücreler boyunca sürer.</p>'+
    '<ul>'+
    '<li><b>Metin</b> — Enter yeni bir bant açar. Boşluk da bir hücre sayılır, boş renk bloğu olarak görünür.</li>'+
    '<li><b>Renk sırası</b> — <i>Hücre</i> özgün davranış; <i>Satır</i> her bandı tek renk yapar; <i>Tek</i> hiç çevirmez.</li>'+
    '<li><b>Harf oturması</b> — <i>Esnet</i> hücreyi tam doldurur; <i>Oranı koru</i> harfi bozmadan sığdırır.</li>'+
    '<li><b>İç boşluk</b> harfin hücre kenarına bıraktığı paydır (özgün değer %5). <b>Hücre arası</b> hücreleri birbirinden ayırır; '+
    'ikisi de 0 iken sonuç uçtan uca kapalı bir blok olur.</li>'+
    '<li>İnce harfler (<b>l I i j ı ł |</b>) hücreyi tek çizgi olarak dolduramayacağı için 15° eğilip oranı korunarak sığar. '+
    'Noktalama ve simgeler esnetilmez: tam boy bir <b>H</b>’nin %70’i kadar, ortalanır.</li>'+
    '<li>Katman olduğu için taşınır, boyutlanır, döndürülür; karışım modu, opaklık ve palet onu da etkiler. '+
    'SVG dışa aktarımında gerçek vektör olarak çıkar.</li>'+
    '</ul>');
}
/* ---------- mürekkep yayılması ---------- */
/* ---------- efekt yığını ----------
   Her tipin kaydırıcıları tek bir tablodan üretiliyor; sıralar özgün araçtaki
   aralıkların aynısı. `asset` tipi elimizdeki görsel setinden seçim yapar. */
const FXC={
  pixelate:[['pixelSize','Piksel boyutu',{min:1,max:80,step:.5}],['gap','Boşluk',{min:0,max:40,step:.5}],
    ['threshold','Eşik',{min:-100,max:100}],['aspect','En/boy',{min:.25,max:4,step:.05,f2:1}]],
  halftone:[['dotSize','Nokta boyutu',{min:2,max:80,step:.5}],['gap','Boşluk',{min:0,max:40,step:.5}],
    ['contrast','Kontrast',{min:0,max:100}],['angle','Açı',{min:0,max:180}],
    ['blur','Yumuşatma',{min:0,max:20,step:.5}],['threshold','Eşik',{min:0,max:100}],
    ['bleed','Taşma',{min:0,max:20,step:.5}]],
  offset:[['amount','Kalınlık',{min:0,max:150}],['smooth','Yumuşatma',{min:0,max:100}],
    ['color','Renk',{col:1}],['fill','Dolu',{chk:1}]],
  glow:[['mode','Yön',{seg:[['outer','Dışa'],['inner','İçe']]}],['spread','Yayılma',{min:0,max:150}],
    ['opacity','Yoğunluk',{min:0,max:100,pct:1}],['choke','Boğma',{min:0,max:99}],
    ['autoColor','Mürekkep rengini kullan',{chk:1}],['color','Renk',{col:1}]],
  mask:[['index','Maske',{asset:'disp'}],['opacity','Yoğunluk',{min:0,max:100,pct:1}],
    ['contrast','Kontrast',{min:0,max:200}],['scale','Ölçek',{min:-100,max:100}],
    ['moveX','Yatay',{min:-100,max:100}],['moveY','Dikey',{min:-100,max:100}]],
  blur:[['blur','Yayılma',{min:0,max:60,step:.5}],['opacity','Yoğunluk',{min:0,max:100,pct:1}]],
  inkDensity:[['amount','Şiddet',{min:0,max:100}],['contrast','Kontrast',{min:0,max:100}]],
  paper:[['index','Doku',{asset:'paper'}],['opacity','Yoğunluk',{min:0,max:100,pct:1}],
    ['contrast','Kontrast',{min:0,max:200}],['scale','Ölçek',{min:-100,max:100}],
    ['moveX','Yatay',{min:-100,max:100}],['moveY','Dikey',{min:-100,max:100}]],
  ink:[['index','Doku',{asset:'ink'}],['opacity','Yoğunluk',{min:0,max:100,pct:1}],
    ['contrast','Kontrast',{min:0,max:200}],['scale','Ölçek',{min:-100,max:100}],
    ['moveX','Yatay',{min:-100,max:100}],['moveY','Dikey',{min:-100,max:100}]],
  grain:[['size','Tane boyutu',{min:.5,max:8,step:.1,f2:1}],['roughness','Sertlik',{min:0,max:100,pct:1}],
    ['amount','Yoğunluk',{min:0,max:100,pct:1}]],
  fisheye:[['intensity','Şiddet',{min:-200,max:100}]]
};
const FXNOTE={
  pixelate:'Hücrenin ortalama rengi kare olarak geri basılır. Yayılmadan önce çalışır.',
  halftone:'Döndürülmüş ızgarada, hücrenin doluluğuna göre büyüyen noktalar. '+
    '<b>Tram açıkken yayılma, kalınlık ve mürekkep rengi devre dışı kalır</b> — noktalar zaten son görüntü.',
  offset:'Şekli her yöne büyütüp altına koyar. Kalınlık büyükse harfler birbirine değer.',
  glow:'Silueti renklendirip bulanıklaştırır. Bulanıklık alfayı düşürdüğü için kazanç geri kaldırılır, '+
    'yoksa parlama soluk kalır. Boğma alt değerleri keser: daha sert bir hale.',
  mask:'Displacement haritalarının parlaklığı katmanı deler. Özgün araç da bu seti kullanıyor.',
  blur:'Tüm katmanı bulanıklaştırır; yoğunluk 100\'ün altındaysa keskin kopya geri karıştırılır.',
  inkDensity:'Yumuşak bir gürültü alanıyla mürekkebi yer yer seyreltir — eşit basmamış baskı.',
  paper:'Kâğıt dokusunu <i>çarparak</i> katar (koyultur).',
  ink:'Baskı dokusunu <i>ekran</i> kipinde katar (açar, mürekkebi seyreltir).',
  grain:'Film taneciği, bindirme kipinde.',
  fisheye:'Eliptik köşe eşlemesiyle büker. Negatif değerde şişer, pozitifte köşeler yuvarlanır.'
};
function fxPanel(L,p){
  if(!window.BleedFX)return;
  if(!p.fx)p.fx=[];
  const s=UI.sec('Efektler',p.fx.length?p.fx.filter(f=>f.on).length+'/'+p.fx.length+' açık':'yok');
  const add=h('div','ctl');
  add.appendChild(h('label',null,'Efekt ekle'));
  const sel=h('select');
  sel.appendChild(h('option',null,'— seç —'));
  BleedFX.TYPES.forEach(t=>{const o=h('option',null,BleedFX.NAME[t]);o.value=t;sel.appendChild(o);});
  sel.addEventListener('change',()=>{
    const t=sel.value;sel.value='';
    if(!t)return;
    p.fx.push(BleedFX.make(t));Doc.commit();changed();buildProps();
  });
  add.appendChild(sel);s.appendChild(add);

  p.fx.forEach((f,i)=>{
    const d=h('details','help fx');if(f._open)d.open=true;
    d.addEventListener('toggle',()=>{f._open=d.open;});
    d.appendChild(h('summary',null,(f.on?'':'◻ ')+BleedFX.NAME[f.type]));
    const b=h('div','helpbody');
    UI.check(b,'Açık',{get:()=>!!f.on,set:v=>{f.on=v;setTimeout(buildProps);}});
    (FXC[f.type]||[]).forEach(([k,lab,o])=>{
      if(o.chk)return UI.check(b,lab,{get:()=>!!f[k],set:v=>{f[k]=v;setTimeout(buildProps);}});
      if(o.col){
        if(f.type==='glow'&&f.autoColor)return;
        return UI.color(b,lab,{get:()=>f[k]||'#ffffff',set:v=>f[k]=v});
      }
      if(o.seg)return UI.seg(b,lab,o.seg.map(([v,t])=>({v,t})),{get:()=>f[k],set:v=>f[k]=v});
      if(o.asset){
        const n=Bleed.COUNT[o.asset];
        return UI.range(b,lab,{min:0,max:n-1,get:()=>f[k]|0,set:v=>f[k]=v,fmt:v=>(v+1)+'/'+n});
      }
      UI.range(b,lab,{min:o.min,max:o.max,step:o.step||1,
        get:()=>o.pct?Math.round((f[k]||0)*100):f[k],
        set:v=>f[k]=o.pct?v/100:v,
        fmt:o.pct?(v=>v+'%'):(o.f2?(v=>(+v).toFixed(2)):null)});
    });
    if(f.type==='grain')UI.btns(b,[{t:'Deseni değiştir ⚄',fn:()=>{f.seed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
    if(FXNOTE[f.type])UI.note(b,FXNOTE[f.type]);
    UI.btns(b,[
      {t:'↑',title:'Yukarı',fn:()=>{if(i>0){p.fx.splice(i-1,0,p.fx.splice(i,1)[0]);Doc.commit();changed();buildProps();}}},
      {t:'↓',title:'Aşağı',fn:()=>{if(i<p.fx.length-1){p.fx.splice(i+1,0,p.fx.splice(i,1)[0]);Doc.commit();changed();buildProps();}}},
      {t:'Kopyala',fn:()=>{p.fx.splice(i+1,0,Object.assign({},f,{id:f.type+'-'+Math.random().toString(36).slice(2,7)}));Doc.commit();changed();buildProps();}},
      {t:'Kaldır',cls:'danger',fn:()=>{p.fx.splice(i,1);Doc.commit();changed();buildProps();}}
    ]);
    d.appendChild(b);s.appendChild(d);
  });

  UI.help(s,'Efekt yığını nasıl çalışır?',
    '<p>Sıra önemli. <b>Pikselleştirme</b> ve <b>tram</b> ham çizimin üstünde, yayılma boru hattından '+
    '<i>önce</i> çalışır. Geri kalanı renklendirilmiş katmanın üstünde, şu sırayla: '+
    'kontur → parlama → maske → bulanıklık → mürekkep yoğunluğu → kâğıt → mürekkep dokusu → tanecik → balıkgözü. '+
    'Listedeki ok tuşları kendi sıranı kurmak için.</p>'+
    '<p>Özgün araçta kâğıt ve tanecik tüm posteri kaplıyor; burada bunlar bir <b>katman</b> efekti, '+
    'o yüzden doku uygulandıktan sonra katmanın kendi kapsamasına geri kırpılıyor. Yoksa doku katmanın '+
    'dikdörtgenini boyardı.</p>');
}

/* hazır görünümler: şablonların mürekkep kısmı.
   tipografiyi ellemiyoruz, o katmanın kendi işi; renk ve arka plan isteğe bağlı. */
let presetColor=true;
function presetPanel(L,p){
  if(!window.Presets)return;
  const full=Presets.list.filter(o=>!o.part),part=Presets.list.filter(o=>o.part);
  const s=UI.sec('Hazır görünüm',full.length+' birebir, '+part.length+' yaklaşık');
  const opts=[{v:'',t:'— seç —'}]
    .concat(full.map(o=>({v:o.k,t:o.t})))
    .concat(part.length?[{v:'--',t:'— yaklaşık (eksik katmanlar var) —',style:'color:#888'}]:[])
    .concat(part.map(o=>({v:o.k,t:o.t+' ~'})));
  UI.select(s,'Şablon',opts,{
    get:()=>p.preset||'',
    set:v=>{
      if(!Presets.find(v))return syncProps();   /* ayırıcı satır seçilirse geri dön */
      Presets.apply(L,v,{color:presetColor});Doc.commit();changed();setTimeout(buildProps);
    }
  });
  UI.check(s,'Şablonun rengini de al',{get:()=>presetColor,set:v=>presetColor=v});
  const cur=p.preset?Presets.find(p.preset):null;
  if(cur){
    const acts=[];
    if(cur.bg)acts.push({t:'Arka planı da al',fn:()=>{Doc.bg=cur.bg;Doc.transparent=false;$('tTransparent').checked=false;Doc.commit();changed();buildProps();}});
    if(acts.length)UI.btns(s,acts);
    if(cur.part)UI.note(s,'<b>'+cur.t+'</b> yaklaşık: özgün şablon ayrıca '+
      cur.part.map(t=>Presets.label(t)).join(', ')+' katmanlarını kullanıyor, onlar bizde henüz yok.');
    else UI.note(s,'<b>'+cur.t+'</b> birebir: bu şablonun kullandığı her ayarın motorda karşılığı var.');
  }
  UI.help(s,'Şablonlar ne getiriyor?',
    '<p>Bir şablon <b>her şeyi</b> birden taşır: yazı tipi, punto, harf aralığı, '+
    'en-boy oranı, renkler ve bir efekt yığını. Buraya yalnız <b>mürekkep ayarları</b> alındı — '+
    'senin yazın, yazı tipin ve yerleşimin korunur, üstüne o şablonun mürekkep karakteri geçer.</p>'+
    '<p>Sonundaki <b>~</b> işareti o şablonun bizde henüz olmayan bir katmana yaslandığını söyler '+
    '(tram, parlama, pikselleştirme, kâğıt dokusu gibi). Mürekkep kısmı doğru, ama tamamı değil. '+
    'İşaretsiz olanlar birebir yeniden üretilir.</p>'+
    '<p>Şablon seçtikten sonra kaydırıcılara dokunmak serbest; seçim yalnız <i>son uygulananı</i> gösterir.</p>');
}
function inkPanel(L){
  const on=()=>!!(L.ink&&L.ink.on);
  const P=()=>{if(!L.ink)L.ink=Object.assign({},Bleed.DEF);return L.ink;};
  const s=UI.sec('Mürekkep','Yayılma ve yıpranma');
  UI.check(s,'Mürekkep yayılması',{get:on,set:v=>{P().on=v;setTimeout(buildProps);}});
  if(!on()){
    UI.note(s,'Katmanın kapsama alanı bulanıklaştırılıp yeniden kesilir: köşeler yuvarlanır, '+
      'ince yerler kopar, yakın darbeler birleşir — mürekkebin kâğıda yayılması gibi. '+
      'Kapalıyken de aşağıdaki efektler tek tek kullanılabilir.');
    const q=P();
    presetPanel(L,q);
    fxPanel(L,q);
    return;
  }
  const p=P();
  presetPanel(L,p);
  UI.range(s,'Yayılma',{min:0,max:25,step:.5,get:()=>p.blur,set:v=>p.blur=v});
  UI.range(s,'Kalınlık',{min:-200,max:200,step:1,get:()=>p.thick,set:v=>p.thick=v});

  const g=UI.sec('Pürüz','Gürültüyle kenar bozma');
  UI.check(g,'Açık',{get:()=>!!p.grunge,set:v=>{p.grunge=v;setTimeout(buildProps);}});
  if(p.grunge){
    UI.range(g,'Pürüzlülük',{min:0,max:15,step:.5,get:()=>p.rough,set:v=>p.rough=v});
    UI.range(g,'Öteleme',{min:0,max:15,step:.5,get:()=>p.disp,set:v=>p.disp=v});
    UI.range(g,'Doku boyutu',{min:1,max:30,get:()=>Math.round(p.freq*100),set:v=>p.freq=v/100,fmt:v=>(v/100).toFixed(2)});
    UI.range(g,'Katman',{min:1,max:6,get:()=>p.oct,set:v=>p.oct=v});
    UI.btns(g,[{t:'Deseni değiştir ⚄',fn:()=>{p.seed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
  }

  const u=UI.sec('Düzensiz yayılma','Mürekkep her yerde aynı taşmaz');
  UI.check(u,'Açık',{get:()=>!!p.uneven,set:v=>{p.uneven=v;setTimeout(buildProps);}});
  if(p.uneven){
    UI.range(u,'Şiddet',{min:0,max:20,step:.5,get:()=>p.unAmt,set:v=>p.unAmt=v});
    UI.range(u,'Benek boyutu',{min:5.34,max:40.05,step:.01,get:()=>p.unScale,set:v=>p.unScale=v,fmt:v=>(+v).toFixed(1)});
    UI.range(u,'Kapsama',{min:0,max:100,get:()=>Math.round(p.unCov*100),set:v=>p.unCov=v/100,fmt:v=>v+'%'});
    UI.btns(u,[{t:'Deseni değiştir ⚄',fn:()=>{p.unSeed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
    UI.note(u,'Şişirilip bulanıklaştırılmış bir kopya, gürültü maskesiyle aslın üstüne karışır — '+
      'bazı yerler taşar, bazı yerler olduğu gibi kalır.');
  }

  const d=UI.sec('Yıpratma','Mürekkebi aşındır');
  UI.check(d,'Açık',{get:()=>!!p.dist,set:v=>{p.dist=v;setTimeout(buildProps);}});
  if(p.dist){
    UI.range(d,'Şiddet',{min:0,max:100,get:()=>p.distAmt,set:v=>p.distAmt=v});
    UI.range(d,'Karışım',{min:0,max:100,get:()=>Math.round(p.distMix*100),set:v=>p.distMix=v/100,fmt:v=>v+'%'});
    UI.range(d,'Benek boyutu',{min:10,max:400,get:()=>Math.round(p.distSize*100),set:v=>p.distSize=v/100,fmt:v=>(v/100).toFixed(2)+'×'});
    UI.range(d,'Yumuşatma',{min:0,max:10,step:.5,get:()=>p.distBlur,set:v=>p.distBlur=v});
    UI.range(d,'Boğma',{min:0,max:100,get:()=>p.choke,set:v=>p.choke=v,
      fmt:v=>v?v+'% (kenar korunur)':'kapalı'});
    UI.check(d,'İkinci alanla öbekle',{get:()=>!!p.dist2,set:v=>{p.dist2=v;setTimeout(buildProps);}});
    if(p.dist2){
      UI.range(d,'Öbek şiddeti',{min:0,max:100,get:()=>Math.round(p.dist2Amt*100),set:v=>p.dist2Amt=v/100,fmt:v=>v+'%'});
      UI.range(d,'Öbek boyutu',{min:5.34,max:40.05,step:.01,get:()=>p.dist2Size,set:v=>p.dist2Size=v,fmt:v=>(+v).toFixed(1)});
      UI.range(d,'Öbek karışımı',{min:0,max:100,get:()=>Math.round(p.dist2Mix*100),set:v=>p.dist2Mix=v/100,fmt:v=>v+'%'});
    }
    UI.btns(d,[{t:'Deseni değiştir ⚄',fn:()=>{p.distSeed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
    UI.note(d,'<b>Karışım</b> aşınmanın şiddetini değil <i>sıklığını</i> ayarlar: büyükse eşik düşer, '+
      'benek yoğunlaşır. <b>Boğma</b> aşınmayı mürekkebin içine çeker, kenarda temiz bir pay bırakır.');
  }

  const m=UI.sec('Büküm','Hazır haritayla ötele');
  UI.range(m,'Harita',{min:-1,max:Bleed.DISP_N-1,get:()=>p.map,set:v=>{p.map=v;setTimeout(buildProps);},
    fmt:v=>v<0?'kapalı':(v+1)+'/'+Bleed.DISP_N});
  if(p.map>=0){
    UI.range(m,'Yatay',{min:-150,max:150,get:()=>p.mapX,set:v=>p.mapX=v});
    UI.range(m,'Dikey',{min:-150,max:150,get:()=>p.mapY,set:v=>p.mapY=v});
    UI.range(m,'Kontrast',{min:0,max:300,get:()=>Math.round(p.mapCon*100),set:v=>p.mapCon=v/100,fmt:v=>(v/100).toFixed(2)});
    UI.check(m,'Haritayı ters çevir',{get:()=>!!p.mapInv,set:v=>p.mapInv=v});
  }

  const t=UI.sec('Doku','Mürekkep dokusu');
  UI.range(t,'Doku',{min:-1,max:Bleed.TEX_N-1,get:()=>p.tex,set:v=>{p.tex=v;setTimeout(buildProps);},
    fmt:v=>v<0?'kapalı':(v+1)+'/'+Bleed.TEX_N});
  if(p.tex>=0)UI.range(t,'Yoğunluk',{min:0,max:100,get:()=>Math.round(p.texOp*100),set:v=>p.texOp=v/100,fmt:v=>v+'%'});

  UI.help(t,'Mürekkep nasıl çalışır?',
    '<p>Katmanın <b>kapsama alanı</b> (harfin/şeklin doluluğu) önce ağır bulanıklaştırılır, '+
    'sonra neredeyse ikili bir <b>eşikle</b> yeniden kesilir. İşin tamamı bu iki adımda: bulanıklık '+
    'şekli yumuşak bir alana çevirir, eşik onu tekrar sert bir şekle döndürür. İnce yerler incelip kopar, '+
    'yakın darbeler tek lekede birleşir, köşeler yuvarlanır.</p>'+
    '<p>Eşik sabit genişlikte değil: geçişin genişliği <i>yerel eğimden</i> hesaplanır, böylece 25 px '+
    'bulanıklıktan sonra bile kenar ne yumuşar ne basamaklanır.</p>'+
    '<ul>'+
    '<li><b>Yayılma</b> bulanıklığın gücü — mürekkebin ne kadar dağıldığı.</li>'+
    '<li><b>Kalınlık</b> kesme noktasını taşır: artarsa harf şişer ve komşular birleşir, '+
    'azalırsa incelir ve kopmaya başlar.</li>'+
    '<li><b>Pürüz</b> kenarı fraktal gürültüyle yerel olarak öteler — elle basılmış izlenimi. '+
    '<i>Doku boyutu</i> küçükken iri dalga, büyükken ince titreşim verir.</li>'+
    '<li><b>Yıpratma</b> ayrı bir gürültü alanını eşikleyip mürekkepten çıkarır: eskimiş baskı, delikler.</li>'+
    '<li><b>Büküm</b> hazır gri haritalarla pikselleri öteler (su, kumaş, cam dokusu gibi).</li>'+
    '<li><b>Doku</b> mürekkebi gerçek bir baskı dokusuyla seyreltir.</li>'+
    '<li>Desen butonları tohumu değiştirir; aynı tohum hep aynı sonucu verir. '+
    'Ekranda önizleme en çok '+Bleed.MAXW+' px\'te hesaplanır, dışa aktarımda tam çözünürlük kullanılır.</li>'+
    '</ul>');

  fxPanel(L,p);
}

/* ---------- harf: optik aralık, şişme, karakter, tek harf düzenleme ---------- */
function letterPanel(L){
  const s=UI.sec('Harf','Tipografi ince ayarı');
  UI.range(s,'Optik aralık',{min:0,max:100,get:()=>L.optical||0,set:v=>{L.optical=v;L._run=null;}});
  UI.range(s,'Şişme',{min:0,max:100,get:()=>L.inflate||0,set:v=>L.inflate=v});
  UI.range(s,'Karakter',{min:0,max:100,get:()=>L.charVar||0,set:v=>L.charVar=v});
  const inScope=!!(E.letter&&E.letter.id===L.id);
  UI.btns(s,[
    {t:inScope?'Harf kapsamından çık':'Harfleri düzenle',cls:inScope?'':'',title:'L',fn:()=>{toggleLetters(L);}},
    {t:'Karakteri karıştır ⚄',fn:()=>{L.charSeed=Math.floor(Math.random()*1e5);Doc.commit();changed();}},
    {t:'Kaydırmaları sıfırla',cls:'danger',fn:()=>{Glyph.reset(L);Doc.commit();buildProps();changed();}}
  ]);
  UI.note(s,'<b>Optik aralık</b> yuvarlak ve diyagonal komşuları yaklaştırır. <b>Şişme</b> harfi kalınlaştırır — kapalı gözler dolmasın diye pay harf boyuyla sınırlı. <b>Karakter</b> her harfe tohumlu, tekrarlanabilir bir sapma verir.');
  if(!inScope)return;
  const b=Glyph.get(L,E.letter.i),i=E.letter.i;
  const gv=()=>(L.glyphs&&L.glyphs[i])||{dx:0,dy:0,sc:1,rot:0};
  const hd=UI.sec('Seçili harf',b?'“'+b.ch+'”  '+(Glyph.order(L).indexOf(i)+1)+'/'+Glyph.count(L):'');
  UI.nums(hd,[
    {t:'X',get:()=>gv().dx,set:v=>{Glyph.slot(L,i).dx=v;}},
    {t:'Y',get:()=>gv().dy,set:v=>{Glyph.slot(L,i).dy=v;}},
    {t:'Ölçek',step:.01,fmt:v=>(v==null?1:v).toFixed(2),get:()=>{const v=gv().sc;return v==null?1:v;},set:v=>{Glyph.slot(L,i).sc=Math.max(.05,v);}},
    {t:'Açı',get:()=>Math.round((gv().rot||0)*180/Math.PI),set:v=>{Glyph.slot(L,i).rot=v*Math.PI/180;}}
  ]);
  UI.btns(hd,[
    {t:'◀ Önceki',title:'[',fn:()=>{stepLetter(-1);buildProps();}},
    {t:'Sonraki ▶',title:']',fn:()=>{stepLetter(1);buildProps();}},
    {t:'Bu harfi sıfırla',fn:()=>{Glyph.reset(L,i);Doc.commit();buildProps();changed();}}
  ]);
  UI.note(hd,'Tuvalde harfi doğrudan sürükle · oklarla kaydır (Shift: 10 px) · <kbd>[</kbd> <kbd>]</kbd> harf değiştir · <kbd>Esc</kbd> çık');
}
/* ---------- hareket: kusursuz döngüler ---------- */
function motionPanel(L){
  const s=UI.sec('Hareket','Kusursuz döngü');
  UI.seg(s,null,Motion.KINDS.map(k=>({v:k.v,t:k.t,title:k.dur?k.dur+' saniyelik döngü':'Hareket yok'})),
    {get:()=>(L.mot&&L.mot.kind)||'none',set:v=>{
      if(v==='none')L.mot=null;
      else L.mot=Object.assign(Motion.def(),L.mot||{},{kind:v});
      setTimeout(buildProps);
    }},3);
  if(!L.mot||!L.mot.kind||L.mot.kind==='none'){
    UI.note(s,'Bir eğri seç: harfler döngü boyunca hareket eder, döngünün sonu başına dikişsiz bağlanır. Oynatmak için üstteki ⏵ ya da <kbd>Shift</kbd>+<kbd>Boşluk</kbd>.');
    return;
  }
  UI.range(s,'Şiddet',{min:0,max:150,get:()=>L.mot.amt,set:v=>L.mot.amt=v,fmt:v=>v+'%'});
  UI.range(s,'Harf gecikmesi',{min:0,max:100,get:()=>L.mot.stagger,set:v=>L.mot.stagger=v,fmt:v=>v+'%'});
  UI.btns(s,[
    {t:Motion.playing?'Durdur ⏸':'Oynat ⏵',fn:()=>{Motion.toggle();setTimeout(buildProps);},title:'Shift+Boşluk'},
    {t:'Başa al',fn:()=>{Motion.seek(0);}},
    {t:'Video indir',fn:exportVideo}
  ]);
  const vs=Motion.videoSize();
  UI.note(s,`Döngü <b>${Motion.duration()} saniye</b> · video ${vs.W}×${vs.H}, 60 fps, WebM (VP9). Harf gecikmesi sıfırsa tüm harfler birlikte hareket eder.`);
}
function imagePanel(L,s){
  UI.wide(s,'Arka planı kaldır ✦',()=>BG.begin(L),'accent');
  UI.wide(s,'İçeriğe duyarlı ölçekle',()=>openCAS(),'', 'Alt+Ctrl+Shift+C');
  cropControls(L,s);
  if(L.cut)UI.btns(s,[{t:'Maskeyi düzenle',fn:()=>BG.begin(L)},{t:'Boşluğu kırp',fn:()=>trimLayer(L)},{t:'Maskeyi kaldır',cls:'danger',fn:()=>{L.cut=null;L.matte=null;Doc.commit();buildProps();changed();}}]);
  UI.btns(s,[{t:'Sayfayı kapla',fn:()=>{coverDoc(L);Doc.commit();changed();syncProps();}},{t:'Sayfaya sığdır',fn:()=>{coverDoc(L,true);Doc.commit();changed();syncProps();}},
    {t:'Orijinal oran',fn:()=>{const b=L.cut||L.src;L.h=L.w*b.height/b.width;Doc.commit();changed();syncProps();}},{t:'Belgeyi görsele uydur',fn:()=>{const b=L.cut||L.src;L.rot=0;resizeDoc(b.width,b.height);L.w=b.width;L.h=b.height;L.x=Doc.w/2;L.y=Doc.h/2;Doc.commit();changed();}},
    {t:'PNG indir',fn:()=>exportLayer(L)}]);
  const a=UI.sec('Ayarlar');
  UI.range(a,'Parlaklık',{min:0,max:200,get:()=>L.adj.bri,set:v=>L.adj.bri=v,fmt:v=>v+'%'});
  UI.range(a,'Kontrast',{min:0,max:200,get:()=>L.adj.con,set:v=>L.adj.con=v,fmt:v=>v+'%'});
  UI.range(a,'Doygunluk',{min:0,max:300,get:()=>L.adj.sat,set:v=>L.adj.sat=v,fmt:v=>v+'%'});
  UI.range(a,'Ton',{min:-180,max:180,get:()=>L.adj.hue,set:v=>L.adj.hue=v,fmt:v=>v+'°'});
  UI.range(a,'Bulanıklık',{min:0,max:40,step:.5,get:()=>L.adj.blur,set:v=>L.adj.blur=v});
  UI.btns(a,[{t:'Ayarları sıfırla',fn:()=>{L.adj={bri:100,con:100,sat:100,hue:0,blur:0};Doc.commit();changed();syncProps();}}]);
  const f=UI.sec('Efekt');
  UI.seg(f,null,[{v:'none',t:'Yok'},{v:'duotone',t:'Duoton'},{v:'halftone',t:'Raster'},{v:'dither',t:'Dither'},{v:'threshold',t:'Eşik'},{v:'posterize',t:'Posterize'}],{get:()=>L.fx,set:v=>{L.fx=v;setTimeout(buildProps);}},3);
  if(L.fx!=='none'){
    UI.range(f,'Efekt dozu',{min:0,max:100,get:()=>L.fxAmt,set:v=>L.fxAmt=v});
    const row=h('div','row2');f.appendChild(row);
    UI.color(f,'Koyu ton',{get:()=>L.fxC[0],set:v=>L.fxC[0]=v});
    if(L.fx==='posterize')UI.color(f,'Orta ton',{get:()=>L.fxC[1],set:v=>L.fxC[1]=v});
    UI.color(f,'Açık ton',{get:()=>L.fxC[2],set:v=>L.fxC[2]=v});
  }
  const t=UI.sec('Renklendir','Çizimler ve logolar için');
  UI.check(t,'Tek renge boya',{get:()=>!!L.tint,set:v=>{L.tint=v?Doc.pal[2]:null;setTimeout(buildProps);}});
  if(L.tint)UI.color(t,null,{get:()=>L.tint,set:v=>L.tint=v});
}
/* ---------- görsel penceresi (kırpma) ---------- */
function cropControls(L,s){
  if(!L.crop){
    UI.btns(s,[{t:'Görsel penceresi ✂',title:'Çerçeveyi özgürce şekillendir, görsel ezilmeden kadrajlanır',fn:()=>Crop.begin(L)}]);
    return;
  }
  UI.btns(s,[
    {t:'Kadrajı ayarla',fn:()=>Crop.begin(L)},
    {t:'Odağı ortala',fn:()=>{L.crop.fx=.5;L.crop.fy=.5;Doc.commit();changed();syncProps();}},
    {t:'Pencereyi kapat',cls:'danger',fn:()=>Crop.off(L)}
  ]);
  UI.range(s,'Kadraj yakınlaşması',{min:100,max:800,get:()=>Math.round((L.crop.z||1)*100),set:v=>{L.crop.z=v/100;},fmt:v=>(v/100).toFixed(2)+'×'});
  UI.nums(s,[
    {t:'Odak X',step:.01,fmt:v=>v.toFixed(2),get:()=>L.crop.fx===undefined?.5:L.crop.fx,set:v=>L.crop.fx=Math.max(0,Math.min(1,v))},
    {t:'Odak Y',step:.01,fmt:v=>v.toFixed(2),get:()=>L.crop.fy===undefined?.5:L.crop.fy,set:v=>L.crop.fy=Math.max(0,Math.min(1,v))}
  ]);
  const r=Crop.rect&&L.crop?Doc.cropRect(L,L.cut||L.src):null;
  UI.note(s,(r?`Kadraj ${Math.round(r.w)}×${Math.round(r.h)} px · `:'')+'Çerçeve oranı değiştiğinde görsel ezilmez, kırpma kendini uyarlar. Her çıktı kendi odak noktasını saklar.');
}
function shapePanel(L,s){
  UI.select(s,'Tür',Doc.SHAPES.map(z=>({v:z.k,t:z.t})),{get:()=>L.kind,set:v=>{L.kind=v;const sp=Doc.SHAPES.find(z=>z.k===v);if(sp&&/^(Kare|Daire|Üçgen|Yıldız|Halka|Kemer|Güneş|Halkalar|Spiral|Çizgiler|Izgara|Dalga|Leke|Noktalar|Şekil)$/.test(L.name))L.name=sp.t;setTimeout(buildProps);}});
  UI.color(s,'Renk',{get:()=>L.fill,set:v=>L.fill=v});
  if(L.kind==='grid'||L.kind==='blobs')UI.color(s,'İkinci renk',{get:()=>L.fill2,set:v=>L.fill2=v});
  if(L.kind==='rect')UI.range(s,'Köşe yuvarlaklığı',{min:0,max:100,get:()=>L.radius,set:v=>L.radius=v});
  if(L.kind==='ring')UI.range(s,'Kalınlık',{min:2,max:100,get:()=>L.radius||30,set:v=>L.radius=v});
  if(Doc.PATTERNS.has(L.kind))UI.btns(s,[{t:'Yeniden karıştır ⚄',fn:()=>{L.seed=Math.floor(Math.random()*1e5);Doc.commit();changed();}}]);
}
function arrangePanel(L){
  const s=UI.sec('Düzen');
  UI.nums(s,[{t:'X',get:()=>L.x-L.w/2,set:v=>L.x=v+L.w/2},{t:'Y',get:()=>L.y-L.h/2,set:v=>L.y=v+L.h/2},
    {t:'G',get:()=>L.w,set:v=>{if(L.type==='text'){L.autoW=false;L.boxW=Math.max(4,v);Doc.syncText(L);}else L.w=Math.max(1,v);}},
    {t:'Y',get:()=>L.h,set:v=>{if(L.type!=='text')L.h=Math.max(1,v);}}]);
  UI.nums(s,[
    {t:'Sağ',get:()=>Doc.w-(L.x+L.w/2),set:v=>L.x=Doc.w-v-L.w/2},
    {t:'Alt',get:()=>Doc.h-(L.y+L.h/2),set:v=>L.y=Doc.h-v-L.h/2},
    {t:'Mrk X',get:()=>L.x,set:v=>L.x=v},
    {t:'Mrk Y',get:()=>L.y,set:v=>L.y=v}
  ]);
  UI.range(s,'Açı',{min:-180,max:180,get:()=>{let d=L.rot*180/Math.PI;d=((d+180)%360+360)%360-180;return Math.round(d);},set:v=>L.rot=v*Math.PI/180,fmt:v=>v+'°'});
  const al=h('div','toggles t6');s.appendChild(al);
  [['l','al','Sola'],['c','ac','Yatay ortala'],['r','ar','Sağa'],['t','at','Üste'],['m','am','Dikey ortala'],['b','ab','Alta']].forEach(([k,ic,t])=>{const b=h('button','toggle',ICON[ic]);b.type='button';b.title=t+' (sayfaya)';b.addEventListener('click',()=>alignTo(L,k));al.appendChild(b);});
  UI.btns(s,[{t:'Sayfada ortala',fn:()=>{L.x=Doc.w/2;L.y=Doc.h/2;Doc.commit();changed();syncProps();}},
    {t:'↔ Çevir',fn:()=>{L.flipX=!L.flipX;Doc.commit();changed();}},{t:'↕ Çevir',fn:()=>{L.flipY=!L.flipY;Doc.commit();changed();}},
    {t:'Öne',fn:()=>reorder(L,'up'),title:'Ctrl+]'},{t:'Arkaya',fn:()=>reorder(L,'down'),title:'Ctrl+['},{t:'En öne',fn:()=>reorder(L,'top')},{t:'En arkaya',fn:()=>reorder(L,'bottom')}]);
  const v=UI.sec('Görünüm');
  UI.range(v,'Opaklık',{min:0,max:100,get:()=>Math.round(L.opacity*100),set:v=>L.opacity=v/100,fmt:v=>v+'%'});
  UI.select(v,'Karışım',BLENDS,{get:()=>L.blend,set:x=>L.blend=x});
  UI.range(v,'Gölge',{min:0,max:100,get:()=>L.shadow,set:x=>L.shadow=x});
  UI.btns(v,[{t:'Çoğalt',fn:()=>duplicate(L),title:'Ctrl+D · Alt+sürükle'},{t:L.locked?'Kilidi aç':'Kilitle',fn:()=>{L.locked=!L.locked;Doc.commit();buildProps();changed();}},{t:'Sil',cls:'danger',fn:()=>remove(L),title:'Delete'}]);
}
const fontsAsked=new Set();
function loadFont(L){
  const k=Doc.fontStr(L,60);if(fontsAsked.has(k)||!document.fonts)return;fontsAsked.add(k);
  document.fonts.load(k,'ŞĞİÖÇÜAa').then(()=>{
    Doc.layers.forEach(l=>{if(l.type==='text'&&l.font===L.font){l._lay=null;Doc.syncText(l);}});
    if(window.Split)Split.dropCache(); /* harf kutuları yeni yazı tipiyle yeniden ölçülmeli */
    request();if(editing)placeEditor();
  },()=>{});
}

/* ---------- katmanlar listesi ---------- */
const EYE='<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const LOCK='<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
let dragRow=null,thumbs=new Map();
function thumbFor(L){
  if(L.type==='text')return'<span style="font-family:&quot;'+L.font+'&quot;;color:'+L.color+'">T</span>';
  const c=document.createElement('canvas'),s=Math.min(28/L.w,28/L.h);c.width=Math.max(1,Math.round(L.w*s));c.height=Math.max(1,Math.round(L.h*s));
  const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.scale(s,s);
  const T=Object.assign({},L,{x:0,y:0,rot:0,opacity:1,blend:'source-over',shadow:0});
  if(L.type==='image'){const b=L.cut||L.src;x.drawImage(b,-L.w/2,-L.h/2,L.w,L.h);}else Doc.drawLayer(x,T,s);
  return c;
}
function renderLayers(){
  layersDirty=false;
  const ul=$('layerList');ul.innerHTML='';
  $('layerCount').textContent=Doc.layers.length?Doc.layers.length+' katman':'';
  for(let i=Doc.layers.length-1;i>=0;i--){
    const L=Doc.layers[i],li=h('li');li.dataset.id=L.id;li.draggable=true;
    li.classList.toggle('on',L.id===E.sel);li.classList.toggle('hidden',!L.visible);
    const eye=h('button','lbtn'+(L.visible?'':' off'),EYE);eye.title=L.visible?'Gizle':'Göster';
    eye.addEventListener('click',ev=>{ev.stopPropagation();L.visible=!L.visible;Doc.commit();changed();});
    const th=h('div','lthumb');const t=thumbFor(L);if(typeof t==='string')th.innerHTML=t;else th.appendChild(t);
    const nm=h('div','lname');nm.textContent=L.name||L.type;nm.title='Yeniden adlandırmak için çift tıkla';
    nm.addEventListener('dblclick',ev=>{ev.stopPropagation();const inp=h('input');inp.type='text';inp.value=L.name;nm.innerHTML='';nm.appendChild(inp);inp.focus();inp.select();
      const done=()=>{L.name=inp.value.trim()||L.name;Doc.commit();layersDirty=true;request();if(!E.mode)buildProps();};
      inp.addEventListener('blur',done);inp.addEventListener('keydown',k=>{if(k.key==='Enter')inp.blur();if(k.key==='Escape'){inp.value=L.name;inp.blur();}});});
    const lk=h('button','lbtn lock'+(L.locked?' locked':' off'),LOCK);lk.title=L.locked?'Kilidi aç':'Kilitle';
    lk.addEventListener('click',ev=>{ev.stopPropagation();L.locked=!L.locked;Doc.commit();changed();if(!E.mode)buildProps();});
    li.append(eye,th,nm,lk);
    li.addEventListener('click',()=>{if(E.mode)return;select(L.id);});
    li.addEventListener('dragstart',ev=>{dragRow=L.id;li.classList.add('dragging');ev.dataTransfer.effectAllowed='move';try{ev.dataTransfer.setData('text/plain',L.id);}catch(_){}});
    li.addEventListener('dragend',()=>{dragRow=null;li.classList.remove('dragging');});
    li.addEventListener('dragover',ev=>{if(!dragRow)return;ev.preventDefault();const r=li.getBoundingClientRect(),top=ev.clientY<r.top+r.height/2;li.classList.toggle('over-top',top);li.classList.toggle('over-bot',!top);});
    li.addEventListener('dragleave',()=>li.classList.remove('over-top','over-bot'));
    li.addEventListener('drop',ev=>{
      ev.preventDefault();li.classList.remove('over-top','over-bot');if(!dragRow||dragRow===L.id)return;
      const r=li.getBoundingClientRect(),top=ev.clientY<r.top+r.height/2;
      const M=Doc.find(dragRow),a=Doc.layers;a.splice(a.indexOf(M),1);
      let j=a.indexOf(L);if(top)j+=1; /* listede üst = yığında yukarı */
      a.splice(j,0,M);Doc.commit();changed();
    });
    ul.appendChild(li);
  }
  if(!Doc.layers.length)ul.innerHTML='<li class="muted" style="cursor:default">Henüz katman yok</li>';
}

/* ---------- CAS kısayolu ---------- */
function openCAS(){
  if(E.mode&&E.mode.name==='cas')return;
  let L=sel();
  if(!L||L.type!=='image'){L=[...Doc.layers].reverse().find(l=>l.type==='image'&&l.visible);if(L)select(L.id);}
  if(!L){App.toast('Önce bir görsel ekle');return;}
  if(E.mode)E.mode.cancel&&E.mode.cancel();
  CAS.begin(L);
}

/* ---------- API (modlar için) ---------- */
const api={
  toScreen,toDoc,toLocal,fromLocal,corners,request,
  get zoom(){return E.zoom;},get dpr(){return dpr;},
  /* ctx'i katmanın yerel koordinatına (ekran) çevir */
  layerTransform(c,L){const p=toScreen(L.x,L.y);c.translate(p.x,p.y);c.rotate(L.rot);c.scale(E.zoom*(L.flipX?-1:1),E.zoom*(L.flipY?-1:1));},
  /* belge noktası → katman kaynağı pikseli (u,v) */
  toSource(L,dp,w,h){const q=toLocal(L,dp);let u=(q.x/L.w+.5)*w,v=(q.y/L.h+.5)*h;if(L.flipX)u=w-u;if(L.flipY)v=h-v;return{x:u,y:v};},
  status(html){$('status').innerHTML=html||'';},
  get lastPtr(){return lastPtr;}
};

/* ---------- başlatma ---------- */
function rand(){
  const k=pickR(['swiss','brutal','center','vertical','repeat','corner']);
  const pal=pickR(Doc.PALETTES),f=pickR(Doc.FONTS.filter(f=>f[0]!=='IBM Plex Mono'&&!(f[0]==='Inter'&&f[1]==='400')));
  Doc.seed=Math.floor(Math.random()*1e5);
  Doc.applyPalette(pal);
  Doc.glitch=Math.random()<.3?Math.round(Math.random()*40):0;Doc.grain=Math.round(Math.random()*36);
  Doc.layers.forEach(L=>{if(L.type==='image'&&Math.random()<.6){L.fx=pickR(['none','duotone','halftone','dither','threshold','posterize']);L.fxAmt=Math.round(20+Math.random()*60);}});
  Doc.applyTemplate(k,{font:f,size:.85+Math.random()*.3});
  Doc.layers.filter(l=>l.tpl&&l.type==='text'&&l.role&&l.role.startsWith('title')).forEach(l=>{
    l.style=pickR(['fill','fill','fill','outline','mix']);if(Math.random()<.25)l.color=Doc.pal[2];if(Math.random()<.2)l.blend=pickR(['difference','exclusion']);loadFont(l);
  });
  E.sel=null;Doc.commit();buildProps();changed();
}
Object.assign(E,{
  init(){
    stage=$('stage');cv=$('view');ctx=cv.getContext('2d');off=document.createElement('canvas');offx=off.getContext('2d');props=$('props');
    stage.addEventListener('pointerdown',onDown);
    stage.addEventListener('pointermove',onMove);
    stage.addEventListener('pointerup',onUp);stage.addEventListener('pointercancel',onUp);
    stage.addEventListener('pointerleave',()=>{if(hoverId){hoverId=null;request();}if(E.mode&&E.mode.leave)E.mode.leave(api);});
    stage.addEventListener('dblclick',e=>{
      if(E.mode||E.tool==='pen')return;
      const p=evPos(e),L=hitTest(toDoc(p.x,p.y));
      if(L&&L.type==='text')startEdit(L);
      else if(L&&L.type==='image'&&!L.locked&&e.altKey)BG.begin(L);
    });
    stage.addEventListener('wheel',e=>{
      e.preventDefault();
      const p=evPos(e);
      if(e.ctrlKey||e.metaKey){setZoom(E.zoom*Math.exp(-e.deltaY*.0025),p.x,p.y);}
      else if(e.altKey){setZoom(E.zoom*(e.deltaY<0?1.12:1/1.12),p.x,p.y);}
      else{E.px-=e.shiftKey?e.deltaY:e.deltaX;E.py-=e.shiftKey?0:e.deltaY;viewChanged();}
    },{passive:false});
    const ta=$('textEdit');
    ta.addEventListener('input',()=>{if(!editing)return;editing.L.text=ta.value;Doc.syncText(editing.L);placeEditor();request();syncProps();});
    ta.addEventListener('blur',()=>setTimeout(()=>{if(editing&&document.activeElement!==ta)endEdit();},0));
    ta.addEventListener('pointerdown',e=>e.stopPropagation());
    document.addEventListener('keydown',onKey);
    document.addEventListener('keyup',e=>{if(e.code==='Space'){E.spaceDown=false;stage.classList.remove('panning');}});
    window.addEventListener('blur',()=>{E.spaceDown=false;stage.classList.remove('panning');});
    document.querySelectorAll('.tool[data-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
    $('rBg').addEventListener('click',()=>{if(E.mode&&E.mode.name==='bg')return;const L=sel();if(L&&L.type==='image'){if(E.mode)E.mode.cancel();BG.begin(L);}});
    $('rCas').addEventListener('click',openCAS);
    $('tUndo').addEventListener('click',undo);$('tRedo').addEventListener('click',redo);
    $('tZoomIn').addEventListener('click',()=>setZoom(E.zoom*1.25));$('tZoomOut').addEventListener('click',()=>setZoom(E.zoom/1.25));$('tZoom').addEventListener('click',fit);
    $('tPng').addEventListener('click',()=>exportDoc('image/png'));$('tJpg').addEventListener('click',()=>exportDoc('image/jpeg'));
    $('tSvg').addEventListener('click',exportSVG);
    $('tVid').addEventListener('click',exportVideo);
    $('tZip').addEventListener('click',()=>Out.pack({mult:+$('tMult').value}));
    $('tTransparent').addEventListener('change',e=>{Doc.transparent=e.target.checked;Doc.commit();if(!sel()&&!E.mode)buildProps();request();});
    $('tRandom').addEventListener('click',()=>{if(E.mode)return;rand();});
    /* sürükle-bırak & yapıştır */
    stage.addEventListener('dragover',e=>{if(dragRow)return;e.preventDefault();stage.classList.add('dragover');});
    stage.addEventListener('dragleave',()=>stage.classList.remove('dragover'));
    stage.addEventListener('drop',e=>{
      if(dragRow)return;e.preventDefault();stage.classList.remove('dragover');
      const fs=[...(e.dataTransfer.files||[])].filter(f=>/^image\//.test(f.type));if(!fs.length)return;
      const p=evPos(e),dp=toDoc(p.x,p.y);
      fs.forEach((f,i)=>App.loadFile(f).then(img=>{if(E.mode)E.mode.cancel();addImage(img,{x:dp.x+i*30,y:dp.y+i*30});},()=>App.toast('Görsel açılamadı')));
    });
    window.addEventListener('paste',e=>{
      const tag=(e.target.tagName||'').toLowerCase();if(tag==='input'||tag==='textarea')return;
      const it=[...((e.clipboardData||{}).items||[])].find(i=>i.type.startsWith('image/'));
      if(it){e.preventDefault();App.loadFile(it.getAsFile()).then(img=>{img._name='Yapıştırılan';addImage(img);});return;}
      if(clip&&!E.mode){const c=Doc.cloneLayer(clip);c.id='L'+Math.random().toString(36).slice(2,9);c.tpl=false;c.x+=20;c.y+=20;clip=Doc.cloneLayer(c);add(c);}
    });
    new ResizeObserver(()=>{const r=stage.getBoundingClientRect();if(!E._rw){E._rw=r.width;E._rh=r.height;}E.px+=(r.width-E._rw)/2;E.py+=(r.height-E._rh)/2;E._rw=r.width;E._rh=r.height;request();}).observe(stage);
    /* doku/harita görseli sonradan gelirse o kareyi yeniden çiz */
    if(window.Bleed)Bleed.onAssetLoad(()=>request());
  },
  start(){
    /* boş ve temiz sayfayla açılıyoruz: hazır poster her aracı aynı ekran gibi gösteriyordu.
       Şablonlar Poster düzeninde, "Şaşırt beni" de yerinde duruyor. */
    Doc.commit();fitIfSize();buildProps();updateRail();
    Doc.FONTS.forEach(f=>loadFont({font:f[0],weight:f[1],italic:f[2]==='italic'}));
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{
      Doc.layers.forEach(l=>{if(l.type==='text'){l._lay=null;Doc.syncText(l,true);}});
      /* yazı tipleri sonradan geldiyse şablonu doğru ölçülerle yeniden kur */
      if(Doc.tplName&&Doc.layers.length&&Doc.layers.every(l=>l.tpl)){Doc.applyTemplate(Doc.tplName,{font:currentFont()});Doc.commit();}
      request();});
    request();
  },
  request,setMode,setTool,applyTool,select,addImage,buildProps,syncProps,commit:()=>Doc.commit(),
  refit(){lastSize='';fitIfSize();},
  afterOpen(){E.sel=null;E.letter=null;lastSize='';fitIfSize();buildProps();updateRail();layersDirty=true;request();},
  letters(){return E.letter;},
  toggleLetters(){const L=sel();if(L)toggleLetters(L);},
  resizeDoc,
  get api(){return api;},
  selected:sel,fit,
  panning(){return E.spaceDown||(drag&&drag.type==='pan');},
  layersChanged(){layersDirty=true;request();}
});
window.Editor=E;
})();
