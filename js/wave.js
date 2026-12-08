/* POSTER — Karakter dalgası: görseli ya da videoyu hücre hücre ölçüp
   karakterlere, noktalara, tuğlalara ya da izometrik küplere çevirir.

   Motor dışarıdan alındı (sahibinin izniyle, 2026-12-08; izin ve söküm kaydı
   depo içindeki taşıma notlarında). Kaynak 225 satırlık okunur bir tuval
   motoruydu: vendor'lanmadı, **yeniden yazıldı**. Çizim matematiği birebir
   korundu — ızgara ölçüsü, örnekleme adımı, parlaklık eğrisi, dokuz biçemin
   her birinin sayıları ve rampaların karakter dizileri aynen.

   Bizim eklediğimiz (kaynakta yoktu, POSTER'a ait):
     · "katmana ekle" ve seçili katmandan kaynak alma,
     · 2×/3× ölçekli PNG (ızgara aynı, hücre birimi büyüyor),
     · serbest mürekkep/zemin rengi, metni dosyaya yazma,
     · alandan çıkınca video döngüsünü durdurma.

   Kendi çalışma alanı olan bir araç (bkz. js/ascii.js, js/kinetik.js):
   POSTER'ın rayı ve katman paneli bu alanda susar.

   Dışarıya yalnız window.Wave çıkıyor. */
(function(){
const $=id=>document.getElementById(id);
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}

/* ---------------- kataloglar (kaynağın kendi kimlikleri) ----------------
   Etiketler Türkçe, kimlikler kaynağın: biçem adları aynen geçer. */
const STYLES=[
  ['ascii','Karakter'],['dither','Tarama'],['block','Blok'],['pixel','Piksel'],
  ['dots','Nokta'],['mosaic','Mozaik'],['lego','Lego'],['voxel','Voksel'],
  ['glitch','Bozulma']
];
/* ZORUNLU: diziler birebir — bir karakter değişse çıktı kaynaktan ayrışır. */
const RAMPS={
  Standard:' .:-=+*#%@',
  Detailed:" .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  Blocks:' ░▒▓█',
  Minimal:' .:oO@',
  Binary:' 01'
};
const RAMPNAMES=[['Standard','Klasik'],['Detailed','Ayrıntılı'],['Blocks','Blok'],
  ['Minimal','En az'],['Binary','İkilik']];
const INKS=[['#e9e9ec','Beyaz'],['#f5a623','Kehribar'],['#43f57a','Yeşil'],
  ['#5bc8ff','Camgöbeği']];
const BGS=['#050506','#0f0f15','#f4f1ea'];
/* 4×4 sıralı Bayer eşiği — kaynaktaki dizinin aynısı */
const BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
/* "Karakter" biçeminde hücre boyu enin iki katı, ötekilerde kare */
const charAspectOf=style=>style==='ascii'?2:1;

/* ---------------- durum ---------------- */
let st={style:'ascii',cols:120,ramp:'Standard',color:'mono',ink:'#e9e9ec',
  bg:'#050506',brightness:0,contrast:100,invert:false};
let srcData=null,srcW=0,srcH=0,srcName='';
let videoEl=null,vraf=0,vCanvas=null,playing=false;
let rec=null,chunks=[],recording=false;
let cv=null,panel=null,built=false,on=false;
const redraw=[];

/* Bozulma biçemi rastgele dilimler kesiyor. Kaynak doğrudan Math.random
   kullanıyor; biz tohumlanabilir bir üreteç koyduk ki birebir karşılaştırma
   yapılabilsin (Kinetik dersi: rastgeleli yolu kapatma, tohumu eşle).
   Tohum verilmezse davranış kaynağın kendisi: gerçek rastgele. */
let seed=0,seeded=false;
function rnd(){
  if(!seeded)return Math.random();
  seed=(seed*1664525+1013904223)>>>0;
  return seed/4294967296;
}

/* ---------------- kaynak ---------------- */
function stopVideo(){
  if(videoEl){try{videoEl.pause();}catch(e){}}
  videoEl=null;playing=false;
  if(vraf)cancelAnimationFrame(vraf);
  vraf=0;
}
/* görsel: en çok 900 px'e indirilip piksel olarak okunuyor (kaynağın ölçüsü) */
function putImage(img,name){
  const maxW=900;
  let w=img.width||img.naturalWidth,h=img.height||img.naturalHeight;
  const s=Math.min(1,maxW/w);
  w=Math.max(1,Math.round(w*s));h=Math.max(1,Math.round(h*s));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.drawImage(img,0,0,w,h);
  srcData=x.getImageData(0,0,w,h);srcW=w;srcH=h;
  if(name)srcName=name;
  draw();hint();
}
function useImage(src,name){
  stopVideo();
  const img=new Image();img.crossOrigin='anonymous';
  img.onload=()=>{putImage(img,name);};
  img.onerror=()=>App.toast('Görsel açılamadı');
  img.src=src;
}
function useVideo(src,name){
  stopVideo();
  const v=document.createElement('video');
  v.src=src;v.muted=true;v.loop=true;v.playsInline=true;v.crossOrigin='anonymous';
  v.onloadeddata=()=>{
    videoEl=v;srcName=name||'';playing=true;
    v.play().catch(()=>{});
    startTick();sync2();hint();
  };
  v.onerror=()=>App.toast('Video açılamadı');
  v.load();
}
/* video karesi: en çok 640 px (kaynağın ölçüsü) */
function videoFrame(){
  const v=videoEl;if(!v||!v.videoWidth)return;
  const maxW=640;
  let w=v.videoWidth,h=v.videoHeight;
  const s=Math.min(1,maxW/w);
  w=Math.round(w*s);h=Math.round(h*s);
  if(!vCanvas)vCanvas=document.createElement('canvas');
  if(vCanvas.width!==w||vCanvas.height!==h){vCanvas.width=w;vCanvas.height=h;}
  const x=vCanvas.getContext('2d');x.drawImage(v,0,0,w,h);
  srcData=x.getImageData(0,0,w,h);srcW=w;srcH=h;
}
function startTick(){
  if(vraf)cancelAnimationFrame(vraf);
  const tick=()=>{
    if(!videoEl)return;
    videoFrame();draw();
    if(videoEl&&!videoEl.paused&&!videoEl.ended)vraf=requestAnimationFrame(tick);
  };
  vraf=requestAnimationFrame(tick);
}
function togglePlay(){
  const v=videoEl;if(!v)return;
  if(v.paused){v.play().catch(()=>{});playing=true;startTick();}
  else{v.pause();playing=false;if(vraf)cancelAnimationFrame(vraf);vraf=0;}
  sync2();
}
function useFile(f){
  if(!f)return;
  if(f.type&&f.type.indexOf('video/')===0)useVideo(URL.createObjectURL(f),f.name);
  else useImage(URL.createObjectURL(f),f.name);
}
/* POSTER eki: alan hiç boş durmasın — kendi üretilmiş sahnemiz */
function sample(){
  return App.synthScene().then(c=>{putImage(c,'Örnek sahne');});
}
/* POSTER eki: belgedeki seçili görsel katmanını kaynak yap */
function fromLayer(){
  const L=window.Editor&&Editor.selected&&Editor.selected();
  const img=L&&window.Doc&&Doc.imageSource?Doc.imageSource(L):null;
  if(!img){App.toast('Önce bir görsel katmanı seç');return;}
  stopVideo();
  putImage(img,'Seçili katman');
  sync2();
}

/* ---------------- motor: birebir taşındı ---------------- */
function lum(r,g,b){return (0.299*r+0.587*g+0.114*b)/255;}
function gray(L){const v=(L*255)|0;return 'rgb('+v+','+v+','+v+')';}
function sc3(a,f){
  return 'rgb('+(Math.min(255,a[0]*f)|0)+','+(Math.min(255,a[1]*f)|0)+','+
    (Math.min(255,a[2]*f)|0)+')';
}
function roundRect(x,X,Y,W,H,r){
  r=Math.min(r,W/2,H/2);
  x.beginPath();x.moveTo(X+r,Y);
  x.arcTo(X+W,Y,X+W,Y+H,r);x.arcTo(X+W,Y+H,X,Y+H,r);
  x.arcTo(X,Y+H,X,Y,r);x.arcTo(X,Y,X+W,Y,r);
  x.closePath();
}
/* izometrik küp: üst yüz ×1,18 · sol ×0,62 · sağ ×0,88 */
function drawCube(x,px,py,s,R,G,B,L,colored){
  const base=colored?[R,G,B]:[L*255,L*255,L*255];
  const cx=px+s/2;
  const poly=(pts,col)=>{
    x.fillStyle=col;x.beginPath();x.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)x.lineTo(pts[i][0],pts[i][1]);
    x.closePath();x.fill();
  };
  poly([[cx,py],[px+s,py+s*0.25],[cx,py+s*0.5],[px,py+s*0.25]],sc3(base,1.18));
  poly([[px,py+s*0.25],[cx,py+s*0.5],[cx,py+s],[px,py+s*0.75]],sc3(base,0.62));
  poly([[cx,py+s*0.5],[px+s,py+s*0.25],[px+s,py+s*0.75],[cx,py+s]],sc3(base,0.88));
}
/* ızgara: kolon sayısı ayardan, satır kaynağın oranından.
   Hücre eni 1200/kolon, 3 ile 12 arasına kırpılır — ölçek yalnız birimi büyütür,
   düzeni değiştirmez (POSTER eki). */
function geom(scale){
  const k=scale||1;
  const aspect=srcH/srcW;
  const charAspect=charAspectOf(st.style);
  const cols=st.cols;
  const rows=Math.max(1,Math.round(cols*aspect/charAspect));
  const cellW=Math.max(3,Math.min(12,Math.floor(1200/cols)))*k;
  const cellH=cellW*charAspect;
  return {cols:cols,rows:rows,cellW:cellW,cellH:cellH,charAspect:charAspect};
}
/* her hücrenin ortalaması: iki piksel atlayarak (kaynağın hız kısaltması) */
function eachCell(cb){
  if(!srcData)return;
  const g=geom(),cols=g.cols,rows=g.rows;
  const sw=srcW,sh=srcH,d=srcData.data;
  const scx=sw/cols,scy=sh/rows;
  const bright=st.brightness/100,contrast=st.contrast/100;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const x0=(c*scx)|0,y0=(r*scy)|0;
    const x1=Math.min(sw,((c+1)*scx)|0)||x0+1,y1=Math.min(sh,((r+1)*scy)|0)||y0+1;
    let R=0,G=0,B=0,n=0;
    for(let yy=y0;yy<y1;yy+=2)for(let xx=x0;xx<x1;xx+=2){
      const i=(yy*sw+xx)*4;R+=d[i];G+=d[i+1];B+=d[i+2];n++;
    }
    n=n||1;R/=n;G/=n;B/=n;
    let L=lum(R,G,B);
    L=(L-0.5)*contrast+0.5+bright;
    if(st.invert)L=1-L;
    L=Math.max(0,Math.min(1,L));
    cb(r,c,R,G,B,L);
  }
}
/* bozulma: hücreler ara tuvale basılır, iki tint kaydırılır, 8 dilim yırtılır */
function drawGlitch(x,target,cellW,cellH,colored){
  const off=document.createElement('canvas');
  off.width=target.width;off.height=target.height;
  const ox=off.getContext('2d');
  ox.fillStyle=st.bg;ox.fillRect(0,0,off.width,off.height);
  eachCell((r,c,R,G,B,L)=>{
    ox.fillStyle=colored?'rgb('+(R|0)+','+(G|0)+','+(B|0)+')':gray(L);
    ox.fillRect(c*cellW,r*cellH,cellW,cellH);
  });
  x.fillStyle=st.bg;x.fillRect(0,0,target.width,target.height);
  x.drawImage(off,0,0);
  const tint=(col,dx)=>{
    const t=document.createElement('canvas');
    t.width=target.width;t.height=target.height;
    const tx=t.getContext('2d');
    tx.drawImage(off,0,0);
    tx.globalCompositeOperation='source-in';
    tx.fillStyle=col;tx.fillRect(0,0,target.width,target.height);
    x.globalCompositeOperation='lighter';x.globalAlpha=0.45;
    x.drawImage(t,dx,0);
  };
  const off2=Math.max(3,cellW*0.8);
  tint('#ff2b4e',-off2);tint('#12e0ff',off2);
  x.globalAlpha=1;x.globalCompositeOperation='source-over';
  for(let i=0;i<8;i++){
    const sy=rnd()*target.height;
    const sh=4+rnd()*(target.height*0.06);
    const dx=(rnd()-0.5)*target.width*0.05;
    x.drawImage(target,0,sy,target.width,sh,dx,sy,target.width,sh);
  }
}
/* tek çizim yolu: ekran da, çıktı da buradan geçiyor */
function paint(target,scale){
  if(!target||!srcData)return;
  const g=geom(scale),cols=g.cols,rows=g.rows,cellW=g.cellW,cellH=g.cellH;
  target.width=cols*cellW;target.height=rows*cellH;
  const x=target.getContext('2d');
  x.fillStyle=st.bg;x.fillRect(0,0,target.width,target.height);
  const ramp=RAMPS[st.ramp]||RAMPS.Standard;
  const colored=st.color==='color';
  const style=st.style;
  if(style==='glitch'){drawGlitch(x,target,cellW,cellH,colored);}
  else{
    if(style==='ascii'){
      x.textBaseline='top';
      x.font=(cellH*1.02)+"px 'IBM Plex Mono', monospace";
    }
    eachCell((r,c,R,G,B,L)=>{
      const px=c*cellW,py=r*cellH;
      const own='rgb('+(R|0)+','+(G|0)+','+(B|0)+')';
      if(style==='ascii'){
        const ch=ramp[Math.round(L*(ramp.length-1))];
        if(ch===' '||ch===undefined)return;
        x.fillStyle=colored?own:st.ink;
        x.fillText(ch,px,py);
      }else if(style==='dots'){
        const rad=L*0.62*cellW;
        if(rad<0.3)return;
        x.fillStyle=colored?own:st.ink;
        x.beginPath();x.arc(px+cellW/2,py+cellH/2,rad,0,7);x.fill();
      }else if(style==='dither'){
        const th=(BAYER[r%4][c%4]+0.5)/16;
        if(L<=th)return;
        x.fillStyle=colored?own:st.ink;
        x.fillRect(px,py,cellW,cellH);
      }else if(style==='mosaic'){
        const gp=Math.max(1,cellW*0.14);
        x.fillStyle=colored?own:gray(L);
        roundRect(x,px+gp/2,py+gp/2,cellW-gp,cellH-gp,cellW*0.16);x.fill();
      }else if(style==='lego'){
        x.fillStyle=colored?own:gray(L);
        roundRect(x,px,py,cellW-1,cellH-1,cellW*0.2);x.fill();
        const mx=px+cellW/2,my=py+cellH/2;
        x.fillStyle='rgba(255,255,255,0.22)';
        x.beginPath();x.arc(mx,my,cellW*0.26,0,7);x.fill();
        x.fillStyle='rgba(0,0,0,0.2)';
        x.beginPath();x.arc(mx,my,cellW*0.32,0.7,2.2);x.fill();
      }else if(style==='voxel'){
        drawCube(x,px,py,cellW,R,G,B,L,colored);
      }else{
        /* block ve pixel: tek fark hücre arası boşluk */
        const gp=style==='pixel'?1:0;
        x.fillStyle=colored?own:gray(L);
        x.fillRect(px,py,cellW-gp,cellH-gp);
      }
    });
  }
  return target;
}
function draw(){if(cv)paint(cv,1);}

/* ---------------- metin ---------------- */
function textOut(){
  if(!srcData)return '';
  const ramp=RAMPS[st.ramp]||RAMPS.Standard;
  const lines=[];
  let cur=-1,row='';
  eachCell((r,c,R,G,B,L)=>{
    if(r!==cur){if(cur!==-1)lines.push(row);row='';cur=r;}
    row+=ramp[Math.round(L*(ramp.length-1))]||' ';
  });
  lines.push(row);
  return lines.join('\n');
}

/* ---------------- çıktılar ---------------- */
function png(scale){
  if(!srcData){App.toast('Önce bir kaynak seç');return;}
  const t=document.createElement('canvas');
  paint(t,scale||1);
  t.toBlob(b=>{
    if(b)App.download(App.stamp('poster-dalga')+'.png',b);
  },'image/png');
}
function toLayer(){
  if(!srcData){App.toast('Önce bir kaynak seç');return;}
  if(!cv)return;
  const c=document.createElement('canvas');
  c.width=cv.width;c.height=cv.height;
  c.getContext('2d').drawImage(cv,0,0);
  c._name='Dalga';
  if(window.Editor&&Editor.addImage){
    Editor.addImage(c);
    Editor.commit&&Editor.commit();
    App.toast('Katmana eklendi');
  }
}
function copyText(){
  if(st.style!=='ascii'){App.toast('Metin yalnız Karakter biçeminde çıkar');return;}
  const t=textOut();
  if(!t){App.toast('Önce bir kaynak seç');return;}
  if(navigator.clipboard&&navigator.clipboard.writeText)
    navigator.clipboard.writeText(t).then(
      ()=>App.toast('Metin kopyalandı ('+t.split('\n').length+' satır)'),
      ()=>App.toast('Kopyalanamadı'));
  else App.toast('Kopyalanamadı');
}
function saveText(){
  if(st.style!=='ascii'){App.toast('Metin yalnız Karakter biçeminde çıkar');return;}
  const t=textOut();
  if(!t){App.toast('Önce bir kaynak seç');return;}
  App.download(App.stamp('poster-dalga')+'.txt',new Blob([t],{type:'text/plain'}));
}
/* WebM kaydı: tuvalin akışını MediaRecorder'a verir (kaynağın yolu) */
function toggleRecord(){
  if(recording){
    if(rec){try{rec.stop();}catch(e){}}
    recording=false;sync2();
    return;
  }
  if(!cv||!cv.captureStream){App.toast('Bu tarayıcı tuval kaydını desteklemiyor');return;}
  try{
    const stream=cv.captureStream(30);chunks=[];
    const mr=new MediaRecorder(stream,{mimeType:'video/webm'});
    rec=mr;
    mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
    mr.onstop=()=>{
      const b=new Blob(chunks,{type:'video/webm'});
      App.download(App.stamp('poster-dalga')+'.webm',b);
    };
    mr.start();recording=true;
    if(videoEl&&videoEl.paused){videoEl.play().catch(()=>{});playing=true;startTick();}
    sync2();
    App.toast('Kayıt başladı — bitirmek için yine bas');
  }catch(e){App.toast('Kayıt başlamadı: '+(e&&e.message||'bilinmeyen'));}
}

/* ---------------- panel yardımcıları (POSTER geleneği) ---------------- */
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}
function pick(par,label,id,opts,get,set){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const sel=document.createElement('select');sel.id=id;
  opts.forEach(p=>{
    const o=document.createElement('option');o.value=p[0];o.textContent=p[1];
    sel.appendChild(o);
  });
  sel.addEventListener('change',()=>set(sel.value));
  const mark=()=>{sel.value=get();};
  mark();redraw.push(mark);
  c.appendChild(sel);par.appendChild(c);
  return sel;
}
function range(par,label,id,min,max,step,get,set,fmt){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const rg=el('div','range');
  const r=document.createElement('input');
  r.type='range';r.id=id;r.min=min;r.max=max;r.step=step;r.value=get();
  rg.append(r,document.createElement('output'));
  c.appendChild(rg);par.appendChild(c);
  App.bindRange(r,fmt);
  r.addEventListener('input',()=>set(parseFloat(r.value)));
  redraw.push(()=>App.setRange(r,get()));
  return r;
}
function toggles(par,label,cls,opts,get,set){
  const c=el('div','ctl');
  if(label)c.appendChild(el('label',null,'<span>'+label+'</span>'));
  const g=el('div','toggles '+(cls||''));
  const btns=opts.map(op=>{
    const b=el('button','toggle',op.t);b.type='button';
    b.addEventListener('click',()=>{set(op.v);mark();});
    g.appendChild(b);return b;
  });
  const mark=()=>btns.forEach((b,i)=>b.classList.toggle('on',get()===opts[i].v));
  mark();redraw.push(mark);
  c.appendChild(g);par.appendChild(c);
  return g;
}
function swatches(par,label,list,get,set){
  const c=el('div','ctl');
  c.appendChild(el('label',null,'<span>'+label+'</span>'));
  const g=el('div','wv-sw');
  const btns=list.map(k=>{
    const b=el('button','wv-chip');b.type='button';
    b.style.background=k[0];b.title=k[1]||k[0];
    b.setAttribute('aria-label',k[1]||k[0]);
    b.addEventListener('click',()=>{set(k[0]);mark();});
    g.appendChild(b);return b;
  });
  const mark=()=>btns.forEach((b,i)=>b.classList.toggle('on',get()===list[i][0]));
  mark();redraw.push(mark);
  c.appendChild(g);par.appendChild(c);
  return g;
}
function colorRow(par,label,get,set){
  const row=el('div','colorrow');
  const cp=document.createElement('input');
  cp.type='color';cp.value=get();
  cp.addEventListener('input',()=>set(cp.value));
  row.append(cp,el('span','note',label));
  par.appendChild(row);
  redraw.push(()=>{cp.value=get();});
  return cp;
}
function buttons(par,list){
  const a=el('div','actions');
  list.forEach(it=>{
    const b=el('button',it.cls||null,it.t);b.type='button';
    if(it.id)b.id=it.id;
    b.addEventListener('click',it.fn);
    a.appendChild(b);
  });
  par.appendChild(a);
  return a;
}
/* ayar yaz: durum değişir, çizim yenilenir, panel kendini günceller */
function set(k,v){
  st[k]=v;
  draw();hint();
  const q=$('wvQuant');
  if(q)q.disabled=st.style!=='ascii';
}

/* ---------------- çalışma alanı ---------------- */
function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','wv-pane');pane.id='wvPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="wv-wrap">'+
      '<div class="wv-board" id="wvBoard">'+
        '<canvas id="wvCv" width="1080" height="720" role="img" '+
          'aria-label="Hücrelere çevrilmiş görsel"></canvas>'+
        '<div class="wv-empty" id="wvEmpty">'+
          '<strong>Bir görsel ya da video seç</strong>'+
          '<span>Buraya da bırakabilirsin · dosya cihazından çıkmaz</span>'+
        '</div>'+
      '</div>'+
      '<p class="wv-hint" id="wvHint">Görsel · video → hücre</p>'+
      '<div class="wv-acts">'+
        '<button class="wv-big" id="wvPick2" type="button">Kaynak seç ↑</button>'+
        '<button class="wv-big" id="wvPng2" type="button">PNG indir</button>'+
        '<button class="wv-big" id="wvLayer2" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('wvCv');
  const board=$('wvBoard');
  board.addEventListener('dragover',e=>{e.preventDefault();board.classList.add('drag');});
  board.addEventListener('dragleave',()=>board.classList.remove('drag'));
  board.addEventListener('drop',e=>{
    e.preventDefault();board.classList.remove('drag');
    const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
    if(f)useFile(f);
  });
  $('wvPick2').addEventListener('click',()=>$('wvFile').click());
  $('wvPng2').addEventListener('click',()=>png(1));
  $('wvLayer2').addEventListener('click',toLayer);
}

/* ---------------- panel ---------------- */
function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel wv-panel');panel.id='wvPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 kaynak ---- */
  const s1=block(panel,'Karakter dalgası <small>görsel · video</small>');
  s1.appendChild(el('p','note','Kaynağı seç, biçemi tut, ızgarayı ayarla. '+
    'Dosya tarayıcıdan dışarı çıkmaz.'));
  const fi=document.createElement('input');
  fi.type='file';fi.id='wvFile';fi.hidden=true;
  fi.accept='image/*,video/*';
  fi.addEventListener('change',e=>{
    const f=e.target.files&&e.target.files[0];
    e.target.value='';
    if(f)useFile(f);
  });
  s1.appendChild(fi);
  buttons(s1,[
    {t:'Dosya seç',cls:'wide',id:'wvPick',fn:()=>fi.click()},
    {t:'Örnek sahne',id:'wvSample',fn:()=>sample().then(sync2)},
    {t:'Seçili katmandan',id:'wvLayerIn',fn:fromLayer}
  ]);
  s1.appendChild(el('p','note sub','<span id="wvSrc">—</span>'));

  /* ---- 02 biçem ---- */
  const s2=block(panel,'Biçem');
  pick(s2,'Biçem','wvStyle',STYLES,()=>st.style,v=>{set('style',v);sync2();});
  pick(s2,'Karakter kümesi','wvRamp',RAMPNAMES,()=>st.ramp,v=>set('ramp',v));
  s2.appendChild(el('p','note sub','Küme yalnız Karakter biçeminde görünür.'));

  /* ---- 03 çözünürlük ---- */
  const s3=block(panel,'Izgara');
  range(s3,'Kolon','wvCols',30,240,2,()=>st.cols,v=>set('cols',v),v=>v+' kolon');
  s3.appendChild(el('p','note sub','<span id="wvDim">—</span>'));

  /* ---- 04 renk ---- */
  const s4=block(panel,'Renk');
  toggles(s4,'Kip','wv-mode',[{v:'mono',t:'Tek mürekkep'},{v:'color',t:'Kaynak rengi'}],
    ()=>st.color,v=>set('color',v));
  swatches(s4,'Mürekkep',INKS,()=>st.ink,v=>set('ink',v));
  colorRow(s4,'mürekkep rengi',()=>st.ink,v=>set('ink',v));
  swatches(s4,'Zemin',BGS.map(c=>[c,c]),()=>st.bg,v=>set('bg',v));
  colorRow(s4,'zemin rengi',()=>st.bg,v=>set('bg',v));
  s4.appendChild(el('p','note sub','Mozaik, Lego, Voksel ve Bozulma tek mürekkep '+
    'kipinde mürekkebi değil griyi kullanır — kaynağın kendi davranışı.'));

  /* ---- 05 ayar ---- */
  const s5=block(panel,'Ayar');
  range(s5,'Parlaklık','wvBri',-40,40,1,()=>st.brightness,
    v=>set('brightness',v),v=>String(v));
  range(s5,'Karşıtlık','wvCon',50,260,2,()=>st.contrast,
    v=>set('contrast',v),v=>v+'%');
  toggles(s5,'Ters çevir','wv-inv',[{v:false,t:'Düz'},{v:true,t:'Ters'}],
    ()=>st.invert,v=>set('invert',v));

  /* ---- 06 video ---- */
  const s6=block(panel,'Video');
  buttons(s6,[
    {t:'▶ Oynat',id:'wvPlay',fn:togglePlay},
    {t:'● WebM kaydı',id:'wvRec',fn:toggleRecord}
  ]);
  s6.appendChild(el('p','note sub','Video kaynak seçilince canlanır; kayıt '+
    'ekranda gördüğün tuvali alır.'));

  /* ---- 07 çıktı ---- */
  const s7=block(panel,'Çıktı');
  buttons(s7,[
    {t:'PNG 1×',fn:()=>png(1)},
    {t:'PNG 2×',fn:()=>png(2)},
    {t:'PNG 3×',fn:()=>png(3)}
  ]);
  buttons(s7,[
    {t:'Metni kopyala',id:'wvQuant',fn:copyText},
    {t:'Metni indir',fn:saveText}
  ]);
  const add=el('button','wide accent','Katmana ekle →');add.type='button';
  add.addEventListener('click',toLayer);
  s7.appendChild(add);
  s7.appendChild(el('p','note sub','2× ve 3× ızgarayı değiştirmez, yalnız hücre '+
    'birimini büyütür — baskıda aynı düzen, keskin kenar.'));
}

/* ---------------- panel ve ipucu tazeleme ---------------- */
function hint(){
  const h=$('wvHint'),dim=$('wvDim'),src=$('wvSrc');
  const g=srcData?geom(1):null;
  const label=(STYLES.find(s=>s[0]===st.style)||[,st.style])[1];
  if(h)h.textContent=srcData?
    (g.cols+' × '+g.rows+' hücre · '+label):'Görsel · video → hücre';
  if(dim&&g)dim.textContent=g.cols+' × '+g.rows+' hücre · '+
    (g.cols*g.cellW)+'×'+(g.rows*g.cellH)+' px';
  if(src)src.textContent=srcName?('Kaynak: '+srcName+
    (videoEl?' (video)':'')+' · '+srcW+'×'+srcH):'—';
  const em=$('wvEmpty');if(em)em.hidden=!!srcData;
}
function sync2(){
  redraw.forEach(f=>{try{f();}catch(e){}});
  const p=$('wvPlay'),r=$('wvRec');
  if(p){p.textContent=playing?'❚❚ Duraklat':'▶ Oynat';p.disabled=!videoEl;}
  if(r)r.textContent=recording?'■ Kaydı bitir':'● WebM kaydı';
  const q=$('wvQuant');if(q)q.disabled=st.style!=='ascii';
  const rp=$('wvRamp');if(rp)rp.closest('.ctl').classList.toggle('off',st.style!=='ascii');
  hint();
}

/* ---------------- araca girip çıkma ---------------- */
function build(){
  if(built)return;
  built=true;
  buildPane();buildPanel();
  sample().then(sync2,sync2);
}
function sync(tool){
  if(!built){
    if(tool!=='wave')return;
    build();
  }
  on=tool==='wave';
  const pane=$('wvPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    if(videoEl&&playing&&!vraf)startTick();
    draw();sync2();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
    /* alandan çıkınca arkada iş bırakma (ASCII stüdyo dersi) */
    if(vraf){cancelAnimationFrame(vraf);vraf=0;}
    if(videoEl){try{videoEl.pause();}catch(e){}}
  }
}

window.Wave={sync,
  get settings(){return st;},
  /* testler için: motor ve iç parçalar doğrudan çağrılabilsin */
  _build:build,_cv:()=>cv,_paint:paint,_geom:geom,_text:textOut,_set:set,
  _put:putImage,_use:useFile,_sample:sample,_sync:sync2,
  _src:()=>({data:srcData,w:srcW,h:srcH,name:srcName}),
  _fromLayer:fromLayer,_layer:toLayer,
  _seed:n=>{seeded=n!=null;seed=(n||0)>>>0;},
  _catalogs:{STYLES,RAMPS,RAMPNAMES,INKS,BGS}};
})();
