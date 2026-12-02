/* POSTER — Arka planı kaldır.
   1) Yapay zekâ: ISNet (Pro, genel amaçlı), MODNet (portre) ya da BiRefNet (Ultra, güçlü GPU ister),
      transformers.js ile tarayıcıda, WebGPU varsa GPU'da çalışır. Görsel cihazdan çıkmaz.
   2) Kenar iyileştirme hattı (tahribatsız, istediğin an geri dönülebilir):
      güdümlü filtre (guided filter) ile maskeyi görüntünün gerçek kenarlarına oturtma → kontrast →
      kenarı kaydır (genişlet/daralt) → yumuşat → fırça düzeltmeleri → renk arındırma
      (yarı saydam kenarlardaki eski arka plan renginin ön plan rengiyle değiştirilmesi).
   3) Fırçalar: Getir / Sil / Kenar (seçilen bölgede kenarı yeniden hesaplar: saç, tüy). */
(function(){
const $=id=>document.getElementById(id);
const LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

/* ================= model worker ================= */
function workerMain(T){
  const{AutoModel,AutoProcessor,RawImage,env}=T;
  env.allowLocalModels=false;
  let model=null,proc=null,procId=null,dev='wasm',dtype='fp32',curKey=null;
  const good={}; /* model → çalıştığı kanıtlanan [cihaz,tip] */
  async function gpu(){try{if(self.navigator&&navigator.gpu){const a=await navigator.gpu.requestAdapter();if(a)return{ok:true,f16:a.features.has('shader-f16')};}}catch(e){}return{ok:false,f16:false};}
  const prog=p=>{if(p&&p.status==='progress'&&p.file&&/\.onnx/.test(p.file))self.postMessage({type:'progress',loaded:p.loaded,total:p.total});};
  function half(h){const s=(h&0x8000)?-1:1,e=(h>>10)&31,f=h&1023;if(e===0)return s*Math.pow(2,-14)*(f/1024);if(e===31)return f?NaN:s*Infinity;return s*Math.pow(2,e-15)*(1+f/1024);}
  function toF32(t){const d=t.data;if(d instanceof Uint16Array){const o=new Float32Array(d.length);for(let i=0;i<d.length;i++)o[i]=half(d[i]);return o;}return d;}
  async function open(id,d,t){
    const key=id+'|'+d+'|'+t;if(curKey===key&&model)return;
    if(model){try{await model.dispose();}catch(e){}model=null;curKey=null;}
    self.postMessage({type:'stage',stage:'load',device:d,dtype:t});
    model=await AutoModel.from_pretrained(id,{device:d,dtype:t,progress_callback:prog});
    if(procId!==id){proc=await AutoProcessor.from_pretrained(id);procId=id;}
    curKey=key;dev=d;dtype=t;
  }
  async function infer(m){
    const img=new RawImage(m.data,m.w,m.h,3);
    const{pixel_values}=await proc(img);
    const s=model.sessions&&(model.sessions.model||Object.values(model.sessions)[0]);
    const names=(s&&s.inputNames)||[];
    const inName=names[0]||(/modnet/i.test(m.model)?'input':'input_image');
    self.postMessage({type:'stage',stage:'infer',device:dev,dtype});
    const out=await model({[inName]:pixel_values});
    return out.output_image||out.output||Object.values(out)[0];
  }
  function decode(t){
    const dims=t.dims,H=dims[dims.length-2],W=dims[dims.length-1],d=toF32(t);
    let mn=Infinity,mx=-Infinity,nan=0;
    for(let i=0;i<W*H;i++){const v=d[i];if(v!==v){nan++;continue;}if(v<mn)mn=v;if(v>mx)mx=v;}
    const sig=mn<-.05||mx>1.05,o=new Uint8ClampedArray(W*H);
    for(let i=0;i<W*H;i++){let v=d[i];if(v!==v)v=0;if(sig)v=1/(1+Math.exp(-v));o[i]=Math.round(v*255);}
    return{o,W,H,bad:nan>W*H*.01||mx===mn};
  }
  async function plan(id,cpu){
    if(good[id])return[good[id]];
    const g=cpu?{ok:false}:await gpu(),modnet=/modnet/i.test(id),t=[];
    /* GPU denemesi başarısız olan worker'da WASM güvenilmez: CPU için ana iş parçacığı temiz bir worker açar */
    if(g.ok){if(g.f16)t.push(['webgpu','fp16']);t.push(['webgpu','fp32']);}
    else t.push(['wasm',modnet?'uint8':'fp32']);
    return t;
  }
  self.onmessage=async e=>{
    const m=e.data;let last=null;
    for(const[d,t]of await plan(m.model,m.cpu)){
      try{
        await open(m.model,d,t);
        const r=decode(await infer(m));
        if(r.bad)throw new Error('geçersiz çıktı ('+d+' '+t+')');
        good[m.model]=[d,t];
        self.postMessage({type:'done',id:m.id,mask:r.o,w:r.W,h:r.H,device:dev,dtype},[r.o.buffer]);
        return;
      }catch(err){last=err;self.postMessage({type:'stage',stage:'fallback',device:d,dtype:t,msg:String(err&&err.message||err).slice(-160)});
        if(model){try{await model.dispose();}catch(_){}model=null;curKey=null;}}
    }
    self.postMessage({type:'error',id:m.id,msg:String(last&&last.message||last)});
  };
}
let worker=null,jobs=new Map(),jobId=0;
function getWorker(){
  if(worker)return worker;
  const src=`import * as T from '${LIB}';\n(${workerMain.toString()})(T);`;
  worker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});
  worker.onmessage=e=>{
    const m=e.data;
    if(m.type==='progress'||m.type==='stage'){jobs.forEach(j=>j.onMsg&&j.onMsg(m));return;}
    const j=jobs.get(m.id);if(!j)return;jobs.delete(m.id);
    if(m.type==='done')j.res(m);else j.rej(new Error(m.msg));
  };
  worker.onerror=e=>{const err=new Error(e.message||'Worker hatası');jobs.forEach(j=>j.rej(err));jobs.clear();worker=null;};
  return worker;
}
function runModel(src,model,onMsg,cpu){
  const s=Math.min(1,1024/Math.max(src.width,src.height)),w=Math.max(8,Math.round(src.width*s)),h=Math.max(8,Math.round(src.height*s));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,rgb=new Uint8ClampedArray(w*h*3);
  for(let i=0,j=0;i<d.length;i+=4,j+=3){rgb[j]=d[i];rgb[j+1]=d[i+1];rgb[j+2]=d[i+2];}
  return new Promise((res,rej)=>{
    const id=++jobId;jobs.set(id,{res,rej,onMsg});
    try{getWorker().postMessage({id,model,data:rgb,w,h,cpu:!!cpu},[rgb.buffer]);}catch(e){jobs.delete(id);rej(e);}
  });
}

/* ================= görüntü işleme ================= */
let TMP=null;
function tmp(n){if(!TMP||TMP.length<n)TMP=new Float32Array(n);return TMP;}
/* ayrılabilir kutu bulanıklığı (kenar sıkıştırmalı), out===src olabilir */
function box(src,w,h,r,out){
  r=Math.max(1,r|0);out=out||new Float32Array(w*h);
  const t=tmp(w*h),inv=1/(2*r+1);
  for(let y=0;y<h;y++){
    const o=y*w;let acc=0;
    for(let k=-r;k<=r;k++)acc+=src[o+Math.min(w-1,Math.max(0,k))];
    for(let x=0;x<w;x++){t[o+x]=acc*inv;acc+=src[o+Math.min(w-1,x+r+1)]-src[o+Math.max(0,x-r)];}
  }
  for(let x=0;x<w;x++){
    let acc=0;
    for(let k=-r;k<=r;k++)acc+=t[Math.min(h-1,Math.max(0,k))*w+x];
    for(let y=0;y<h;y++){out[y*w+x]=acc*inv;acc+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x];}
  }
  return out;
}
/* güdümlü filtre (He ve ark.): p'yi I'nın kenarlarına oturt */
function guided(I,p,w,h,r,eps){
  const N=w*h,mI=box(I,w,h,r),mP=box(p,w,h,r),II=new Float32Array(N),IP=new Float32Array(N);
  for(let i=0;i<N;i++){II[i]=I[i]*I[i];IP[i]=I[i]*p[i];}
  box(II,w,h,r,II);box(IP,w,h,r,IP);
  for(let i=0;i<N;i++){const v=II[i]-mI[i]*mI[i],c=IP[i]-mI[i]*mP[i],a=c/(v+eps);II[i]=a;IP[i]=mP[i]-a*mI[i];}
  box(II,w,h,r,II);box(IP,w,h,r,IP);
  for(let i=0;i<N;i++){const q=II[i]*I[i]+IP[i];mI[i]=q<0?0:q>1?1:q;}
  return mI;
}
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

/* ================= oturum ================= */
const B={L:null,ready:false,busy:false,token:0,w:0,h:0,N:0,I:null,gray:null,raw:null,s1:null,s1key:'',base:null,paint:null,fin:null,F:null,
  cut:null,cctx:null,img:null,ver:0,p:{detail:70,contrast:10,shift:0,feather:0,decon:60},invert:false,view:'layers',brush:'restore',
  size:60,hard:40,flow:100,model:'onnx-community/ISNet-ONNX'};
let cursorAt=null,stroke=null,pipeTimer=0,deconTimer=0;

function setupImage(L){
  const src=L.src,w=src.width,h=src.height,N=w*h;
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);
  const d=x.getImageData(0,0,w,h);
  B.w=w;B.h=h;B.N=N;B.I=d.data;B.gray=new Float32Array(N);
  for(let i=0;i<N;i++){const j=i*4;B.gray[i]=(.299*d.data[j]+.587*d.data[j+1]+.114*d.data[j+2])/255;}
  B.cut=document.createElement('canvas');B.cut.width=w;B.cut.height=h;B.cctx=B.cut.getContext('2d');
  B.img=B.cctx.createImageData(w,h);
  B.F=new Uint8ClampedArray(N*3);
  B.s1=null;B.s1key='';
}
function maskToRaw(m){
  const mc=document.createElement('canvas');mc.width=m.w;mc.height=m.h;const mx=mc.getContext('2d');
  const id=mx.createImageData(m.w,m.h);for(let i=0;i<m.w*m.h;i++){const v=m.mask[i];id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=v;id.data[i*4+3]=255;}
  mx.putImageData(id,0,0);
  const big=document.createElement('canvas');big.width=B.w;big.height=B.h;const bx=big.getContext('2d',{willReadFrequently:true});
  bx.imageSmoothingEnabled=true;bx.imageSmoothingQuality='high';bx.drawImage(mc,0,0,B.w,B.h);
  const d=bx.getImageData(0,0,B.w,B.h).data,raw=new Float32Array(B.N);
  for(let i=0;i<B.N;i++)raw[i]=d[i*4]/255;
  return raw;
}
/* aşama 1: güdümlü kenar oturtma (önbellekli) */
function stage1(){
  const k=String(B.p.detail);
  if(B.s1&&B.s1key===k)return B.s1;
  const t=B.p.detail/100;
  if(t<=0){B.s1=B.raw;B.s1key=k;return B.s1;}
  const r=Math.max(2,Math.round(Math.max(B.w,B.h)/300)+2);
  const g=guided(B.gray,B.raw,B.w,B.h,r,1.5e-4);
  for(let i=0;i<B.N;i++)g[i]=B.raw[i]+(g[i]-B.raw[i])*t;
  B.s1=g;B.s1key=k;return g;
}
/* aşama 2: kontrast, kaydır, yumuşat → taban maske */
function stage2(){
  const s1=stage1(),N=B.N,w=B.w,h=B.h,L=Math.max(w,h);
  const a=new Float32Array(N),c=B.p.contrast/100,lo=.015+.46*c,hi=.985-.46*c;
  for(let i=0;i<N;i++)a[i]=sstep(lo,hi,s1[i]);
  const sh=B.p.shift;
  if(sh){
    const R=Math.max(1,Math.round(Math.abs(sh)/100*L/70)),b=box(a,w,h,R);box(b,w,h,R,b);
    if(sh>0)for(let i=0;i<N;i++){const e=sstep(.02,.5,b[i]);if(e>a[i])a[i]=e;}
    else for(let i=0;i<N;i++){const e=sstep(.5,.98,b[i]);if(e<a[i])a[i]=e;}
  }
  if(B.p.feather>0){const R=Math.max(1,Math.round(B.p.feather/100*L/110));box(a,w,h,R,a);box(a,w,h,R,a);}
  if(B.invert)for(let i=0;i<N;i++)a[i]=1-a[i];
  B.base=a;
}
function stage3(){
  const N=B.N,a=B.base,p=B.paint,f=B.fin||(B.fin=new Float32Array(N));
  for(let i=0;i<N;i++){const v=a[i]+p[i];f[i]=v<0?0:v>1?1:v;}
}
/* renk arındırma: kesin ön plan piksellerinden yerel renk tahmini */
function decon(){
  const N=B.N,w=B.w,h=B.h,f=B.fin,I=B.I,F=B.F,L=Math.max(w,h);
  if(B.p.decon<=0)return;
  const wt=new Float32Array(N);for(let i=0;i<N;i++)wt[i]=f[i]>.96?1:0;
  const r1=Math.max(3,Math.round(L/260)),r2=r1*5;
  const d1=box(wt,w,h,r1),d2=box(wt,w,h,r2),t1=new Float32Array(N),t2=new Float32Array(N);
  for(let c=0;c<3;c++){
    for(let i=0;i<N;i++){const v=I[i*4+c]*wt[i];t1[i]=v;t2[i]=v;}
    box(t1,w,h,r1,t1);box(t2,w,h,r2,t2);
    for(let i=0;i<N;i++)F[i*3+c]=d1[i]>.02?t1[i]/d1[i]:d2[i]>1e-4?t2[i]/d2[i]:I[i*4+c];
  }
}
function writeCut(x0,y0,x1,y1){
  const w=B.w,I=B.I,F=B.F,f=B.fin,o=B.img.data,k0=B.p.decon/100;
  x0=Math.max(0,x0|0);y0=Math.max(0,y0|0);x1=Math.min(w-1,x1|0);y1=Math.min(B.h-1,y1|0);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x,j=i*4,a=f[i];
    if(k0>0&&a>.002&&a<.998){const k=k0*Math.min(1,(1-a)*1.6);o[j]=I[j]+(F[i*3]-I[j])*k;o[j+1]=I[j+1]+(F[i*3+1]-I[j+1])*k;o[j+2]=I[j+2]+(F[i*3+2]-I[j+2])*k;}
    else{o[j]=I[j];o[j+1]=I[j+1];o[j+2]=I[j+2];}
    o[j+3]=a*255;
  }
  B.cctx.putImageData(B.img,0,0,x0,y0,x1-x0+1,y1-y0+1);
  B.ver++;
}
function pipeline(from){
  if(!B.raw)return;
  if(from<=2)stage2();
  stage3();decon();writeCut(0,0,B.w-1,B.h-1);
  Editor.request();
}
function schedule(from,ms){
  clearTimeout(pipeTimer);B._from=Math.min(B._from||9,from);
  pipeTimer=setTimeout(()=>{const f=B._from;B._from=9;pipeline(f);},ms===undefined?70:ms);
}
function scheduleDecon(){clearTimeout(deconTimer);deconTimer=setTimeout(()=>{if(!B.raw)return;decon();writeCut(0,0,B.w-1,B.h-1);Editor.request();},250);}

/* ================= fırçalar ================= */
function brushR(){return B.size/2/(Editor.api.zoom*B.L.w/B.w);}
function startStroke(pt){
  stroke={p0:B.paint.slice(),cov:new Float32Array(B.N),last:null,box:[1e9,1e9,-1,-1],dabs:[]};
  dabTo(pt);
}
function dabTo(pt){
  const r=brushR(),last=stroke.last;
  const n=last?Math.max(1,Math.ceil(Math.hypot(pt.x-last.x,pt.y-last.y)/Math.max(1,r*.22))):1;
  for(let k=1;k<=n;k++){const t=k/n;dab(last?last.x+(pt.x-last.x)*t:pt.x,last?last.y+(pt.y-last.y)*t:pt.y,r);}
  stroke.last=pt;
}
function dab(cx,cy,r){
  const w=B.w,h=B.h,hd=Math.min(.99,B.hard/100),fl=B.flow/100,ri=r*hd;
  const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(w-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(h-1,Math.ceil(cy+r));
  if(x1<x0||y1<y0)return;
  const cov=stroke.cov,p0=stroke.p0,p=B.paint,a=B.base,f=B.fin,mode=B.brush;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const d=Math.hypot(x-cx,y-cy);if(d>r)continue;
    const v=(d<=ri?1:1-sstep(ri,r,d))*fl,i=y*w+x;
    if(v<=cov[i])continue;cov[i]=v;
    if(mode==='refine')continue;
    const target=mode==='restore'?1-a[i]:-a[i];
    p[i]=p0[i]+(target-p0[i])*v;
    const q=a[i]+p[i];f[i]=q<0?0:q>1?1:q;
  }
  const b=stroke.box;b[0]=Math.min(b[0],x0);b[1]=Math.min(b[1],y0);b[2]=Math.max(b[2],x1);b[3]=Math.max(b[3],y1);
  if(mode==='refine')stroke.dabs.push({x:cx,y:cy,r});
  else writeCut(x0,y0,x1,y1);
}
function endStroke(){
  const s=stroke;stroke=null;if(!s)return;
  if(B.brush==='refine'&&s.box[2]>=0){
    /* bölgede güdümlü filtreyi büyük yarıçapla yeniden çalıştır */
    const rr=Math.max(4,Math.round(brushR()*.3)),m=rr*2;
    const x0=Math.max(0,s.box[0]-m),y0=Math.max(0,s.box[1]-m),x1=Math.min(B.w-1,s.box[2]+m),y1=Math.min(B.h-1,s.box[3]+m);
    const cw=x1-x0+1,ch=y1-y0+1,I=new Float32Array(cw*ch),P=new Float32Array(cw*ch);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=(y+y0)*B.w+x+x0;I[y*cw+x]=B.gray[i];P[y*cw+x]=B.fin[i];}
    const q=guided(I,P,cw,ch,rr,6e-5);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const i=(y+y0)*B.w+x+x0,c=s.cov[i];if(!c)continue;
      const nf=B.fin[i]+(q[y*cw+x]-B.fin[i])*c;B.fin[i]=nf;B.paint[i]=nf-B.base[i];
    }
    writeCut(x0,y0,x1,y1);
  }
  scheduleDecon();
  Editor.request();
}

/* ================= görünüm ================= */
let ovC=null,ovVer=-1,mkC=null,mkVer=-1;
function overlayCanvas(){
  if(ovC&&ovVer===B.ver)return ovC;
  ovC=ovC||document.createElement('canvas');ovC.width=B.w;ovC.height=B.h;const x=ovC.getContext('2d');
  x.drawImage(B.L.src,0,0);
  const r=document.createElement('canvas');r.width=B.w;r.height=B.h;const rx=r.getContext('2d');
  rx.fillStyle='rgba(255,30,70,.62)';rx.fillRect(0,0,B.w,B.h);rx.globalCompositeOperation='destination-out';rx.drawImage(B.cut,0,0);
  x.drawImage(r,0,0);ovVer=B.ver;return ovC;
}
function maskCanvas(){
  if(mkC&&mkVer===B.ver)return mkC;
  mkC=mkC||document.createElement('canvas');mkC.width=B.w;mkC.height=B.h;const x=mkC.getContext('2d');
  const id=x.createImageData(B.w,B.h),d=id.data,f=B.fin;
  for(let i=0;i<B.N;i++){const v=f[i]*255;d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255;}
  x.putImageData(id,0,0);mkVer=B.ver;return mkC;
}
function status(html){Editor.api.status(html);}
function fmtMB(b){return(b/1048576).toFixed(0)+' MB';}

/* ================= mod ================= */
const mode={
  name:'bg',panel:'bgPanel',lockSelection:true,noBox:true,noHover:true,
  bar:'<b>Arka planı kaldır</b><span>Fırça: boya · X: Getir/Sil · [ ]: boyut · Boşluk: kaydır · Enter: uygula · Esc: iptal</span>',
  handles(){return[];},
  override(L){
    if(!B.L||L.id!==B.L.id||!B.ready)return null;
    if(B.view==='overlay')return{c:overlayCanvas(),raw:true};
    if(B.view==='mask')return{c:maskCanvas(),raw:true};
    return{c:B.cut,raw:true};
  },
  only(){return B.ready&&B.view!=='layers'?B.L.id:null;},
  under(){return{checker:'checker',black:'black',white:'white',mask:'black'}[B.view]||null;},
  pan(){return B.brush==='off'||!B.ready;},
  wantsPointer(){return B.ready&&B.brush!=='off';},
  down(e,p,dp,api){
    if(!B.ready||B.brush==='off'||B.busy)return false;
    startStroke(api.toSource(B.L,dp,B.w,B.h));Editor.request();return true;
  },
  move(e,p,dp,api){cursorAt=p;if(stroke){dabTo(api.toSource(B.L,dp,B.w,B.h));Editor.request();}},
  up(){endStroke();},
  hover(p){cursorAt=p;Editor.request();return B.ready&&B.brush!=='off'?'none':'grab';},
  leave(){cursorAt=null;Editor.request();},
  overlay(ctx,api){
    if(!B.L)return;
    if(stroke&&B.brush==='refine'&&stroke.dabs.length){
      ctx.save();api.layerTransform(ctx,B.L);const sx=B.L.w/B.w,sy=B.L.h/B.h;
      ctx.translate(-B.L.w/2,-B.L.h/2);ctx.scale(sx,sy);ctx.fillStyle='rgba(0,200,255,.28)';ctx.beginPath();
      for(const d of stroke.dabs){ctx.moveTo(d.x+d.r,d.y);ctx.arc(d.x,d.y,d.r,0,Math.PI*2);}
      ctx.fill();ctx.restore();
    }
    if(cursorAt&&B.ready&&B.brush!=='off'){
      const r=B.size/2;ctx.save();ctx.beginPath();ctx.arc(cursorAt.x,cursorAt.y,r,0,Math.PI*2);
      ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.strokeStyle='#000';ctx.lineWidth=.75;ctx.stroke();
      if(B.hard<95){ctx.beginPath();ctx.arc(cursorAt.x,cursorAt.y,r*B.hard/100,0,Math.PI*2);ctx.setLineDash([2,3]);ctx.strokeStyle='#fff';ctx.stroke();ctx.setLineDash([]);}
      ctx.fillStyle='#fff';ctx.font='700 12px "IBM Plex Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(B.brush==='restore'?'+':B.brush==='erase'?'−':'~',cursorAt.x,cursorAt.y);
      ctx.restore();
    }
  },
  key(e){
    if(e.key==='Enter'){e.preventDefault();apply();return true;}
    if(e.key==='Escape'){e.preventDefault();cancel();return true;}
    if(e.key==='['||e.key===']'){B.size=Math.max(4,Math.min(400,B.size*(e.key===']'?1.15:1/1.15)));App.setRange($('bSize'),Math.round(B.size));Editor.request();return true;}
    if(e.key.toLowerCase()==='x'&&!e.ctrlKey&&!e.metaKey){setBrush(B.brush==='erase'?'restore':'erase');return true;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();return true;}
    if(e.key==='Delete'||e.key==='Backspace')return true;
    return false;
  },
  cancel(){cancel();}
};
function setBrush(b){B.brush=b;const r=document.querySelector(`input[name=bBrush][value="${b}"]`);if(r)r.checked=true;Editor.request();}
function setReady(v){B.ready=v;$('bgPanel').classList.toggle('busy',!v);}

async function compute(token){
  setReady(false);B.busy=true;
  const t0=performance.now();
  status('Model hazırlanıyor…');
  let lastDev='';
  try{
    const onMsg=msg=>{
      if(token!==B.token)return;
      if(msg.type==='progress'&&msg.total){const p=msg.loaded/msg.total;status(`Model indiriliyor ${fmtMB(msg.loaded)} / ${fmtMB(msg.total)} <span class="bar"><i style="width:${Math.round(p*100)}%"></i></span>`);}
      else if(msg.type==='stage'){lastDev=msg.device==='webgpu'?'GPU':'CPU';if(msg.stage==='fallback'){console.warn('[BG] '+msg.device+' '+msg.dtype+' başarısız:',msg.msg);status(`${lastDev} uygun değil, başka yol deneniyor…`);}else status(msg.stage==='load'?`Model açılıyor (${lastDev})…`:`Arka plan analiz ediliyor (${lastDev}${msg.device==='wasm'?' — biraz sürebilir':''})…`);}
    };
    /* GPU bu modeli çalıştıramazsa: temiz bir worker'da yalnızca CPU (WASM) ile dene ve tercihi hatırla */
    let cpu=false;try{cpu=localStorage.getItem('bgCpu:'+B.model)==='1';}catch(_){}
    let m;
    const ultra=/BiRefNet/i.test(B.model);
    try{m=await runModel(B.L.src,B.model,onMsg,cpu&&!ultra);}
    catch(err){
      if(token!==B.token)return;
      if(ultra){ /* BiRefNet CPU belleğine sığmıyor: Pro modele geç */
        console.warn('[BG] Ultra model çalışmadı, Pro modele geçiliyor:',err&&err.message);
        App.toast('Ultra model bu cihazda çalışmıyor — Pro modele geçildi',4000);
        if(worker){worker.terminate();worker=null;}
        B.model='onnx-community/ISNet-ONNX';const r=document.querySelector(`input[name=bModel][value="${B.model}"]`);if(r)r.checked=true;
        return compute(token);
      }
      if(cpu)throw err;
      console.warn('[BG] GPU yolu başarısız, CPU deneniyor:',err&&err.message);
      if(worker){worker.terminate();worker=null;}
      status('GPU uygun değil — CPU ile deneniyor…');
      m=await runModel(B.L.src,B.model,onMsg,true);
      try{localStorage.setItem('bgCpu:'+B.model,'1');}catch(_){}
    }
    if(token!==B.token)return;
    status('Kenarlar iyileştiriliyor…');
    await new Promise(r=>setTimeout(r,20));
    B.raw=maskToRaw(m);B.s1=null;B.s1key='';
    B.paint=new Float32Array(B.N);
    pipeline(1);
    B.busy=false;setReady(true);
    status('');
    $('bInfo').textContent=`Hazır · ${m.device==='webgpu'?'GPU (WebGPU)':'CPU (WASM)'} · ${m.dtype} · ${((performance.now()-t0)/1000).toFixed(1)} sn. Görsel bilgisayarından dışarı gönderilmedi.`;
  }catch(err){
    if(token!==B.token)return;
    console.error(err);B.busy=false;status('');
    App.toast('Arka plan kaldırılamadı: '+(err&&err.message||err).toString().slice(0,120),5000);
    $('bInfo').textContent='Model çalıştırılamadı. İnternet bağlantısını kontrol et; ilk kullanımda model indirilmelidir. Hızlı (Portre) modelini de deneyebilirsin.';
  }
}
function syncPanel(){
  App.setRange($('bDetail'),B.p.detail);App.setRange($('bContrast'),B.p.contrast);App.setRange($('bShift'),B.p.shift);
  App.setRange($('bFeather'),B.p.feather);App.setRange($('bDecon'),B.p.decon);
  App.setRange($('bSize'),B.size);App.setRange($('bHard'),B.hard);App.setRange($('bFlow'),B.flow);
  const mr=document.querySelector(`input[name=bModel][value="${B.model}"]`);if(mr)mr.checked=true;
  const vr=document.querySelector(`input[name=bView][value="${B.view}"]`);if(vr)vr.checked=true;
  setBrush(B.brush);
}
function begin(L){
  if(!L||L.type!=='image'){App.toast('Bir görsel katmanı seç');return;}
  if(L.locked){App.toast('Katman kilitli');return;}
  if(Editor.mode&&Editor.mode!==mode)Editor.mode.cancel&&Editor.mode.cancel();
  B.token++;const token=B.token;
  B.L=L;B._from=9;B.invert=false;B.raw=null;B.base=null;B.fin=null;stroke=null;ovVer=mkVer=-1;
  setupImage(L);
  Editor.setMode(mode);
  const mt=L.matte;
  if(mt&&mt.w===B.w&&mt.h===B.h){
    B.p=Object.assign({},mt.p);B.invert=!!mt.invert;B.model=mt.model||B.model;
    B.raw=new Float32Array(B.N);for(let i=0;i<B.N;i++)B.raw[i]=mt.raw8[i]/255;
    B.paint=mt.paint.slice();
    syncPanel();
    pipeline(1);setReady(true);B.busy=false;
    $('bInfo').textContent='Kayıtlı maske açıldı. "Yeniden hesapla" modeli tekrar çalıştırır.';
  }else{
    B.p={detail:70,contrast:10,shift:0,feather:0,decon:60};
    syncPanel();
    compute(token);
  }
}
function end(){
  B.token++;clearTimeout(pipeTimer);clearTimeout(deconTimer);
  B.L=null;B.ready=false;B.raw=B.s1=B.base=B.fin=B.paint=B.I=B.gray=null;stroke=null;cursorAt=null;
  status('');Editor.setMode(null);
}
function apply(){
  const L=B.L;if(!L)return;
  if(!B.ready){cancel();return;}
  clearTimeout(pipeTimer);clearTimeout(deconTimer);
  if(B._from<9)pipeline(B._from);
  decon();writeCut(0,0,B.w-1,B.h-1);
  const raw8=new Uint8Array(B.N);for(let i=0;i<B.N;i++)raw8[i]=Math.round(B.raw[i]*255);
  L.cut=B.cut;L.cut._bid=Math.random().toString(36).slice(2);L.cut._name=L.name;
  L.matte={raw8,paint:B.paint,p:Object.assign({},B.p),invert:B.invert,model:B.model,w:B.w,h:B.h};
  B.cut=null;B.paint=null;
  Doc.commit();
  end();
  Editor.select(null);Editor.select(L.id);
  App.toast('Arka plan kaldırıldı');
}
function cancel(){if(!B.L)return;end();}

window.BG={
  init(){
    const ranges={bDetail:['detail',1],bContrast:['contrast',2],bShift:['shift',2],bFeather:['feather',2],bDecon:['decon',4]};
    Object.entries(ranges).forEach(([id,[k,from]])=>{
      const r=$(id);App.bindRange(r);
      r.addEventListener('input',()=>{B.p[k]=+r.value;if(!B.ready)return;if(from===4){scheduleDecon();}else schedule(from,from===1?160:70);});
    });
    const bs=$('bSize');App.bindRange(bs);bs.addEventListener('input',()=>{B.size=+bs.value;Editor.request();});
    const bh=$('bHard');App.bindRange(bh);bh.addEventListener('input',()=>{B.hard=+bh.value;Editor.request();});
    const bf=$('bFlow');App.bindRange(bf,v=>v+'%');bf.addEventListener('input',()=>{B.flow=+bf.value;});
    document.querySelectorAll('input[name=bBrush]').forEach(r=>r.addEventListener('change',()=>{B.brush=r.value;Editor.request();}));
    document.querySelectorAll('input[name=bView]').forEach(r=>r.addEventListener('change',()=>{B.view=r.value;Editor.request();}));
    document.querySelectorAll('input[name=bModel]').forEach(r=>r.addEventListener('change',()=>{B.model=r.value;
      $('bInfo').textContent=/modnet/i.test(B.model)?'Portre modeli: insan fotoğraflarında en hızlı ve temiz sonuç. "Yeniden hesapla" ile çalıştır.':/BiRefNet/i.test(B.model)?'Ultra (BiRefNet): en ince saç/tüy detayı, güçlü ekran kartı ister (~115 MB). Çalışmazsa Pro modele geçer. "Yeniden hesapla" ile çalıştır.':'Pro (ISNet): her tür nesne için genel amaçlı model. "Yeniden hesapla" ile çalıştır.';}));
    $('bRerun').addEventListener('click',()=>{if(!B.L||B.busy)return;B.token++;compute(B.token);});
    $('bInvert').addEventListener('click',()=>{if(!B.ready)return;B.invert=!B.invert;for(let i=0;i<B.N;i++)B.paint[i]=-B.paint[i];pipeline(2);});
    $('bPaintClear').addEventListener('click',()=>{if(!B.ready)return;B.paint.fill(0);pipeline(3);});
    $('bApply').addEventListener('click',apply);
    $('bCancel').addEventListener('click',cancel);
  },
  begin,apply,cancel
};
})();
