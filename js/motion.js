/* POSTER — kinetik tipografi: kusursuz döngüler, oynatma ve video dışa aktarma.
   Eğriler yalnızca 2πp'nin fonksiyonu olduğu için döngü başı ile sonu dikişsiz birleşir. */
(function(){
const $=id=>document.getElementById(id);
const TAU=Math.PI*2;
const KINDS=[
  {v:'none',t:'Yok',dur:0},
  {v:'flow',t:'Akış',dur:12},
  {v:'smooth',t:'Yumuşak',dur:20},
  {v:'steady',t:'Sakin',dur:20},
  {v:'punchy',t:'Vurgulu',dur:20},
  {v:'elastic',t:'Esnek',dur:20}
];
const durOf=k=>{const d=KINDS.find(x=>x.v===k);return d?d.dur:0;};
const M={time:0,playing:false,fps:60};
let raf=0,t0=0,cancelExport=false;

function animated(){return Doc.layers.filter(L=>L.visible&&L.type==='text'&&L.mot&&L.mot.kind&&L.mot.kind!=='none');}
function has(){return animated().length>0;}
/* yalnızca Akış varsa 12 saniye, karışıksa 20 saniye — her ikisi de tam döngü */
function duration(){
  const a=animated();
  if(!a.length)return 0;
  return a.every(L=>L.mot.kind==='flow')?12:20;
}

/* ---------- eğriler ---------- */
/* dönen fonksiyon: (harfSırası, harfSayısı) → {dx,dy,sc,rot,a} (katman birimlerinde) */
function warp(L,t){
  const m=L.mot;
  if(!m||!m.kind||m.kind==='none')return null;
  const dur=duration()||durOf(m.kind)||12;
  const cycles=Math.max(1,Math.round(dur/durOf(m.kind)));  /* 12s eğri 20s döngüde 2 kez döner */
  const p=((t%dur)/dur)*cycles;
  const a=(m.amt==null?55:m.amt)/100,stg=(m.stagger==null?45:m.stagger)/100;
  const S=L.size;
  return function(i,n){
    const q=n>1?i/(n-1):0;
    const w=TAU*(p-q*stg);
    switch(m.kind){
      case'flow':return{dy:-Math.sin(w)*a*S*.30,rot:Math.sin(w)*a*.05};
      case'smooth':{const e=(1-Math.cos(w))/2;return{dy:(e-.5)*a*S*.24,sc:1+(e-.5)*a*.16};}
      case'steady':return{dx:Math.cos(w)*a*S*.11,rot:Math.sin(w)*a*.09};
      case'punchy':{const k=Math.pow(Math.max(0,Math.sin(w)),6);return{sc:1+k*a*.5,dy:-k*a*S*.12};}
      case'elastic':{const d=Math.sin(w)*Math.cos(2*w);return{dy:d*a*S*.34,rot:d*a*.2,sc:1+Math.sin(w)*a*.07};}
    }
    return null;
  };
}
/* Doc.render'a verilecek fabrika */
function factory(t){return L=>warp(L,t);}

/* ---------- oynatma ---------- */
function tick(ts){
  if(!M.playing)return;
  if(!t0)t0=ts-M.time*1000;
  M.time=(ts-t0)/1000;
  const d=duration();
  if(d&&M.time>=d){M.time%=d;t0=ts-M.time*1000;}
  Editor.request();
  raf=requestAnimationFrame(tick);
}
function play(){
  if(M.playing)return;
  if(!has()){App.toast('Önce bir metin katmanına hareket ver');return;}
  M.playing=true;t0=0;raf=requestAnimationFrame(tick);
  syncBtn();
}
function pause(){
  M.playing=false;if(raf)cancelAnimationFrame(raf);raf=0;t0=0;
  syncBtn();Editor.request();
}
function toggle(){M.playing?pause():play();}
function seek(t){M.time=t;t0=0;Editor.request();}
function syncBtn(){
  const b=$('tPlay');if(!b)return;
  b.classList.toggle('on',M.playing);
  b.title=M.playing?'Durdur — Boşluk':'Oynat — Boşluk';
  b.innerHTML=M.playing?'<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>':'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
}

/* ---------- ilerleme çubuğu ---------- */
function prog(pct,txt){
  const p=$('prog');if(!p)return;
  if(pct==null){p.hidden=true;return;}
  p.hidden=false;
  p.querySelector('i').style.width=Math.round(pct*100)+'%';
  p.querySelector('span').textContent=txt||Math.round(pct*100)+'%';
}

/* ---------- video ---------- */
/* hedef: posterin iki katı, uzun kenar 3840 px ile sınırlı, çift sayılı kenarlar */
function videoSize(){
  let s=Math.min(2,3840/Math.max(Doc.w,Doc.h));
  return{s,W:Math.round(Doc.w*s/2)*2,H:Math.round(Doc.h*s/2)*2};
}
async function pickCodec(W,H,fps,bitrate){
  if(typeof VideoEncoder==='undefined')return null;
  for(const[codec,tag]of[['vp09.00.10.08','vp9'],['vp8','vp8']]){
    try{
      const r=await VideoEncoder.isConfigSupported({codec,width:W,height:H,bitrate,framerate:fps});
      if(r&&r.supported)return{codec,tag};
    }catch(_){}
  }
  return null;
}
/* opt (isteğe bağlı, arayüz kullanmaz — test ve betikler için):
   {dur, fps, size:{s,W,H}, noDownload:true → Blob döndürür} */
async function exportVideo(opt){
  opt=opt||{};
  if(!has()){App.toast('Hareketli metin yok — önce bir metne hareket ver');return;}
  const wasPlaying=M.playing;pause();
  const dur=opt.dur||duration(),fps=opt.fps||M.fps,total=Math.round(dur*fps);
  const{s,W,H}=opt.size||videoSize();
  const bitrate=Math.min(48e6,Math.round(W*H*fps*.11));
  const cfg=await pickCodec(W,H,fps,bitrate);
  if(!cfg){const b=await recordFallback(s,W,H,dur,fps,opt);if(wasPlaying)play();return b;}

  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d',{alpha:false});
  const mux=WebM.Muxer({codec:cfg.tag,width:W,height:H,fps});
  let err=null;
  const enc=new VideoEncoder({
    output:(chunk)=>{
      const b=new Uint8Array(chunk.byteLength);chunk.copyTo(b);
      mux.addFrame(b,chunk.timestamp,chunk.type==='key');
    },
    error:e=>{err=e;}
  });
  enc.configure({codec:cfg.codec,width:W,height:H,bitrate,framerate:fps,latencyMode:'quality'});

  cancelExport=false;
  const t1=performance.now();
  try{
    for(let f=0;f<total&&!err;f++){
      if(cancelExport){enc.close();prog(null);App.toast('Video iptal edildi');if(wasPlaying)play();return null;}
      const t=f/fps;
      Doc.render(x,s,0,0,W,H,{transparent:false,time:t});
      const frame=new VideoFrame(c,{timestamp:Math.round(t*1e6),duration:Math.round(1e6/fps)});
      enc.encode(frame,{keyFrame:f%(fps*2)===0});
      frame.close();
      /* kuyruk şişmesin: kodlayıcıyı yakala */
      while(enc.encodeQueueSize>6)await new Promise(r=>setTimeout(r,4));
      if(f%3===0){
        const el=(performance.now()-t1)/1000,eta=el/(f+1)*(total-f-1);
        prog((f+1)/total,`Video ${Math.round((f+1)/total*100)}% · kalan ~${Math.ceil(eta)} sn`);
        await new Promise(r=>setTimeout(r,0));
      }
    }
    if(err)throw err;
    await enc.flush();enc.close();
    prog(.99,'Dosya yazılıyor…');
    await new Promise(r=>setTimeout(r,30));
    const blob=mux.finish();
    prog(null);
    if(opt.noDownload){if(wasPlaying)play();return blob;}
    App.download(App.stamp('poster')+'.webm',blob);
    App.toast(`Video indirildi — ${W}×${H}, ${dur} sn, ${fps} fps (${(blob.size/1048576).toFixed(1)} MB)`,4000);
  }catch(e){
    try{enc.close();}catch(_){}
    prog(null);console.error(e);
    App.toast('Kodlayıcı hata verdi, ekran kaydına düşülüyor…',2500);
    await recordFallback(s,W,H,dur,fps);
  }
  if(wasPlaying)play();
}
/* WebCodecs yoksa: MediaRecorder ile gerçek zamanlı kayıt (kare düşebilir) */
async function recordFallback(s,W,H,dur,fps,opt){
  opt=opt||{};
  if(typeof MediaRecorder==='undefined'){App.toast('Bu tarayıcı video dışa aktarmayı desteklemiyor');return;}
  const k=Math.min(1,1920/Math.max(W,H));
  const w=Math.round(W*k/2)*2,h=Math.round(H*k/2)*2,ss=s*k;
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d',{alpha:false});
  const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){App.toast('Desteklenen video biçimi bulunamadı');return;}
  const stream=c.captureStream(fps);
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.min(24e6,w*h*fps*.1)});
  const chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
  const done=new Promise(r=>rec.onstop=r);
  cancelExport=false;
  rec.start(200);
  const start=performance.now();
  await new Promise(resolve=>{
    function frame(){
      const t=(performance.now()-start)/1000;
      if(t>=dur||cancelExport){resolve();return;}
      Doc.render(x,ss,0,0,w,h,{transparent:false,time:t});
      prog(t/dur,`Video (gerçek zamanlı) ${Math.round(t/dur*100)}%`);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  rec.stop();await done;prog(null);
  if(cancelExport){App.toast('Video iptal edildi');return null;}
  const blob=new Blob(chunks,{type:mime});
  if(opt.noDownload)return blob;
  App.download(App.stamp('poster')+'.webm',blob);
  App.toast(`Video indirildi — ${w}×${h}, gerçek zamanlı kayıt`,3500);
  return blob;
}

window.Motion=Object.assign(M,{
  KINDS,durOf,duration,has,animated,warp,factory,
  play,pause,toggle,seek,syncBtn,exportVideo,prog,
  cancel(){cancelExport=true;},
  videoSize,
  /* varsayılan hareket nesnesi */
  def(){return{kind:'flow',amt:55,stagger:45};},
  init(){
    const b=$('tPlay');
    if(b)b.addEventListener('click',toggle);
    const p=$('prog');
    if(p)p.querySelector('button').addEventListener('click',()=>{cancelExport=true;});
    syncBtn();
  }
});
})();
