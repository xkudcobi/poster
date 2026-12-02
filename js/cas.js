/* POSTER — İçeriğe Duyarlı Ölçekle (Content-Aware Scale, Photoshop Alt+Ctrl+Shift+C)
   Artık sayfanın üzerinde, seçili görsel katmanında çalışır.
   Yöntem: ileri-enerjili (forward energy) dikiş oyma (seam carving).
   Her eksen için bir kez "dikiş sırası haritası" hesaplanır: her pikselin kaçıncı dikişte atıldığı.
   Böylece hedef boyut değiştikçe sonuç anında üretilir. Harita bir Web Worker'da hesaplanır. */
(function(){
const $=id=>document.getElementById(id);
const MAXL=1000;           /* çalışma çözünürlüğü (uzun kenar) */
const SEAM_FRAC=.75;       /* en fazla genişliğin %75i kadar dikiş */
const PROT=1e6,REM=-1e6,SKIN=8e3;

/* ---------- çekirdek (worker'da da çalışır) ---------- */
function carveMapCore(d,post){
  const g=d.gray,bs=d.bias,w=d.w,h=d.h,earlyStop=d.earlyStop;
  const N=w*h,origX=new Int32Array(N),order=new Int32Array(N).fill(2147483647);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)origX[y*w+x]=x;
  const M=new Float64Array(N),back=new Int8Array(N),seam=new Int32Array(h);
  let neg=0;if(earlyStop)for(let i=0;i<N;i++)if(bs[i]<0)neg++;
  let cw=w,done=0,t0=Date.now();
  const lim=Math.min(d.maxSeams,w-2);
  for(let s=0;s<lim;s++){
    for(let x=0;x<cw;x++)M[x]=bs[x];
    const last=cw-1;
    for(let y=1;y<h;y++){
      const r=y*w,pr=r-w;
      for(let x=0;x<cw;x++){
        const L=x>0?x-1:x,R=x<last?x+1:x;
        const gl=g[r+L],gr=g[r+R],gu=g[pr+x];
        const cU=gr>gl?gr-gl:gl-gr;
        let best=M[pr+x]+cU,dir=0;
        if(x>0){const v=M[pr+x-1]+cU+(gu>gl?gu-gl:gl-gu);if(v<best){best=v;dir=-1;}}
        if(x<last){const v=M[pr+x+1]+cU+(gu>gr?gu-gr:gr-gu);if(v<best){best=v;dir=1;}}
        M[r+x]=best+bs[r+x];back[r+x]=dir;
      }
    }
    const lr=(h-1)*w;let bx=0,bv=Infinity;
    for(let x=0;x<cw;x++){if(M[lr+x]<bv){bv=M[lr+x];bx=x;}}
    for(let y=h-1;y>=0;y--){seam[y]=bx;if(y>0)bx+=back[y*w+bx];}
    for(let y=0;y<h;y++){
      const r=y*w,x=seam[y];
      order[r+origX[r+x]]=s;
      if(earlyStop&&bs[r+x]<0)neg--;
      g.copyWithin(r+x,r+x+1,r+cw);bs.copyWithin(r+x,r+x+1,r+cw);origX.copyWithin(r+x,r+x+1,r+cw);
    }
    cw--;done=s+1;
    if(earlyStop&&neg<=0)break;
    if(post&&Date.now()-t0>180){t0=Date.now();post({type:'progress',done,order:order.slice()});}
  }
  return{done,order};
}
let workerURL=null;
try{
  const src=carveMapCore.toString()+';self.onmessage=function(e){var r=carveMapCore(e.data,function(m){self.postMessage(m);});self.postMessage({type:"done",done:r.done,order:r.order},[r.order.buffer]);};';
  workerURL=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
}catch(_){}
function runMap(params,onProgress){
  let wk=null,cancelled=false;
  const promise=new Promise((res,rej)=>{
    try{
      if(!workerURL)throw 0;
      wk=new Worker(workerURL);
      wk.onmessage=e=>{const m=e.data;if(m.type==='progress')onProgress&&onProgress(m);else{wk.terminate();res(m);}};
      wk.onerror=err=>{wk.terminate();rej(err);};
      wk.postMessage(params,[params.gray.buffer,params.bias.buffer]);
    }catch(_){
      setTimeout(()=>{if(cancelled)return;const r=carveMapCore(params,null);res({done:r.done,order:r.order});},30);
    }
  });
  return{promise,cancel(){cancelled=true;if(wk)wk.terminate();}};
}

/* ---------- yardımcılar ---------- */
/* RGBA (premultiply'sız) iki pikselin ortalaması */
const avg=(a,b)=>(((a&0xfefefefe)>>>1)+((b&0xfefefefe)>>>1))>>>0;
function carve(arr,w,h,order,k){
  if(!k)return arr;
  const isPx=arr instanceof Uint32Array;
  if(k<0){
    const r=-k,out=new arr.constructor((w-r)*h);let o=0;
    for(let i=0,n=w*h;i<n;i++)if(order[i]>=r)out[o++]=arr[i];
    return out;
  }
  const out=new arr.constructor((w+k)*h);let o=0;
  for(let y=0;y<h;y++){
    const r=y*w;
    for(let x=0;x<w;x++){
      const i=r+x,v=arr[i];out[o++]=v;
      if(order[i]<k)out[o++]=isPx?avg(v,arr[x<w-1?i+1:i]):v;
    }
  }
  return out;
}
function transpose(arr,w,h){
  const out=new arr.constructor(w*h);
  for(let y=0;y<h;y++){const r=y*w;for(let x=0;x<w;x++)out[x*h+y]=arr[r+x];}
  return out;
}
const isSkin=(r,g,b)=>r>95&&g>40&&b>20&&r>g&&r>b&&(r-g)>15&&(Math.max(r,g,b)-Math.min(r,g,b))>15;
/* gri ton × alfa: şeffaf bölgeler düz kalır, önce onlar oyulur */
function grayOf(px){
  const g=new Float32Array(px.length);
  for(let i=0;i<px.length;i++){const v=px[i];g[i]=(.299*(v&255)+.587*((v>>>8)&255)+.114*((v>>>16)&255))*((v>>>24)/255);}
  return g;
}
function biasOf(px,mask,skin){
  const b=new Float32Array(px.length);
  for(let i=0;i<px.length;i++){
    const m=mask[i];
    if(m===1)b[i]=PROT;else if(m===-1)b[i]=REM;
    else if(skin){const v=px[i];if((v>>>24)>40&&isSkin(v&255,(v>>>8)&255,(v>>>16)&255))b[i]=SKIN;}
  }
  return b;
}
function pxToCanvas(px,w,h,canvas){
  const c=canvas||document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer,px.byteOffset,px.length*4),w,h),0,0);
  return c;
}

/* ---------- durum ---------- */
const C={L:null,src:null,srcCanvas:null,mask:null,maskVer:0,skin:false,amt:1,wPct:100,hPct:100,lock:false,
  brush:'off',size:40,jobs:{v:null,h:null},A:null,result:document.createElement('canvas'),tw:0,th:0,busy:false,
  base:null,orig:null,resultKey:''};
let maskC,mctx,rq=false,hTimer=0,cursorAt=null;

function setSource(img,opts){
  opts=opts||{};
  const iw=img.width,ih=img.height;
  const s=Math.min(1,MAXL/Math.max(iw,ih)),w=Math.max(8,Math.round(iw*s)),h=Math.max(8,Math.round(ih*s));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.imageSmoothingQuality='high';x.drawImage(img,0,0,w,h);
  const data=x.getImageData(0,0,w,h).data;
  C.src={w,h,px:new Uint32Array(data.buffer.slice(0))};C.srcCanvas=c;
  C.mask=opts.mask&&opts.mask.length===w*h?opts.mask:new Int8Array(w*h);
  C.maskVer++;C.A=null;C.resultKey='';
  redrawMask();
  startV();
}
function cancelJob(ax){const j=C.jobs[ax];if(j&&j.handle)j.handle.cancel();C.jobs[ax]=null;}
function startV(){
  cancelJob('v');cancelJob('h');
  const s=C.src,key='v'+C.maskVer+(C.skin?'s':'');
  const job={key,order:null,done:0,running:true};
  job.handle=runMap({gray:grayOf(s.px),bias:biasOf(s.px,C.mask,C.skin),w:s.w,h:s.h,maxSeams:Math.floor(s.w*SEAM_FRAC)},m=>{
    if(C.jobs.v!==job)return;job.order=m.order;job.done=m.done;request();
  });
  job.handle.promise.then(m=>{if(C.jobs.v!==job)return;job.order=m.order;job.done=m.done;job.running=false;request();},()=>{job.running=false;});
  C.jobs.v=job;
}
function startH(A){
  cancelJob('h');
  const job={key:A.key,order:null,done:0,running:true};
  const tp=transpose(A.px,A.w,A.h),tm=transpose(A.mask,A.w,A.h);
  job.handle=runMap({gray:grayOf(tp),bias:biasOf(tp,tm,C.skin),w:A.h,h:A.w,maxSeams:Math.floor(A.h*SEAM_FRAC)},m=>{
    if(C.jobs.h!==job)return;job.order=m.order;job.done=m.done;request();
  });
  job.handle.promise.then(m=>{if(C.jobs.h!==job)return;job.order=m.order;job.done=m.done;job.running=false;request();},()=>{job.running=false;});
  C.jobs.h=job;
}
/* hedef boyutta sonucu üret */
function compute(){
  const s=C.src,tw=Math.max(8,Math.round(s.w*C.wPct/100)),th=Math.max(8,Math.round(s.h*C.hPct/100));
  C.tw=tw;C.th=th;
  const v=C.jobs.v;let k=Math.round((tw-s.w)*C.amt);
  const vd=v&&v.order?v.done:0;
  k=Math.max(-vd,Math.min(vd,k));
  const akey=(v?v.key:'x')+':'+k+':'+vd;
  if(!C.A||C.A.key!==akey){
    C.A=k===0?{key:akey,px:s.px,mask:C.mask,w:s.w,h:s.h}
      :{key:akey,px:carve(s.px,s.w,s.h,v.order,k),mask:carve(C.mask,s.w,s.h,v.order,k),w:s.w+k,h:s.h};
  }
  const A=C.A;
  let px=A.px,bw=A.w,bh=A.h;
  const kh0=Math.round((th-s.h)*C.amt),wantH=kh0!==0;
  const hj=C.jobs.h;
  if(wantH&&(!hj||hj.key!==A.key)){clearTimeout(hTimer);hTimer=setTimeout(()=>{if(C.A===A)startH(A);},140);}
  let khUsed=0;
  if(wantH&&hj&&hj.key===A.key&&hj.order){
    let kh=Math.max(-hj.done,Math.min(hj.done,kh0));
    if(kh){const t=transpose(A.px,A.w,A.h),tc=carve(t,A.h,A.w,hj.order,kh);bh=A.h+kh;px=transpose(tc,bh,A.w);khUsed=kh;}
  }
  const key=A.key+'|'+khUsed+'|'+(hj?hj.done:0)+'|'+tw+'x'+th;
  if(key===C.resultKey)return C.result;
  C.resultKey=key;
  const tmp=pxToCanvas(px,bw,bh);
  const R=C.result;R.width=tw;R.height=th;
  const rx=R.getContext('2d');rx.imageSmoothingQuality='high';rx.drawImage(tmp,0,0,tw,th);
  Doc.bid(R);R._bid=Math.random().toString(36).slice(2);
  return R;
}
function request(){if(rq)return;rq=true;requestAnimationFrame(()=>{rq=false;if(!C.L)return;updateStatus();syncPx();Editor.request();});}
function updateStatus(){
  const v=C.jobs.v,h=C.jobs.h,s=C.src;let parts=[];
  if(C.busy)parts.push('Nesne kaldırılıyor…');
  if(v&&v.running){const p=Math.round(100*v.done/Math.max(1,Math.floor(s.w*SEAM_FRAC)));parts.push(`Dikey dikişler %${p}`);}
  if(h&&h.running&&C.A){const p=Math.round(100*h.done/Math.max(1,Math.floor(C.A.h*SEAM_FRAC)));parts.push(`Yatay dikişler %${p}`);}
  if(!parts.length){Editor.api.status('');return;}
  const p=v&&v.running?v.done/Math.max(1,Math.floor(s.w*SEAM_FRAC)):h&&h.running?h.done/Math.max(1,Math.floor(C.A.h*SEAM_FRAC)):.5;
  Editor.api.status(parts.join(' · ')+`<span class="bar"><i style="width:${Math.round(p*100)}%"></i></span>`);
}
function syncPx(){if(!C.src)return;$('cWpx').textContent=Math.round(C.src.w*C.wPct/100)+' px';$('cHpx').textContent=Math.round(C.src.h*C.hPct/100)+' px';}

/* ---------- maske ---------- */
function redrawMask(){
  const s=C.src;maskC.width=s.w;maskC.height=s.h;
  const img=mctx.createImageData(s.w,s.h),d=img.data;
  for(let i=0;i<C.mask.length;i++){
    const m=C.mask[i];if(!m)continue;
    if(m===1){d[i*4]=0;d[i*4+1]=224;d[i*4+2]=122;}else{d[i*4]=255;d[i*4+1]=45;d[i*4+2]=85;}
    d[i*4+3]=255;
  }
  mctx.putImageData(img,0,0);
}
let painting=false,last=null,maskTouched=false;
function brushR(){const L=C.L;return C.size/2/(Editor.api.zoom*L.w/C.src.w);}
function paintAt(p){
  const s=C.src,r=brushR(),val=C.brush==='protect'?1:C.brush==='remove'?-1:0;
  const seg=last?Math.max(1,Math.ceil(Math.hypot(p.x-last.x,p.y-last.y)/(r*.4))):1;
  for(let k=1;k<=seg;k++){
    const t=k/seg,cx=last?last.x+(p.x-last.x)*t:p.x,cy=last?last.y+(p.y-last.y)*t:p.y;
    const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(s.w-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(s.h-1,Math.ceil(cy+r));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if((x-cx)**2+(y-cy)**2<=r*r)C.mask[y*s.w+x]=val;
    mctx.globalCompositeOperation=val?'source-over':'destination-out';
    mctx.fillStyle=val===1?'rgb(0,224,122)':'rgb(255,45,85)';
    mctx.beginPath();mctx.arc(cx,cy,r,0,Math.PI*2);mctx.fill();
  }
  mctx.globalCompositeOperation='source-over';
  last=p;maskTouched=true;Editor.request();
}

/* ---------- nesne kaldırma ---------- */
async function removeObject(){
  const s=C.src;if(!s||C.busy)return;
  let x0=1e9,x1=-1,y0=1e9,y1=-1,n=0;
  for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(C.mask[y*s.w+x]===-1){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(!n){App.toast('Önce "Kaldır" fırçasıyla nesneyi boya');return;}
  C.busy=true;request();
  const horiz=(x1-x0)>(y1-y0)*1.15;
  let w=s.w,h=s.h,px=s.px,mask=C.mask;
  if(horiz){px=transpose(px,s.w,s.h);mask=transpose(mask,s.w,s.h);w=s.h;h=s.w;}
  try{
    const r1=await runMap({gray:grayOf(px),bias:biasOf(px,mask,C.skin),w,h,maxSeams:Math.floor(w*.9),earlyStop:true}).promise;
    const k=r1.done;
    let p1=carve(px,w,h,r1.order,-k),m1=carve(mask,w,h,r1.order,-k);
    for(let i=0;i<m1.length;i++)if(m1[i]===-1)m1[i]=0;
    const w1=w-k;
    const r2=await runMap({gray:grayOf(p1),bias:biasOf(p1,m1,C.skin),w:w1,h,maxSeams:k}).promise;
    const kk=Math.min(k,r2.done);
    let p2=carve(p1,w1,h,r2.order,kk),m2=carve(m1,w1,h,r2.order,kk),w2=w1+kk;
    if(horiz){p2=transpose(p2,w2,h);m2=transpose(m2,w2,h);[w2,h]=[h,w2];}
    const cnv=pxToCanvas(p2,w2,h);
    C.busy=false;
    setSource(cnv,{mask:m2});
    setBrush('off');
    App.toast(`Nesne kaldırıldı (${k} dikiş)`);
  }catch(e){C.busy=false;console.error(e);App.toast('Kaldırma başarısız');request();}
}

/* ---------- mod ---------- */
function setPct(w,h,keepCenter){
  const L=C.L;C.wPct=w;C.hPct=h;
  App.setRange($('cW'),w);App.setRange($('cH'),h);
  if(keepCenter){L.w=C.base.w*w/100;L.h=C.base.h*h/100;}
  request();
}
function setBrush(b){C.brush=b;const r=document.querySelector(`input[name=cBrush][value="${b}"]`);if(r)r.checked=true;Editor.request();}
const mode={
  name:'cas',panel:'casPanel',lockSelection:true,freeResize:true,noHover:true,
  bar:'<b>İçeriğe duyarlı ölçekle</b><span>Tutamaçları sürükle · Shift: oranı koru · Enter: uygula · Esc: iptal</span>',
  handles(){return C.brush==='off'?['nw','n','ne','e','se','s','sw','w']:[];},
  lockRatio(){return C.lock;},
  clampSize(L,w,h){
    const b=C.base;
    if(C.lock){const k=Math.max(.25,Math.min(2,(w/b.w+h/b.h)/2));return[b.w*k,b.h*k];}
    return[Math.max(b.w*.25,Math.min(b.w*2,w)),Math.max(b.h*.25,Math.min(b.h*2,h))];
  },
  afterResize(L){
    C.wPct=+(100*L.w/C.base.w).toFixed(2);C.hPct=+(100*L.h/C.base.h).toFixed(2);
    App.setRange($('cW'),C.wPct);App.setRange($('cH'),C.hPct);request();
  },
  override(L){
    if(!C.L||L.id!==C.L.id||!C.src)return null;
    if(C.brush!=='off')return{c:C.srcCanvas,raw:true};
    return{c:compute(),raw:true};
  },
  wantsPointer(){return C.brush!=='off';},
  down(e,p,dp,api){
    if(C.brush==='off')return false;
    painting=true;last=null;paintAt(api.toSource(C.L,dp,C.src.w,C.src.h));return true;
  },
  move(e,p,dp,api){cursorAt=p;if(painting)paintAt(api.toSource(C.L,dp,C.src.w,C.src.h));},
  up(){
    if(!painting)return;painting=false;last=null;
    if(maskTouched){maskTouched=false;C.maskVer++;C.A=null;C.resultKey='';startV();request();}
  },
  hover(p){if(C.brush==='off')return undefined;cursorAt=p;return'none';},
  leave(){cursorAt=null;Editor.request();},
  overlay(ctx,api){
    const L=C.L;if(!L)return;
    if(C.brush!=='off'){
      ctx.save();api.layerTransform(ctx,L);ctx.globalAlpha=.55;ctx.drawImage(maskC,-L.w/2,-L.h/2,L.w,L.h);ctx.restore();
      if(cursorAt){ctx.save();ctx.beginPath();ctx.arc(cursorAt.x,cursorAt.y,C.size/2,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.strokeStyle='#000';ctx.lineWidth=.75;ctx.stroke();ctx.restore();}
    }
  },
  key(e){
    if(e.key==='Enter'){e.preventDefault();apply();return true;}
    if(e.key==='Escape'){e.preventDefault();cancel();return true;}
    if(e.key==='['||e.key===']'){C.size=Math.max(4,Math.min(200,C.size*(e.key===']'?1.15:1/1.15)));App.setRange($('cBrushSize'),Math.round(C.size));Editor.request();return true;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();return true;}
    if(e.key==='Delete'||e.key==='Backspace'){return true;}
    return false;
  },
  cancel(){cancel();}
};
function begin(L){
  if(!L||L.type!=='image'){App.toast('Bir görsel katmanı seç');return;}
  if(L.locked){App.toast('Katman kilitli');return;}
  C.L=L;C.removed=false;C.orig={x:L.x,y:L.y,w:L.w,h:L.h};C.base={w:L.w,h:L.h};
  C.wPct=100;C.hPct=100;App.setRange($('cW'),100);App.setRange($('cH'),100);
  setBrush('off');
  setSource(L.cut||L.src);
  Editor.setMode(mode);
  request();
}
function end(){
  cancelJob('v');cancelJob('h');clearTimeout(hTimer);
  C.L=null;C.src=null;C.A=null;C.busy=false;Editor.api.status('');
  Editor.setMode(null);
}
function apply(){
  const L=C.L;if(!L)return;
  if(C.wPct===100&&C.hPct===100&&!C.removed){end();return;}
  compute();
  const c=document.createElement('canvas');c.width=C.result.width;c.height=C.result.height;c.getContext('2d').drawImage(C.result,0,0);
  c._name=L.name;Doc.bid(c);
  L.src=c;L.cut=null;L.matte=null;
  Doc.commit();
  end();
  App.toast('Uygulandı');
}
function cancel(){
  const L=C.L;if(!L)return;
  Object.assign(L,C.orig);end();
}

window.CAS={
  init(){
    maskC=document.createElement('canvas');mctx=maskC.getContext('2d');
    const wR=$('cW'),hR=$('cH');
    App.bindRange(wR,v=>v.toFixed(0)+'%');App.bindRange(hR,v=>v.toFixed(0)+'%');
    wR.addEventListener('input',()=>{let w=+wR.value,h=C.lock?w:C.hPct;setPct(w,h,true);});
    hR.addEventListener('input',()=>{let h=+hR.value,w=C.lock?h:C.wPct;setPct(w,h,true);});
    const amt=$('cAmt');App.bindRange(amt,v=>v+'%');
    amt.addEventListener('input',()=>{C.amt=amt.value/100;C.resultKey='';request();});
    $('cSkin').addEventListener('change',e=>{C.skin=e.target.checked;if(C.src){C.A=null;C.resultKey='';startV();request();}});
    $('cLock').addEventListener('change',e=>{C.lock=e.target.checked;});
    const bs=$('cBrushSize');App.bindRange(bs);bs.addEventListener('input',()=>{C.size=+bs.value;});
    document.querySelectorAll('input[name=cBrush]').forEach(r=>r.addEventListener('change',()=>{
      C.brush=r.value;if(C.brush!=='off'&&(C.wPct!==100||C.hPct!==100))App.toast('Maske kaynak görüntüye boyanır');Editor.request();
    }));
    $('cMaskClear').addEventListener('click',()=>{if(!C.src)return;C.mask=new Int8Array(C.src.w*C.src.h);C.maskVer++;C.A=null;C.resultKey='';redrawMask();startV();request();});
    $('cRemoveObj').addEventListener('click',()=>{C.removed=true;removeObject();});
    $('cApply').addEventListener('click',apply);
    $('cCancel').addEventListener('click',cancel);
    $('cReset').addEventListener('click',()=>{if(C.L){setPct(100,100,true);}});
  },
  begin,apply,cancel,
  get active(){return!!C.L;}
};
})();
