/* POSTER — taş işi: yazıyı ya da bir PNG'yi gerçek taş/düğme fotoğraflarıyla diziyor.
   Maske, iskelet, yerleşim, renklendirme, PNG ve GIF çıkışı.

   Kendi çalışma alanı olan bir araç: sabit 1600×1000 tuvali, kendi boru hattı ve kendi
   dışa aktarımı var; POSTER belgesine dokunmaz (istenirse çıktısı katman olarak eklenir).

   Boru hattı:  regen() → buildMask() → layout() → render()
     buildMask  maske + mesafe alanları + Zhang–Suen iskeleti + yollar
     layout     tohumlu rastgelelikle taş yerleri (çakışma ızgarası)
     render     oturmuş taşlar bir tamponda, ortaya çıkanlar üstünde

   Ad çakışması yok: W/H/MS, $, clamp, lerp, debounce, mulberry32 burada yereldir. */
(function(){
const $=id=>document.getElementById(id);

/* ---------------- sabitler ---------------- */
const W=1600,H=1000,MS=2;      /* tuval; maske yarı çözünürlükte */
const MW=W/MS,MH=H/MS;
const STAR_PATH='M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z';

/* on yazı tipi; hepsi özgür lisanslı, projenin içinden sunuluyor (assets/fonts).
   fill: bu yüzle harfler öntanımlı olarak dolu diziliyor.
   noLig: Fraktur yüzlerde "ck/ch/tz" tek bir eski harfe kaynıyor — harfleri tek tek bas. */
const FONTS=[
  {fam:'Mea Culpa',label:'Mea Culpa'},
  {fam:'Grenze Gotisch',label:'Grenze Gotisch',fill:true},
  {fam:'Lobster',label:'Lobster'},
  {fam:'Fredoka',label:'Fredoka'},
  {fam:'Ballet',label:'Ballet'},
  {fam:'Great Vibes',label:'Great Vibes'},
  {fam:'Lovers Quarrel',label:'Lovers Quarrel'},
  {fam:'Yellowtail',label:'Yellowtail'},
  {fam:'Poppins',label:'Poppins'},
  {fam:'Monoton',label:'Monoton'}
];
const BGS=[{c:'#EDECEA',n:'soluk gri'},{c:'#FFFFFF',n:'beyaz'},{c:'#3E3D40',n:'kömür'}];
/* hazır renkler: [ton, koyuluk, canlılık] */
const COLPRESETS=[[345,42,32],[330,30,55],[10,45,40],[280,40,30],[250,38,35],
  [200,40,40],[150,45,25],[45,35,55],[0,60,85],[0,20,0]];
/* "yalnız bu renk" noktaları — famOf()'un döndürdüğü aileler */
const FAMS=[['red','kırmızı','#D7263D'],['pink','pembe','#F27DB4'],['orange','turuncu','#F29B38'],
  ['yellow','sarı','#F4D03F'],['brown','kahve','#8B5A3C'],['green','yeşil','#3DA35D'],
  ['blue','mavi','#3C7DDE'],['purple','mor','#8C5BD6'],['white','beyaz','#F7F4EF'],['black','siyah','#2B272A']];

const st={
  mode:'text',text:'Sick',font:'Mea Culpa',img:null,invert:false,
  sMin:16,sMax:34,den:.84,chaos:.08,star:.09,fancy:.10,palette:'all',
  mat:'stones',colMode:'real',
  hue:345,shade:.42,vivid:.32,cols:[{hue:345,shade:.42,vivid:.32}],ci:0,
  gifSpeed:.47,gifW:1200,fill:false,
  bg:'#EDECEA',grain:true,scale:3,transp:false,crop:false,
  seed:(Math.random()*1e9)|0
};

/* ---------------- yardımcılar ---------------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);
  t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms);};}
function rgb2hsl(c){
  let r=c[0]/255,g=c[1]/255,b=c[2]/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,s=0;const l=(mx+mn)/2;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);
    h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}
  return[h,s,l];
}
function hsl2rgb(h,s,l){
  h=(((h%360)+360)%360)/360;
  if(!s){const v=l*255;return[v,v,v];}
  const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;
  const f=t=>{if(t<0)t+=1;if(t>1)t-=1;
    return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};
  return[f(h+1/3)*255,f(h)*255,f(h-1/3)*255];
}
const hexOf=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
const hexRGB=h=>h.match(/\w\w/g).map(x=>parseInt(x,16));

/* ---------------- "kendi rengim" modeli ---------------- */
/* kaydırıcı → gerçek doygunluk/parlaklık aralığı: uçlarda taş görünümü bozulmasın */
const satOf=v=>lerp(.05,.92,v);
const lightOf=v=>lerp(.84,.26,v);
const VARIANTS=[[0,0],[-7,.05],[7,-.05]];  /* aynı renkten üç ince çeşitleme */

/* Tarayıcı taş fotoğraflarının pikselini okumamıza izin veriyor mu?
   Sayfa `file://` ile açıldığında Chrome yerel görselleri "başka kaynak" sayıyor:
   tuval kirleniyor, `getImageData`/`toBlob` SecurityError atıyor. O zaman kendi
   rengini karıştırmak, topuz üretmek ve dışa aktarmak çalışmıyor — ama çizim çalışıyor.
   Bir kez ölçüp öğreniyoruz; araç çökmek yerine o özellikleri kapatıp sebebini yazıyor. */
let pixelsOK=null;
function canReadPixels(){
  if(pixelsOK!==null)return pixelsOK;
  if(!sprites.length)return true;
  try{
    const c=document.createElement('canvas');c.width=c.height=1;
    const x=c.getContext('2d');x.drawImage(sprites[0].img,0,0);
    x.getImageData(0,0,1,1);
    pixelsOK=true;
  }catch(e){pixelsOK=false;}
  return pixelsOK;
}
/* Gerçek taş fotoğrafını yeniden renklendir: fasetlerini (açık/koyu deseni) koru,
   tonu, doygunluğu ve genel koyuluğu değiştir. */
function makeTints(sp,col){
  if(!canReadPixels())return[sp.img,sp.img,sp.img];
  if(!sp.px){
    const c=document.createElement('canvas');c.width=sp.w;c.height=sp.h;
    const x=c.getContext('2d');x.drawImage(sp.img,0,0);
    sp.px=x.getImageData(0,0,sp.w,sp.h);
    const d=sp.px.data;let s=0,s2=0,n=0;
    for(let i=0;i<d.length;i+=4)if(d[i+3]>128){
      const L=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;s+=L;s2+=L*L;n++;}
    sp.meanL=n?s/n:.6;
    const sd=n?Math.sqrt(Math.max(1e-4,s2/n-sp.meanL*sp.meanL)):.15;
    sp.k=clamp(.17/sd,.8,2.6);   /* sönük fotoğrafın faset farkını büyüt, sert olanı yumuşat */
  }
  const src=sp.px.data,mid=lightOf(col.shade),sat=satOf(col.vivid);
  return VARIANTS.map(([dh,dl])=>{
    const c=document.createElement('canvas');c.width=sp.w;c.height=sp.h;
    const x=c.getContext('2d');const id=x.createImageData(sp.w,sp.h);const d=id.data;
    for(let i=0;i<src.length;i+=4){
      const a=src[i+3];if(!a)continue;
      const L=(src[i]*.299+src[i+1]*.587+src[i+2]*.114)/255;
      const l=clamp(mid+dl+(L-sp.meanL)*sp.k,.03,.985);
      const hi=clamp((l-.8)/.18,0,1);           /* parlak fasetler beyaza doğru doygunluğunu yitirir */
      const rgb=hsl2rgb(col.hue+dh,sat*(1-hi*.8),l);
      d[i]=rgb[0];d[i+1]=rgb[1];d[i+2]=rgb[2];d[i+3]=a;
    }
    x.putImageData(id,0,0);
    return c;
  });
}
function stoneImage(s){
  const sp=s.sp;
  if(st.colMode!=='custom'||sp.c==='pearl')return sp.img;   /* inci boyanmaz */
  /* her taş renklerden birine ait: s.cc sabit bir rastgele sayı, yani renk eklemek yerleşimi bozmaz */
  const n=st.cols.length,ci=Math.min(n-1,Math.floor((s.cc||0)*n)),col=st.cols[ci];
  const key=col.hue+'|'+col.shade.toFixed(3)+'|'+col.vivid.toFixed(3);
  sp.tc=sp.tc||[];
  if(!sp.tc[ci]||sp.tc[ci].key!==key)sp.tc[ci]={key,c:makeTints(sp,col)};
  return sp.tc[ci].c[s.tv];
}

/* `file://` ile açılınca söylenecek söz — tek yerde dursun */
const FILE_MSG='Sayfa dosyadan açıldığı için tarayıcı taş fotoğraflarının pikselini '+
  'okumuyor: indirme ve kendi renklerin kapalı. Proje klasöründe '+
  '"python -m http.server 8080" çalıştırıp http://localhost:8080 adresinden aç.';

/* ---------------- sprite havuzu ---------------- */
let sprites=[],buttonSprites=[],buttonsLoading=null;

/* bir fotoğrafın ortalama renginden renk ailesi (gerçek renkler altındaki noktalar için) */
function famOf(rgb,btn){
  const[h,s,l]=rgb2hsl(rgb);
  if(l<.17)return s>.3&&h>=250&&h<340?'purple':btn?'black':'white';
  if(s<.18&&l<.36)return btn?'black':'white';
  if(s<.16)return l>.52||!btn?'white':'black';
  if(l>.84)return'white';
  if(h>=343||h<12)return l>.56||s<.42?'pink':'red';
  if(h<42)return btn&&(l<.42||s<.3)?'brown':btn&&l>.74&&s<.55?'white':'orange';
  if(h<64)return btn&&l>.76&&s<.55?'white':btn&&l<.3?'brown':'yellow';
  if(h<172)return'green';
  if(h<256)return'blue';
  if(h<292)return'purple';
  return l<.38&&h<322?'purple':'pink';
}
/* Künyeden sprite nesnesi: fotoğrafı yükle, palet etiketlerini çıkar.
   725 istek birden gidiyor; düşen bağlantı bir taşı sessizce yok etmesin diye
   başarısız olan bir kez yeniden deniyor (testte sunucu 384/386 düşürmüştü). */
function decode(list,dir,pre,mk){
  const one=(row,i,retry)=>new Promise(res=>{
    const im=new Image();
    im.onload=()=>res(mk(row,im));
    im.onerror=()=>{
      if(retry)setTimeout(()=>one(row,i,false).then(res),120+i%7*40);
      else res(null);
    };
    im.src=dir+pre+String(i).padStart(3,'0')+'.webp';
  });
  return Promise.all(list.map((row,i)=>one(row,i,true))).then(a=>a.filter(Boolean));
}
function tagPal(sp,btn){
  const[h,sat,l]=rgb2hsl(sp.rgb);
  const pal=new Set(['all']);
  if(sat>.18&&l>(btn?.5:.55)&&(h>=290||h<=25))pal.add('pink');
  if(sat>.18&&h>160&&h<290)pal.add('cool');
  if(sat<.28||l>.74)pal.add('clear');
  if(!btn&&sp.c==='pearl'){pal.add('pink');pal.add('cool');pal.add('clear');}
  pal.add(!btn&&sp.c==='pearl'?'c:white':'c:'+famOf(sp.rgb,btn));
  sp.pal=pal;
  return sp;
}
function loadSprites(){
  const D=window.StoneData;
  return decode(D.S,'assets/stone/','s',(r,im)=>
    tagPal({c:D.C[r[0]],w:r[1],h:r[2],rgb:[r[3],r[4],r[5]],img:im},false)
  ).then(a=>{sprites=a;});
}
/* düğmeler: ilk isteyene kadar yüklenmiyor (339 fotoğraf) */
function loadButtons(){
  if(!buttonsLoading){
    const D=window.StoneData;
    buttonsLoading=decode(D.B,'assets/button/','b',(r,im)=>
      tagPal({c:'button',w:r[0],h:r[1],rgb:[r[2],r[3],r[4]],img:im},true)
    ).then(a=>{buttonSprites=a;});
  }
  return buttonsLoading;
}
/* bir tür için palete uyan havuz; iki taştan az kalıyorsa süzgeci bırak */
function pool(cat,pal){
  const all=sprites.filter(s=>s.c===cat);
  const f=all.filter(s=>s.pal.has(pal));
  return f.length>=2?f:all;
}
/* kaydırıcı topuzu için: en yumuşak pembe, yeterince büyük fotoğraf */
function softPink(cat){
  let best=null,bs=-1;
  for(const s of sprites)if(s.c===cat){
    const[h,sat,l]=rgb2hsl(s.rgb);
    const score=(h>290||h<25?1:.1)*Math.max(.01,1-Math.abs(sat-.38)*1.6)*
      Math.max(.01,1-Math.abs(l-.72)*2.2)*Math.min(s.w,120);
    if(score>bs){bs=score;best=s;}
  }
  return best||sprites.find(s=>s.c===cat);
}
/* Kaydırıcı topuzları gerçek bir yıldız taşının rengi alınmış hâli: berrak gümüş kristal. */
function silverStar(){
  const sp=(sprites[294]&&sprites[294].c==='star')?sprites[294]:softPink('star');
  if(!sp||!canReadPixels())return drawnStar();
  const c=document.createElement('canvas');c.width=sp.w;c.height=sp.h;
  const x=c.getContext('2d');x.drawImage(sp.img,0,0);
  const id=x.getImageData(0,0,sp.w,sp.h),d=id.data;let s=0,n=0;
  for(let i=0;i<d.length;i+=4)if(d[i+3]>128){s+=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;n++;}
  const mean=n?s/n:.5;
  for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    const L=clamp(.72+((d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255-mean)*1.6,0,1);
    d[i]=255*Math.min(1,L*.93+.05);d[i+1]=255*Math.min(1,L*.95+.05);d[i+2]=255*Math.min(1,L+.06);
    d[i+3]=Math.round(d[i+3]*.92);   /* biraz saydam */
  }
  x.putImageData(id,0,0);
  return c.toDataURL('image/png');
}

/* Fotoğrafın pikseli okunamıyorsa topuz yine de yıldız olsun: aynı yıldız biçimi,
   çizilmiş hâli (SVG, hiçbir piksel okumadan). */
function drawnStar(){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'+
    '<defs><radialGradient id="g" cx="38%" cy="32%">'+
    '<stop offset="0" stop-color="#ffffff"/><stop offset="55%" stop-color="#e9eef5"/>'+
    '<stop offset="1" stop-color="#b9c2cf"/></radialGradient></defs>'+
    '<path fill="url(#g)" stroke="#9aa5b4" stroke-width=".6" d="'+STAR_PATH+'"/></svg>';
  return'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}

/* ---------------- maske ---------------- */
let maskData=null;
const mcv=document.createElement('canvas');mcv.width=MW;mcv.height=MH;
const mctx=mcv.getContext('2d',{willReadFrequently:true});
const fontStack=fam=>'"'+fam+'", "Lobster", cursive';

function drawTextMask(ctx){
  const lines=st.text.split('\n').map(s=>s.replace(/\s+$/,'')).filter((s,i,a)=>s.length||a.length===1);
  if(!lines.join('').trim())return false;
  const noLig=(FONTS.find(f=>f.fam===st.font)||{}).noLig;
  /* ölçüm ve basım: noLig'de her harf tek tek, yüz onları birleştirmesin */
  const measure=t=>{
    if(!noLig){const m=ctx.measureText(t||' ');
      return{l:m.actualBoundingBoxLeft,r:m.actualBoundingBoxRight,
        a:m.actualBoundingBoxAscent,d:m.actualBoundingBoxDescent};}
    const ch=[...(t||' ')];let x=0,l=0,r=0,a=0,d=0;
    ch.forEach((c,i)=>{const m=ctx.measureText(c);
      if(i===0)l=m.actualBoundingBoxLeft;
      r=x+m.actualBoundingBoxRight;
      a=Math.max(a,m.actualBoundingBoxAscent);d=Math.max(d,m.actualBoundingBoxDescent);
      x+=m.width;});
    return{l,r,a,d};
  };
  const draw=(t,x,y)=>{
    if(!noLig){ctx.fillText(t,x,y);return;}
    for(const c of t){ctx.fillText(c,x,y);x+=ctx.measureText(c).width;}
  };
  const base=200;
  ctx.font=base+'px '+fontStack(st.font);
  const ms=lines.map(t=>Object.assign({t},measure(t)));
  const gap=base*0.14;
  const bw=Math.max(...ms.map(m=>m.l+m.r))||1;
  const bh=ms.reduce((s,m)=>s+m.a+m.d,0)+gap*(ms.length-1)||1;
  const k=Math.min((MW*0.88)/bw,(MH*0.8)/bh);   /* sayfanın %88×%80'ine sığdır */
  ctx.font=(base*k)+'px '+fontStack(st.font);
  ctx.fillStyle='#000';
  let y=MH/2-(bh*k)/2;
  for(const m of ms){
    const x=MW/2-((m.l+m.r)*k)/2+m.l*k;
    y+=m.a*k;draw(m.t,x,y);y+=m.d*k+gap*k;
  }
  return true;
}
function drawImageMask(ctx){
  const img=st.img;if(!img)return false;
  const k=Math.min((MW*0.86)/img.width,(MH*0.82)/img.height);
  const w=img.width*k,h=img.height*k;
  ctx.drawImage(img,(MW-w)/2,(MH-h)/2,w,h);
  return{x:Math.round((MW-w)/2),y:Math.round((MH-h)/2),w:Math.round(w),h:Math.round(h)};
}
/* Otsu eşiği: alfası olmayan görselde yazıyı zeminden ayıran parlaklık */
function otsu(hist,total){
  let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
  let sB=0,wB=0,best=0,th=128;
  for(let i=0;i<256;i++){
    wB+=hist[i];if(!wB)continue;
    const wF=total-wB;if(!wF)break;
    sB+=i*hist[i];const mB=sB/wB,mF=(sum-sB)/wF;
    const v=wB*wF*(mB-mF)*(mB-mF);
    if(v>best){best=v;th=i;}
  }
  return th;
}
function buildMask(){
  mctx.clearRect(0,0,MW,MH);
  let ok,rect=null;
  if(st.mode==='text')ok=drawTextMask(mctx);
  else{rect=drawImageMask(mctx);ok=!!rect;}
  const hint=$('psHint');
  if(hint)hint.classList.toggle('on',st.mode==='image'&&!st.img);
  if(!ok){maskData=null;return;}
  const d=mctx.getImageData(0,0,MW,MH).data;
  const m=new Uint8Array(MW*MH);
  if(st.mode==='text'){
    for(let i=0;i<m.length;i++)m[i]=d[i*4+3]>110?1:0;
  }else{
    let transp=0,tot=0;const hist=new Uint32Array(256);
    for(let y=rect.y;y<rect.y+rect.h;y++)for(let x=rect.x;x<rect.x+rect.w;x++){
      const i=(y*MW+x)*4;tot++;
      if(d[i+3]<200)transp++;
      else hist[Math.round(d[i]*.299+d[i+1]*.587+d[i+2]*.114)]++;
    }
    const useAlpha=transp/Math.max(1,tot)>0.03;   /* şeffaflık varsa maske odur */
    const th=useAlpha?0:otsu(hist,tot-transp);
    for(let i=0;i<m.length;i++){
      const a=d[i*4+3];
      if(useAlpha){m[i]=a>128?1:0;continue;}
      if(a<128){m[i]=0;continue;}
      const lum=d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114;
      m[i]=(st.invert?lum>th+8:lum<th-8)?1:0;
    }
    /* tek piksel gürültüyü at */
    const c=m.slice();
    for(let y=1;y<MH-1;y++)for(let x=1;x<MW-1;x++){
      const i=y*MW+x;
      if(c[i]){const n=c[i-1]+c[i+1]+c[i-MW]+c[i+MW];if(n<=1)m[i]=0;}
    }
  }
  /* kenarları temizle: mesafe alanı ve inceltme kenardan taşmasın */
  for(let x=0;x<MW;x++){m[x]=0;m[(MH-1)*MW+x]=0;}
  for(let y=0;y<MH;y++){m[y*MW]=0;m[y*MW+MW-1]=0;}
  const inD=chamfer(m,1),outD=chamfer(m,0);
  const ins=[],outs=[];
  for(let i=0;i<m.length;i++){if(m[i])ins.push(i);else if(outD[i]<=75)outs.push(i);}
  if(!ins.length){maskData=null;return;}
  const sk=zhangSuen(m);
  maskData={m,inD,outD,inside:Int32Array.from(ins),outside:Int32Array.from(outs),
    paths:tracePaths(sk,inD)};
}
/* 3/4 chamfer mesafe dönüşümü: iki geçişte "kenara ne kadar uzağım" alanı */
function chamfer(m,target){
  const w=MW,h=MH,d=new Float32Array(w*h),INF=1e7;
  for(let i=0;i<d.length;i++)d[i]=m[i]===target?INF:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;if(!d[i])continue;let v=d[i];
    if(x>0)v=Math.min(v,d[i-1]+3);
    if(y>0){v=Math.min(v,d[i-w]+3);
      if(x>0)v=Math.min(v,d[i-w-1]+4);
      if(x<w-1)v=Math.min(v,d[i-w+1]+4);}
    d[i]=v;
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x;if(!d[i])continue;let v=d[i];
    if(x<w-1)v=Math.min(v,d[i+1]+3);
    if(y<h-1){v=Math.min(v,d[i+w]+3);
      if(x<w-1)v=Math.min(v,d[i+w+1]+4);
      if(x>0)v=Math.min(v,d[i+w-1]+4);}
    d[i]=v;
  }
  return d;
}
/* Zhang–Suen inceltme → her darbenin 1 px'lik orta çizgisi */
function zhangSuen(src){
  const w=MW,h=MH,img=src.slice();
  let x0=w,x1=0,y0=h,y1=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(img[y*w+x]){
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  x0=Math.max(1,x0);y0=Math.max(1,y0);x1=Math.min(w-2,x1);y1=Math.min(h-2,y1);
  const del=[];let changed=true,guard=0;
  while(changed&&guard++<200){
    changed=false;
    for(let pass=0;pass<2;pass++){
      del.length=0;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const i=y*w+x;if(!img[i])continue;
        const p2=img[i-w],p3=img[i-w+1],p4=img[i+1],p5=img[i+w+1],
              p6=img[i+w],p7=img[i+w-1],p8=img[i-1],p9=img[i-w-1];
        const B=p2+p3+p4+p5+p6+p7+p8+p9;if(B<2||B>6)continue;
        const A=(!p2&&p3)+(!p3&&p4)+(!p4&&p5)+(!p5&&p6)+(!p6&&p7)+(!p7&&p8)+(!p8&&p9)+(!p9&&p2);
        if(A!==1)continue;
        if(pass===0){if(p2&&p4&&p6)continue;if(p4&&p6&&p8)continue;}
        else{if(p2&&p4&&p8)continue;if(p2&&p6&&p8)continue;}
        del.push(i);
      }
      for(const i of del)img[i]=0;
      if(del.length)changed=true;
    }
  }
  return img;
}
/* İskeleti yollara çevir: kısa saçakları buda, uçlardan yürü, yumuşat,
   teğet ve yarı genişlik (hw) ver, soldan sağa sırala (ortaya çıkma sırası bu). */
function tracePaths(sk,inD){
  const w=MW,N=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
  const nb=i=>{let c=0;for(const o of N)c+=sk[i+o];return c;};
  for(let rep=0;rep<2;rep++){
    for(let i=w;i<sk.length-w;i++){
      if(!sk[i]||nb(i)!==1)continue;
      let maxD=inD[i];
      const lim=()=>Math.min(70,Math.max(4,maxD/3*1.7));
      const walked=[i];let prev=-1,cur=i,hitJunction=false;
      while(walked.length<=lim()){
        let next=-1;
        for(const o of N){const j=cur+o;if(sk[j]&&j!==prev&&!walked.includes(j)){next=j;break;}}
        if(next<0)break;
        if(nb(next)>2){hitJunction=true;maxD=Math.max(maxD,inD[next]);break;}
        walked.push(next);prev=cur;cur=next;maxD=Math.max(maxD,inD[next]);
      }
      if(hitJunction&&walked.length<=lim())for(const j of walked)sk[j]=0;
    }
  }
  const vis=new Uint8Array(sk.length),paths=[];
  /* yürüyüş: yönü koru, köşegen adımı biraz cezalandır */
  const walk=start=>{
    const p=[start];vis[start]=1;let cur=start,dx=0,dy=0;
    for(;;){
      let best=-1,bs=-1e9;const cx=cur%w,cy=(cur/w)|0;
      for(const o of N){
        const j=cur+o;if(!sk[j]||vis[j])continue;
        const jx=j%w-cx,jy=((j/w)|0)-cy;const len=Math.hypot(jx,jy);
        const s=(jx*dx+jy*dy)/len-(len>1?.15:0);
        if(s>bs){bs=s;best=j;}
      }
      if(best<0)break;
      vis[best]=1;p.push(best);
      const nx=best%w-cx,ny=((best/w)|0)-cy;
      dx=dx*.5+nx*.5;dy=dy*.5+ny*.5;cur=best;
    }
    return p;
  };
  const ends=[];
  for(let i=w;i<sk.length-w;i++)if(sk[i]&&nb(i)===1)ends.push(i);
  ends.sort((a,b)=>(a%w)-(b%w));
  for(const e of ends)if(!vis[e]){const p=walk(e);if(p.length>=3)paths.push(p);}
  for(let i=w;i<sk.length-w;i++)if(sk[i]&&!vis[i]){const p=walk(i);if(p.length>=4)paths.push(p);}
  return paths.map(p=>{
    const pts=p.map(i=>[(i%w+.5)*MS,(((i/w)|0)+.5)*MS,inD[i]/3*MS]);
    const n=pts.length,out=[];
    for(let k=0;k<n;k++){   /* 7 komşuluk ortalaması: titrek iskeleti yumuşatır */
      let sx=0,sy=0,c=0;
      for(let j=Math.max(0,k-3);j<=Math.min(n-1,k+3);j++){sx+=pts[j][0];sy+=pts[j][1];c++;}
      out.push({x:sx/c,y:sy/c,hw:pts[k][2]});
    }
    for(let k=0;k<n;k++){
      const a=out[Math.max(0,k-3)],b=out[Math.min(n-1,k+3)];
      const tx=b.x-a.x,ty=b.y-a.y,l=Math.hypot(tx,ty)||1;
      out[k].tx=tx/l;out[k].ty=ty/l;
    }
    out.minX=Math.min(...out.map(q=>q.x));
    return out;
  }).sort((a,b)=>a.minX-b.minX);
}
/* dolu harfler için satırlar: harfin içinde kenardan tam d px içerideki çizgi */
function isoPaths(d){
  const key=d.toFixed(1);
  if(!maskData.iso)maskData.iso=new Map();
  if(maskData.iso.has(key))return maskData.iso.get(key);
  const m=maskData.m,inD=maskData.inD,band=new Uint8Array(m.length),half=MS*.8;
  let any=false;
  for(let i=0;i<m.length;i++)if(m[i]){
    const v=inD[i]/3*MS;
    if(v>=d-half&&v<=d+half){band[i]=1;any=true;}
  }
  const res=any?tracePaths(zhangSuen(band),inD):[];
  maskData.iso.set(key,res);
  return res;
}

/* ---------------- yerleşim ---------------- */
let stones=[];
function layout(){
  stones=[];
  if(!maskData||!sprites.length||(st.mat==='buttons'&&!buttonSprites.length))return;
  const rnd=mulberry32(st.seed);
  const gauss=()=>(rnd()+rnd()+rnd()-1.5)/1.5;
  const rmin=Math.min(st.sMin,st.sMax)/2,rmax=Math.max(st.sMin,st.sMax)/2;
  const den=st.den,c=st.chaos;
  /* dolu harfte taşlar omuz omuza oturur, boşluk daha sıkı */
  const gap=lerp(rmax*1.25,1.2,Math.pow(den,.8))*(st.fill?.45:1);
  const spill=c*(rmax*1.2+10);
  const cell=2*rmax+gap+1;
  const gw=Math.ceil(W/cell)+2,gh=Math.ceil(H/cell)+2;
  const grid=new Array(gw*gh);
  const MAX=4000;
  /* çakışma ızgarası: yalnız komşu dokuz hücreye bak */
  const fits=(x,y,r)=>{
    if(x-r<6||y-r<6||x+r>W-6||y+r>H-6)return false;
    const gx=Math.floor(x/cell)+1,gy=Math.floor(y/cell)+1;
    for(let yy=gy-1;yy<=gy+1;yy++)for(let xx=gx-1;xx<=gx+1;xx++){
      const b=grid[yy*gw+xx];if(!b)continue;
      for(const s of b){const dx=s.x-x,dy=s.y-y,m=s.r+r+gap;if(dx*dx+dy*dy<m*m)return false;}
    }
    return true;
  };
  /* taş hangi darbeye ait (-1 = saçılmış) ve o darbenin en sol x'i — ortaya çıkma sırası bundan */
  let group=-1,groupX=0,gid=0;
  const add=(x,y,r)=>{
    const s={x,y,r,g:group,gx:groupX};stones.push(s);
    const k=(Math.floor(y/cell)+1)*gw+Math.floor(x/cell)+1;
    (grid[k]||(grid[k]=[])).push(s);
  };
  const pickR=()=>rmin+(rmax-rmin)*Math.pow(rnd(),1.35);
  const tryPlace=(x,y,r)=>{
    for(let k=0;k<3;k++){
      if(fits(x,y,r)){add(x,y,r);return true;}
      if(r<=rmin)return false;
      r=Math.max(rmin,r*.72);     /* sığmadıysa küçült, üç deneme */
    }
    return false;
  };
  /* harfin dışına ne kadar taşabilir: kenardan uzaklaştıkça olasılık düşer */
  const outsideOK=(x,y)=>{
    const mx=clamp((x/MS)|0,0,MW-1),my=clamp((y/MS)|0,0,MH-1),i=my*MW+mx;
    if(maskData.m[i])return true;
    const dd=maskData.outD[i]/3*MS;
    if(dd>spill)return false;
    return rnd()>(dd/Math.max(spill,1e-3))*.75;
  };
  /* 0) dolu harf: kenara paralel taş sıraları, sonra kalan boşluk — hot-fix transferi gibi */
  const skelMaxHW=Infinity;
  if(st.fill){
    const rLo=Math.max(rmin,rmax*.8),pickRow=()=>rLo+(rmax-rLo)*rnd();
    const rowR=(rLo+rmax)/2,step=2*rowR+gap,d0=rowR+.5;
    for(let row=0;row<12&&stones.length<MAX;row++){
      const paths=isoPaths(d0+row*step);
      if(!paths.length)break;
      for(const path of paths){
        group=gid++;groupX=path.minX;
        let r=pickRow();
        for(const p of path){
          const amp=c*rmax*1.1+.3,o=gauss()*amp;
          const x=p.x-p.ty*o,y=p.y+p.tx*o;
          if(tryPlace(x,y,r)){r=pickRow();if(stones.length>=MAX)break;}
        }
      }
    }
    /* darbelerin içinde kalan yer de taşla doldurulsun, harf gerçekten dolu görünsün */
    group=-1;
    const inD=maskData.inD,ins=maskData.inside;
    const deep=[];
    for(let j=0;j<ins.length;j++)if(inD[ins[j]]/3*MS>=rLo*.9)deep.push(ins[j]);
    for(let t=0,n=Math.min(deep.length*2,80000);t<n&&stones.length<MAX;t++){
      const i=deep[Math.floor(rnd()*deep.length)];
      tryPlace((i%MW+rnd())*MS,(((i/MW)|0)+rnd())*MS,pickRow());
    }
  }
  /* 1) iskelet boyunca: elle yapıştırılmış titrek çizgi; kaos arttıkça gevşer (1→2→3 geçiş) */
  const passes=c<.25?1:c<.6?2:3;
  for(let pass=0;pass<passes&&stones.length<MAX;pass++){
    for(const path of maskData.paths){
      group=gid++;groupX=path.minX;
      let r=pickR();
      for(let k=0;k<path.length;k++){
        const p=path[k];
        if(p.hw>skelMaxHW)continue;
        const amp=c*(p.hw+rmax*.8)*1.15+(1-c)*.6;
        const o=gauss()*amp,a=gauss()*c*rmax;
        const x=p.x-p.ty*o+p.tx*a,y=p.y+p.tx*o+p.ty*a;
        if(c>0&&!outsideOK(x,y))continue;
        if(tryPlace(x,y,r)){r=pickR();if(stones.length>=MAX)break;}
      }
    }
  }
  group=-1;
  /* 2) saçılma: harf alanına (ve kenardan biraz taşarak) rastgele taş */
  if(c>(st.fill?.25:.02)){
    const ins=maskData.inside,outs=maskData.outside;
    const areaPx=ins.length*MS*MS,avgR=(rmin+rmax)/2;
    const target=Math.pow(c,1.3)*lerp(.5,4.5,den)*areaPx/
      (Math.PI*Math.pow(avgR+gap/2,2))*2.2;
    const tries=Math.min(60000,Math.round(target));
    const tot=ins.length+(spill>0?outs.length:0);
    for(let t=0;t<tries&&stones.length<MAX;t++){
      const j=Math.floor(rnd()*tot);
      const i=j<ins.length?ins[j]:outs[j-ins.length];
      const x=(i%MW+rnd())*MS,y=(((i/MW)|0)+rnd())*MS;
      if(j>=ins.length&&!outsideOK(x,y))continue;
      tryPlace(x,y,pickR());
    }
  }
  /* sprite seçimi, döndürme, ayna, renk çeşitlemesi */
  const pal=st.colMode==='custom'?'all':st.palette;
  const P={round:pool('round',pal),heart:pool('heart',pal),fancy:pool('fancy',pal),
    star:pool('star',pal),pearl:pool('pearl',pal)};
  /* tek renk seçildiyse ve o renkte yıldız/kalp yoksa yuvarlağa düş */
  if(pal.startsWith('c:'))for(const k of['heart','fancy','star','pearl'])
    if(!P[k].length||!P[k].every(sp=>sp.pal.has(pal)))P[k]=P.round;
  const BL=st.mat==='buttons'?(()=>{
    const f=buttonSprites.filter(b=>b.pal.has(pal));
    return f.length>=4?f:buttonSprites;
  })():null;
  for(const s of stones){
    if(BL){   /* düğmeyle yazı */
      s.sp=BL[Math.floor(rnd()*BL.length)];s.cat='button';s.rot=rnd()*Math.PI*2;s.k=1;
      s.flip=rnd()<.5?-1:1;s.tv=Math.floor(rnd()*VARIANTS.length);s.cc=rnd();
      continue;
    }
    const u=rnd();
    let cat;
    if(u<st.star)cat=rnd()<.55?'star':'pearl';
    else if(rnd()<st.fancy)cat=rnd()<.5?'heart':'fancy';
    else cat='round';
    const list=P[cat];
    /* büyük taşa yeterince büyük çekilmiş fotoğraf ara, bulanıklaşmasın */
    const need=Math.min(s.r*2.3,88);
    for(let tries=0;tries<8;tries++){
      s.sp=list[Math.floor(rnd()*list.length)];
      if(cat==='pearl'||Math.max(s.sp.w,s.sp.h)>=need)break;
    }
    s.cat=cat;
    s.rot=cat==='heart'?gauss()*.45:rnd()*Math.PI*2;   /* kalp hep yukarı baksın */
    s.k=cat==='pearl'?.9:cat==='round'?1:.98;
    s.flip=rnd()<.5?-1:1;
    s.tv=Math.floor(rnd()*VARIANTS.length);
    s.cc=rnd();
  }
}

/* ---------------- çizim ---------------- */
let cv=null,ctx=null;
let grainCanvas=null,grainURL='';
/* kâğıt greni: tohumlu gürültü + ince çizikler, 512×512 desen */
function makeGrain(){
  const g=document.createElement('canvas');g.width=g.height=512;
  const c=g.getContext('2d'),id=c.createImageData(512,512),d=id.data;
  const rnd=mulberry32(7);
  for(let i=0;i<d.length;i+=4){
    const v=rnd();if(v>.34)continue;
    const k=v<.17?90:255;
    d[i]=d[i+1]=d[i+2]=k;d[i+3]=v<.06||v>.28?16:9;
  }
  c.putImageData(id,0,0);
  c.lineCap='round';
  for(let n=0;n<260;n++){
    const x=rnd()*512,y=rnd()*512,a=rnd()*Math.PI*2,l=6+rnd()*26;
    c.strokeStyle=rnd()<.5?'rgba(90,90,95,.06)':'rgba(255,255,255,.18)';
    c.lineWidth=.6+rnd()*.8;
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(x+Math.cos(a+.6)*l*.5,y+Math.sin(a+.6)*l*.5,x+Math.cos(a)*l,y+Math.sin(a)*l);
    c.stroke();
  }
  grainCanvas=g;grainURL=g.toDataURL();
}
const isDark=()=>rgb2hsl(hexRGB(st.bg))[2]<.45;
function drawPaper(c,w,h,s){
  c.fillStyle=st.bg;c.fillRect(0,0,w,h);
  if(st.grain&&!isDark()){
    const pat=c.createPattern(grainCanvas,'repeat');
    c.save();c.scale(s,s);c.fillStyle=pat;c.fillRect(0,0,w/s+2,h/s+2);c.restore();
  }
}
/* tuvalin etrafındaki sayfa da aynı kâğıdı giyer, iş zemine karışsın */
function syncSheet(){
  const sh=$('psSheet');if(!sh)return;
  sh.style.backgroundColor=st.bg;
  sh.classList.toggle('dark',isDark());
  const gr=$('psGrainRow');if(gr)gr.classList.toggle('ps-hide',isDark());
  if(st.grain&&!isDark()){
    const k=(cv&&cv.clientWidth/W)||.4;
    sh.style.backgroundImage='url('+grainURL+')';
    sh.style.backgroundSize=(512*k)+'px '+(512*k)+'px';
  }else sh.style.backgroundImage='none';
}
function drawStone(c,s,sc0,alpha,pop){
  const sp=s.sp;if(!sp)return;
  if(alpha==null)alpha=1;if(pop==null)pop=1;
  const D=s.r*2*s.k*pop;
  const sc=D/Math.max(sp.w,sp.h);
  const w=sp.w*sc,h=sp.h*sc;
  c.save();
  c.globalAlpha=alpha;
  c.shadowColor=c.__dark?'rgba(0,0,0,0.55)':'rgba(60,50,55,0.32)';
  c.shadowBlur=Math.max(1.5,s.r*.5)*sc0;
  c.shadowOffsetX=s.r*.10*sc0;
  c.shadowOffsetY=s.r*.20*sc0+.6*sc0;
  c.translate(s.x,s.y);c.rotate(s.rot);
  if(s.cat!=='heart')c.scale(s.flip,1);
  c.drawImage(stoneImage(s),-w/2,-h/2,w,h);
  c.restore();
}
/* oturmuş taşlar bu tamponda birikir; üstte yalnız "düşmekte" olanlar çizilir */
const settled=document.createElement('canvas');settled.width=W;settled.height=H;
const sctx=settled.getContext('2d');
let anim=null;
/* ortaya çıkma animasyonunun zamanlaması — GIF de aynı eğriyi kullanıyor */
function revealTiming(n,total){
  if(!total)return{DUR:300,stagger:Math.min(5,650/Math.max(1,n))};
  const DUR=Math.max(160,Math.min(520,total*.22));
  return{DUR,stagger:Math.max(0,total-DUR)/Math.max(1,n-1)};
}
/* sıra: darbe darbe soldan sağa, gevşek taşlar x'ine göre araya giriyor */
function revealList(list){
  const onPath=list.filter(s=>s.g>=0).sort((a,b)=>a.gx-b.gx||a.g-b.g);
  const loose=list.filter(s=>!(s.g>=0)).sort((a,b)=>a.x-b.x);
  const out=[];let j=0,lastG=-1;
  for(const s of onPath){
    if(s.g!==lastG){lastG=s.g;while(j<loose.length&&loose[j].x<s.gx)out.push(loose[j++]);}
    out.push(s);
  }
  while(j<loose.length)out.push(loose[j++]);
  return out;
}
const popOf=e=>.55+.45*e+Math.sin(e*Math.PI)*.12;   /* küçük bir yay: taş yerine oturuyor */
function render(animate,total){
  if(!ctx)return;
  if(anim)cancelAnimationFrame(anim.raf);
  syncSheet();
  ctx.__dark=sctx.__dark=isDark();
  sctx.clearRect(0,0,W,H);
  drawPaper(sctx,W,H,1);
  if(!animate||!stones.length||document.hidden){
    for(const s of stones)drawStone(sctx,s,1);
    ctx.drawImage(settled,0,0);
    placeSparkles();
    return;
  }
  const t=revealTiming(stones.length,total),DUR=t.DUR,stagger=t.stagger;
  const seq=revealList(stones);
  const t0=performance.now();
  let done=0;
  const frame=now=>{
    const tm=now-t0;
    while(done<seq.length&&tm-done*stagger>=DUR)drawStone(sctx,seq[done++],1);
    ctx.drawImage(settled,0,0);
    for(let i=done;i<seq.length;i++){
      const lt=(tm-i*stagger)/DUR;if(lt<=0)break;
      const e=1-Math.pow(1-lt,3);
      drawStone(ctx,seq[i],1,e,popOf(e));
    }
    if(done<seq.length)anim={raf:requestAnimationFrame(frame)};
    else{anim=null;placeSparkles();}
  };
  anim={raf:requestAnimationFrame(frame)};
}
/* tuvalin üstünde yedi adet CSS parıltısı, en büyük taşların üstüne konuyor */
function placeSparkles(){
  const box=$('psSparkles');if(!box)return;
  box.innerHTML='';
  if(!stones.length)return;
  const big=stones.slice().sort((a,b)=>b.r-a.r).slice(0,40);
  const rnd=mulberry32(st.seed+3);
  for(let i=0;i<Math.min(7,big.length);i++){
    const s=big[Math.floor(rnd()*big.length)];
    const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
    el.setAttribute('viewBox','0 0 24 24');
    el.innerHTML='<path fill="#fff" d="'+STAR_PATH+'"/>';
    el.style.left=((s.x-s.r*.3)/W*100)+'%';
    el.style.top=((s.y-s.r*.3)/H*100)+'%';
    el.style.animationDelay=(rnd()*3).toFixed(2)+'s';
    const z=.6+s.r/30;el.style.width=el.style.height=(13*z)+'px';
    box.appendChild(el);
  }
}
function updateCount(){
  const n=stones.length,c=$('psCount');
  if(c)c.innerHTML='<b>'+n+'</b> '+(st.mat==='buttons'?'düğme':'taş');
  const s=st.scale,i=$('psExpInfo');
  if(i)i.textContent=(W*s)+' × '+(H*s)+' px'+(st.transp?', zemin yok':'');
}

/* ---------------- boru hattı ---------------- */
async function regen(){
  if(st.mode==='text'){
    try{await document.fonts.load('80px "'+st.font+'"',st.text||'Sick');}catch(e){}
  }
  buildMask();layout();render(true);updateCount();
}
const regenSoon=debounce(regen,220);
const relayoutSoon=debounce(()=>{layout();render(true);updateCount();},90);
const repaint=()=>{render(false);updateCount();};
const recolourSoon=debounce(()=>{render(false);},40);
function reshuffle(){st.seed=(Math.random()*1e9)|0;layout();render(true);updateCount();}

/* ---------------- PNG ---------------- */
/* taşları (istenirse kırpılmış ve şeffaf zeminli) tuvale bas */
function paint(scale,transp,crop){
  let bx=0,by=0,bw=W,bh=H;
  if(crop&&stones.length){
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const s of stones){
      x0=Math.min(x0,s.x-s.r*1.2);y0=Math.min(y0,s.y-s.r*1.2);
      x1=Math.max(x1,s.x+s.r*1.4);y1=Math.max(y1,s.y+s.r*1.6);  /* gölge aşağıda, pay ver */
    }
    const pad=30;
    bx=Math.max(0,x0-pad);by=Math.max(0,y0-pad);
    bw=Math.min(W,x1+pad)-bx;bh=Math.min(H,y1+pad)-by;
  }
  const c=document.createElement('canvas');
  c.width=Math.round(bw*scale);c.height=Math.round(bh*scale);
  const x=c.getContext('2d');
  x.__dark=!transp&&isDark();
  if(!transp)drawPaper(x,c.width,c.height,scale);
  x.scale(scale,scale);x.translate(-bx,-by);
  x.imageSmoothingQuality='high';
  for(const s of stones)drawStone(x,s,scale);
  return c;
}
let exporting=false;
function exportPNG(){
  if(exporting||!stones.length)return;
  exporting=true;
  const btn=$('psDl'),b2=$('psDl2');
  const labels=[btn,b2].filter(Boolean).map(b=>b.textContent);
  [btn,b2].forEach(b=>{if(b){b.textContent='yapıştırılıyor…';b.disabled=true;}});
  const finish=()=>{exporting=false;[btn,b2].forEach((b,i)=>{if(b){b.textContent=labels[i];b.disabled=false;}});};
  setTimeout(()=>{
    try{
      const c=paint(st.scale,st.transp,st.crop);
      c.toBlob(blob=>{
        if(!blob){finish();App.toast('Görsel tarayıcı için fazla büyük — 2× ya da 3× dene',3500);return;}
        App.download(name()+'-'+st.scale+'x.png',blob);
        App.toast('PNG indirildi — '+c.width+'×'+c.height,2600);
        finish();
      },'image/png');
    }catch(e){
      finish();
      App.toast(canReadPixels()?'Görsel kaydedilemedi — daha düşük kalite dene':FILE_MSG,6000);
    }
  },60);
}
function name(){
  const t=st.mode==='text'
    ?st.text.replace(/\s+/g,'-').replace(/[^\p{L}\p{N}-]/gu,'').slice(0,24)
    :'logo';
  return'tas-'+(t||'isi');
}
/* çıktıyı POSTER belgesine görsel katman olarak koy */
function toLayer(){
  if(!stones.length){App.toast('Önce bir yazı ya da PNG ver');return;}
  const c=paint(Math.min(2,2560/W),true,true);
  c._name=st.mat==='buttons'?'Düğme yazı':'Taş yazı';
  if(window.Editor&&Editor.addImage){
    Editor.addImage(c);
    App.toast('Katman olarak eklendi — Poster düzeninde görebilirsin',3000);
  }
}

/* ---------------- GIF ---------------- */
/* hız kaydırıcısı → bütün yazının ortaya çıkma süresi (8 sn yavaş … 0,8 sn hızlı) */
const gifTotal=()=>8000*Math.pow(.1,st.gifSpeed);
const GIF_FPS=25;
let gifBusy=false,gifCancel=false;
/* GIF'i üret ve indir. Üretimin kendisi makeGIF'te: testler onu doğrudan çağırıyor. */
async function exportGIF(){
  const blob=await makeGIF();
  if(!blob)return;
  App.download(name()+'.gif',blob);
  const inf=$('psGifInfo');
  if(inf)inf.textContent=gifInfoText()+' · '+(blob.size/1048576).toFixed(1)+' MB kaydedildi';
  App.toast('GIF indirildi — '+st.gifW+'×'+Math.round(H*st.gifW/W)+
    ', '+(blob._frames||0)+' kare',3400);
}
async function makeGIF(){
  if(gifBusy||!stones.length)return null;
  if(!window.GIF){App.toast('GIF yazıcısı yüklenmedi');return null;}
  gifBusy=true;gifCancel=false;
  const btn=$('psGifDl'),prev=$('psGifPrev');
  if(btn)btn.disabled=true;if(prev)prev.disabled=true;
  const label=btn?btn.textContent:'';
  try{
    const list=revealList(stones),gw=st.gifW,s=gw/W,gh=Math.round(H*s),N=gw*gh;
    const total=gifTotal(),tm0=revealTiming(list.length,total),DUR=tm0.DUR,stagger=tm0.stagger;
    const c=document.createElement('canvas');c.width=gw;c.height=gh;
    const x=c.getContext('2d',{willReadFrequently:true});
    const base=document.createElement('canvas');base.width=gw;base.height=gh;
    const bx=base.getContext('2d');
    /* küçük taşlar blok blok olmasın: yumuşak küçültme */
    x.imageSmoothingQuality=bx.imageSmoothingQuality='high';
    x.__dark=bx.__dark=isDark();
    /* düz kâğıt (gren yok: GIF'i küçük ve temiz tutuyor) */
    bx.fillStyle=st.bg;bx.fillRect(0,0,gw,gh);bx.setTransform(s,0,0,s,0,0);
    const bgc=hexRGB(st.bg);
    const TR=255;   /* şeffaf indis: "olduğu gibi bırak" */
    const w8=window.GIF.Writer({width:gw,height:gh,palette:[bgc],bgIndex:0,loop:0});
    /* önceki karenin tam renkli hâli: değişim buna göre ölçülüyor,
       oturmuş taşlar bir daha kodlanmıyor */
    const last=new Uint8Array(N*3);
    for(let j=0;j<N;j++){last[j*3]=bgc[0];last[j*3+1]=bgc[1];last[j*3+2]=bgc[2];}
    const mask=new Uint8Array(N);
    const frameMs=1000/GIF_FPS,endT=(list.length-1)*stagger+DUR;
    const nFrames=Math.ceil(endT/frameMs)+1;
    /* ilk kare: boş kâğıt */
    let pending={x:0,y:0,w:gw,h:gh,px:new Uint8Array(N),delayMs:400};
    let done=0;
    Motion.prog(0,'GIF hazırlanıyor…');
    for(let fi=1;fi<=nFrames;fi++){
      if(gifCancel){Motion.prog(null);App.toast('GIF iptal edildi');return null;}
      const tm=Math.min(endT,(fi-1)*frameMs);
      while(done<list.length&&tm-done*stagger>=DUR)drawStone(bx,list[done++],s);
      x.setTransform(1,0,0,1,0,0);x.drawImage(base,0,0);x.setTransform(s,0,0,s,0,0);
      for(let i=done;i<list.length;i++){
        const lt=(tm-i*stagger)/DUR;if(lt<=0)break;
        const e=1-Math.pow(1-lt,3);drawStone(x,list[i],s,e,popOf(e));
      }
      const d=x.getImageData(0,0,gw,gh).data;
      /* yalnız değişen dikdörtgen: hem küçük dosya hem hızlı kodlama */
      let x0=gw,y0=gh,x1=-1,y1=-1,cnt=0;
      for(let yy=0;yy<gh;yy++)for(let xx=0,j=yy*gw;xx<gw;xx++,j++){
        const i=j*4,k=j*3;
        const ch=d[i]!==last[k]||d[i+1]!==last[k+1]||d[i+2]!==last[k+2];
        mask[j]=ch?1:0;
        if(ch){cnt++;if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;y1=yy;}
      }
      if(!cnt)pending.delayMs+=frameMs;   /* hiçbir şey değişmedi: önceki kareyi uzat */
      else{
        const w=x1-x0+1,h=y1-y0+1,rgb=new Uint8Array(cnt*3);
        let n=0;
        for(let yy=y0;yy<=y1;yy++)for(let j=yy*gw+x0,e=j+w;j<e;j++)if(mask[j]){
          const i=j*4;rgb[n++]=d[i];rgb[n++]=d[i+1];rgb[n++]=d[i+2];}
        const pal=window.GIF.quantize(rgb,255);
        const near=window.GIF.nearest(pal);
        const px=new Uint8Array(w*h).fill(TR);
        for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
          const j=(y0+yy)*gw+x0+xx;if(!mask[j])continue;
          const i=j*4,r=d[i],g=d[i+1],b=d[i+2];
          px[yy*w+xx]=near(r,g,b);
          last[j*3]=r;last[j*3+1]=g;last[j*3+2]=b;
        }
        w8.frame(pending);
        pending={x:x0,y:y0,w,h,px,palette:pal,delayMs:frameMs,transparent:TR,dispose:1};
      }
      if(fi%3===0){
        Motion.prog(fi/nFrames,'GIF '+Math.round(fi/nFrames*100)+'%');
        await new Promise(r=>setTimeout(r,0));
      }
    }
    pending.delayMs+=2200;w8.frame(pending);   /* bitmiş yazıyı bir süre tut, sonra başa dön */
    Motion.prog(.99,'Dosya yazılıyor…');
    await new Promise(r=>setTimeout(r,20));
    const blob=w8.finish();
    blob._frames=w8.frames;
    Motion.prog(null);
    return blob;
  }catch(e){
    console.error(e);Motion.prog(null);
    App.toast(canReadPixels()?'GIF yapılamadı — S boyutunu dene':FILE_MSG,6000);
    return null;
  }finally{
    if(btn){btn.disabled=false;btn.textContent=label;}
    if(prev)prev.disabled=false;
    gifBusy=false;
  }
}
const gifInfoText=()=>st.gifW+' × '+Math.round(H*st.gifW/W)+' px · döngülü';

/* ---------------- arayüz: küçük yardımcılar ---------------- */
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}
/* kaydırıcı: görünmez yerli input'un üstüne kendi rayımızı ve
   gerçek taş fotoğrafından gelen topuzu çiziyoruz */
const ranges=[];
function range(par,label,o){
  const c=el('div','ps-ctl');
  const top=el('div','ps-ctl-top');
  top.append(el('span',null,label),el('output'));
  const host=el('span','ps-rng'+(o.colour?' ps-cr':''));
  const inp=document.createElement('input');
  inp.type='range';inp.min=o.min;inp.max=o.max;inp.step=o.step||1;inp.value=o.get();
  if(o.aria)inp.setAttribute('aria-label',o.aria);
  host.append(inp,el('span','ps-rng-track'),el('span','ps-rng-thumb'));
  c.append(top,host);
  if(o.ends){
    const e=el('div','ps-ends');
    e.append(el('span',null,o.ends[0]),el('span',null,o.ends[1]));
    c.appendChild(e);
  }
  par.appendChild(c);
  const out=top.querySelector('output');
  const fill=()=>{
    const p=(inp.value-inp.min)/(inp.max-inp.min);
    host.style.setProperty('--p',(p*100)+'%');
    host.style.setProperty('--pv',p);
    if(out)out.textContent=o.fmt?o.fmt(+inp.value):Math.round(inp.value);
  };
  inp.addEventListener('input',()=>{o.set(+inp.value);fill();});
  if(o.done)inp.addEventListener('change',o.done);
  fill();
  const r={inp,host,fill,ctl:c,sync(){inp.value=o.get();fill();}};
  ranges.push(r);
  return r;
}
/* yuvarlak düğme grubu (özgün .seg) */
function seg(par,label,opts,o,plain){
  const row=label?el('div','ps-row'):null;
  const g=el('div','ps-seg'+(plain?' plain':''));
  const btns=opts.map(op=>{
    const b=el('button',null,op.t);b.type='button';
    if(op.title)b.title=op.title;
    b.addEventListener('click',()=>{o.set(op.v);sync();});
    g.appendChild(b);return b;
  });
  const sync=()=>btns.forEach((b,i)=>b.classList.toggle('on',o.get()===opts[i].v));
  sync();
  if(row){row.append(el('span',null,label),g);par.appendChild(row);}
  else par.appendChild(g);
  g._sync=sync;
  return g;
}
function check(par,label,o,id){
  const l=el('label','ps-chk');if(id)l.id=id;
  const i=document.createElement('input');i.type='checkbox';i.checked=!!o.get();
  l.append(i,el('span','bx'),document.createTextNode(label));
  i.addEventListener('change',()=>o.set(i.checked));
  par.appendChild(l);
  return i;
}
function link(par,text,fn,id){
  const b=el('button','ps-dl',text);b.type='button';if(id)b.id=id;
  b.addEventListener('click',fn);par.appendChild(b);
  return b;
}
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}

/* ---------------- arayüz: çalışma alanı ---------------- */
/* sayfa: delikli gri klasör kâğıdı + tuval + sayaç + iki büyük eylem */
function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','ps-pane');pane.id='psPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="ps-wrap">'+
      '<section class="ps-sheet" id="psSheet">'+
        '<div class="ps-holes"><div class="pair"><span></span><span></span></div>'+
        '<span></span><span></span><span></span><span></span>'+
        '<div class="pair"><span></span><span></span></div></div>'+
        '<div class="ps-art">'+
          '<canvas id="psCv" width="'+W+'" height="'+H+'" aria-label="Taş işi"></canvas>'+
          '<div class="ps-sparkles" id="psSparkles"></div>'+
          '<div class="ps-hint" id="psHint">Yazılı ya da logolu bir PNG\'yi buraya bırak</div>'+
        '</div>'+
        '<div class="ps-foot"><div class="ps-count" id="psCount"><b>0</b> taş</div></div>'+
      '</section>'+
      '<div class="ps-acts">'+
        '<button class="ps-big" id="psShuffle" type="button">Karıştır</button>'+
        '<button class="ps-big" id="psDl2" type="button">PNG indir</button>'+
        '<div class="ps-glitter" id="psGlitter"></div>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('psCv');ctx=cv.getContext('2d');
  $('psShuffle').addEventListener('click',()=>{
    const b=$('psShuffle');b.classList.remove('spin');void b.offsetWidth;b.classList.add('spin');
    reshuffle();
  });
  $('psDl2').addEventListener('click',exportPNG);
  /* sayfanın üstüne PNG bırakılabilir */
  const sh=$('psSheet');
  sh.addEventListener('dragover',e=>{e.preventDefault();sh.classList.add('drag');});
  sh.addEventListener('dragleave',()=>sh.classList.remove('drag'));
  sh.addEventListener('drop',e=>{
    e.preventDefault();sh.classList.remove('drag');
    loadImageFile(e.dataTransfer.files&&e.dataTransfer.files[0]);
  });
  /* düğmelerin üstünde dökülen glitter */
  glitterOn($('psShuffle'),$('psGlitter'),()=>[$('psShuffle')],()=>3+(Math.random()*2|0),70);
  glitterOn($('psDl2'),$('psGlitter'),()=>[$('psDl2')],()=>3+(Math.random()*2|0),70);
}

/* ---------------- arayüz: sağ panel ---------------- */
let panel=null,fontsBox=null,famBox=null,myColsBox=null,swName=null;
function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel ps-panel');panel.id='psPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- kaynak: yazı ya da PNG ---- */
  const s1=block(panel,'Taş işi<small>boncuk ve düğmeyle yazı</small>');
  seg(s1,null,[{t:'Yazı',v:'text'},{t:'PNG',v:'image'}],
    {get:()=>st.mode,set:v=>{st.mode=v;syncMode();regen();}});
  const textBox=el('div','ps-sub');textBox.id='psTextBox';s1.appendChild(textBox);
  const ta=document.createElement('textarea');
  ta.id='psTxt';ta.rows=2;ta.spellcheck=false;ta.placeholder='bir şey yaz…';ta.value=st.text;
  ta.addEventListener('input',()=>{st.text=ta.value;regenSoon();});
  textBox.appendChild(ta);
  textBox.appendChild(el('p','note','Enter = yeni satır. Yazı tiplerinin çoğu yalnız Latin '+
    'harfleri taşıyor; diğer harfler el yazısı bir yüze düşer.'));

  const imgBox=el('div','ps-sub ps-hide');imgBox.id='psImgBox';s1.appendChild(imgBox);
  const drop=el('label','ps-drop','Bir PNG bırak<span>ya da seçmek için bas. Şeffaf veya '+
    'beyaz zeminde yazı ya da logo.</span>');
  drop.id='psDrop';
  imgBox.appendChild(drop);
  const fi=document.createElement('input');fi.type='file';fi.accept='image/*';fi.hidden=true;
  fi.addEventListener('change',e=>{loadImageFile(e.target.files[0]);e.target.value='';});
  drop.appendChild(fi);
  drop.addEventListener('click',e=>{if(e.target!==fi)fi.click();});
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
  drop.addEventListener('drop',e=>{
    e.preventDefault();drop.classList.remove('drag');
    loadImageFile(e.dataTransfer.files&&e.dataTransfer.files[0]);
  });
  check(imgBox,'Koyu zeminde açık iş',{get:()=>st.invert,set:v=>{st.invert=v;regen();}});

  /* ---- yazı tipleri ---- */
  const s2=block(panel,'Yazı tipleri');
  fontsBox=el('div','ps-fonts');fontsBox.id='psFonts';s2.appendChild(fontsBox);
  const ff=document.createElement('input');
  ff.type='file';ff.accept='.ttf,.otf,.woff,.woff2';ff.hidden=true;ff.id='psFontFile';
  ff.addEventListener('change',async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const fam='TasYazi'+(FONTS.length+1);
      const face=new FontFace(fam,await f.arrayBuffer());
      await face.load();document.fonts.add(face);
      FONTS.push({fam,label:f.name.replace(/\.(ttf|otf|woff2?)$/i,'')});
      st.font=fam;buildFontChips();regen();
    }catch(err){App.toast('Bu yazı tipi okunamadı — başka bir .ttf ya da .otf dene',3200);}
    e.target.value='';
  });
  s2.appendChild(ff);

  /* ---- taşlar ---- */
  const s3=block(panel,'<span id="psMatHd">Taşlar</span>');
  seg(s3,'Malzeme',[{t:'taş',v:'stones'},{t:'düğme',v:'buttons'}],
    {get:()=>st.mat,set:setMaterial});
  seg(s3,'Harfler',[{t:'çizgi',v:false},{t:'dolu',v:true}],
    {get:()=>st.fill,set:v=>{setFill(v);layout();render(true);updateCount();}});
  rSize=range(s3,'<span id="psSizeLbl">Taş boyu</span>',{
    min:10,max:80,aria:'Taş boyu',ends:['ufak','büyük'],
    get:()=>st.sMax,
    set:v=>{st.sMax=v;st.sMin=sizeMin(v);relayoutSoon();},
    fmt:()=>st.sMin+'–'+st.sMax+' px'
  });
  rDen=range(s3,'Yoğunluk',{min:0,max:100,aria:'Yoğunluk',
    get:()=>Math.round(st.den*100),set:v=>{st.den=v/100;relayoutSoon();},
    fmt:v=>Math.round(v)+'%'});
  rChaos=range(s3,'Düzen',{min:0,max:100,aria:'Çizgiden kaosa',ends:['çizgi hâlinde','kaos'],
    get:()=>Math.round(st.chaos*100),set:v=>{st.chaos=v/100;relayoutSoon();},
    fmt:v=>v<15?'düzgün çizgi':v<45?'gevşek çizgi':v<80?'saçılma':'kaos'});
  rStar=range(s3,'Yıldız & inci',{min:0,max:60,aria:'Yıldız ve inci',
    get:()=>Math.round(st.star*100),set:v=>{st.star=v/100;relayoutSoon();},
    fmt:v=>Math.round(v)+'%'});
  rFancy=range(s3,'Kalp & çiçek',{min:0,max:60,aria:'Kalp ve çiçek',
    get:()=>Math.round(st.fancy*100),set:v=>{st.fancy=v/100;relayoutSoon();},
    fmt:v=>Math.round(v)+'%'});

  /* ---- renk ---- */
  const s4=block(panel,'Renk');
  seg(s4,null,[{t:'Kendi renklerim',v:'custom'},{t:'Gerçek renkler',v:'real'}],
    {get:()=>st.colMode,set:v=>{
      st.colMode=v;syncColMode();layout();render(true);updateCount();}});

  const custom=el('div','ps-sub ps-hide');custom.id='psCustomBox';s4.appendChild(custom);
  myColsBox=el('div','ps-mycols');myColsBox.id='psMyCols';custom.appendChild(myColsBox);
  custom.appendChild(el('p','note','En fazla 3 renk: taşlar aralarında karışır. '+
    'Değiştirmek için bir renge bas.'));
  const head=el('div','ps-colhead');
  head.innerHTML='<span class="dot" id="psColDot"></span>'+
    '<div class="meta"><span class="hex" id="psColHex">#C4909D</span>'+
    '<label for="psColPick">tam rengi seç</label></div>';
  const cp=document.createElement('input');cp.type='color';cp.id='psColPick';cp.value='#c4909d';
  cp.addEventListener('input',e=>{
    const[h,s,l]=rgb2hsl(hexRGB(e.target.value));
    setColour(h,(.84-l)/(.84-.26),(s-.05)/(.92-.05));
  });
  head.appendChild(cp);
  custom.appendChild(head);
  rHue=range(custom,'Renk',{min:0,max:360,aria:'Ton',colour:true,
    get:()=>st.hue,set:v=>{st.hue=v;syncColour();recolourSoon();},fmt:v=>hueName(v)});
  rShade=range(custom,'Koyuluk',{min:0,max:100,aria:'Koyuluk',colour:true,ends:['açık','koyu'],
    get:()=>Math.round(st.shade*100),set:v=>{st.shade=v/100;syncColour();recolourSoon();},
    fmt:v=>v<30?'açık':v<65?'orta':'derin'});
  rVivid=range(custom,'Canlılık',{min:0,max:100,aria:'Sönükten canlıya',colour:true,
    ends:['sönük','canlı'],
    get:()=>Math.round(st.vivid*100),set:v=>{st.vivid=v/100;syncColour();recolourSoon();},
    fmt:v=>v<30?'sönük':v<65?'yumuşak':'canlı'});
  const pres=el('div','ps-presets');custom.appendChild(pres);
  for(const[h,sh,v]of COLPRESETS){
    const b=el('button');b.type='button';
    const c=hexOf(hsl2rgb(h,satOf(v/100),lightOf(sh/100)));
    b.style.background=c;b.title=c;b.setAttribute('aria-label','Renk '+c);
    b.addEventListener('click',()=>setColour(h,sh/100,v/100));
    pres.appendChild(b);
  }

  const real=el('div','ps-sub');real.id='psRealBox';s4.appendChild(real);
  const list=el('div','ps-list');real.appendChild(list);
  [['all','tüm renkler'],['pink','tozlu pembeler'],['cool','lila & mavi'],
   ['clear','kristal & pastel']].forEach(([p,t])=>{
    const b=el('button','ps-li'+(st.palette===p?' on':''),t);b.type='button';b.dataset.p=p;
    b.addEventListener('click',()=>pickPalette(p));
    list.appendChild(b);
  });
  famBox=el('div','ps-famdots');famBox.id='psFamDots';
  famBox.setAttribute('aria-label','yalnız tek renk');
  real.appendChild(famBox);

  /* ---- kâğıt ---- */
  const s5=block(panel,'Kâğıt');
  const sw=el('div','ps-swatches');s5.appendChild(sw);
  for(const bg of BGS){
    const b=el('button','ps-sw'+(bg.c===st.bg?' on':'')+(rgb2hsl(hexRGB(bg.c))[2]<.45?' dk':''));
    b.type='button';b.style.background=bg.c;b.title=bg.n;
    b.setAttribute('aria-label','Kâğıt: '+bg.n);
    b.addEventListener('click',()=>{
      st.bg=bg.c;
      sw.querySelectorAll('.ps-sw').forEach(x=>x.classList.toggle('on',x===b));
      if(swName)swName.textContent=bg.n;
      repaint();
    });
    sw.appendChild(b);
  }
  swName=el('div','ps-swname',(BGS.find(b=>b.c===st.bg)||{}).n||'');
  s5.appendChild(swName);
  check(s5,'Kâğıt greni',{get:()=>st.grain,set:v=>{st.grain=v;repaint();}},'psGrainRow');

  /* ---- dışa aktar ---- */
  const s6=block(panel,'Dışa aktar');
  seg(s6,'Kalite',[{t:'2×',v:2},{t:'3×',v:3},{t:'4×',v:4}],
    {get:()=>st.scale,set:v=>{st.scale=v;updateCount();}});
  check(s6,'Şeffaf zemin',{get:()=>st.transp,set:v=>{st.transp=v;updateCount();}});
  check(s6,'Taşlara kırp',{get:()=>st.crop,set:v=>{st.crop=v;}});
  link(s6,'→ PNG indir',exportPNG,'psDl');
  s6.appendChild(el('div','ps-small','')).id='psExpInfo';
  link(s6,'→ Poster\'a katman olarak ekle',toLayer);

  /* ---- GIF ---- */
  const s7=block(panel,'GIF');
  rSpeed=range(s7,'Hız',{min:0,max:100,aria:'Taşların ortaya çıkma hızı',
    ends:['yavaş','hızlı'],
    get:()=>Math.round(st.gifSpeed*100),
    set:v=>{st.gifSpeed=v/100;syncGifInfo();},
    done:()=>render(true,gifTotal()),
    fmt:()=>(gifTotal()/1000).toFixed(1)+' sn'});
  seg(s7,'Boyut',[{t:'S',v:800},{t:'M',v:1200},{t:'L',v:1600}],
    {get:()=>st.gifW,set:v=>{st.gifW=v;syncGifInfo();}});
  const ga=el('div','ps-gifacts');s7.appendChild(ga);
  link(ga,'▶ önizle',()=>render(true,gifTotal()),'psGifPrev');
  link(ga,'→ GIF indir',exportGIF,'psGifDl');
  s7.appendChild(el('div','ps-small',gifInfoText())).id='psGifInfo';

  /* ---- nasıl çalışır ---- */
  const s8=block(panel,null);
  const d=el('details','help');
  d.appendChild(el('summary',null,'Bu araç ne yapıyor?'));
  d.appendChild(el('div','helpbody',
    '<p>Yazıyı ya da bıraktığın PNG\'yi <b>maskeye</b> çevirir, maskenin <b>orta '+
    'çizgisini</b> (iskeletini) bulur ve o çizgi boyunca <b>gerçek taş fotoğraflarını</b> '+
    'elle yapıştırılmış gibi dizer. Taşlar birbirine girmez; <i>Düzen</i> kaydırıcısı '+
    'düzgün çizgiden saçılmaya kadar gevşetir.</p>'+
    '<p><b>Dolu</b> harfler kenara paralel sıralar hâlinde dizilir — hot-fix transferi gibi. '+
    '<b>Düğme</b> malzemesinde yıldız/kalp oranları gizlenir, boyutlar büyür.</p>'+
    '<p><b>Gerçek renkler</b>: fotoğrafların kendi rengi. <b>Kendi renklerim</b>: taşın '+
    'fasetleri korunup tonu değişir, en fazla üç renk karışır.</p>'+
    '<p>GIF, taşların ortaya çıkışını döngüye alır: yalnız değişen dikdörtgen kodlanır, '+
    'oturmuş taşlar bir daha yazılmaz.</p>'+
    '<p>Havuzda <b>386 taş</b> ve <b>339 düğme</b> fotoğrafı var; büyük taşa yeterince '+
    'büyük çekilmiş fotoğraf aranıyor, böylece hiçbiri bulanıklaşmıyor.</p>'));
  s8.appendChild(d);
}
let rSize,rDen,rChaos,rStar,rFancy,rHue,rShade,rVivid,rSpeed;

/* ---- yazı tipi kartları ---- */
function buildFontChips(){
  if(!fontsBox)return;
  fontsBox.innerHTML='';
  for(const f of FONTS){
    const b=el('button','ps-chip'+(f.fam===st.font?' on':''));b.type='button';
    const sample=f.noLig
      ?[...'Sick'].map(ch=>'<i style="font-style:normal;display:inline-block">'+ch+'</i>').join('')
      :'Sick';
    b.innerHTML='<span class="s" style="font-family:'+fontStack(f.fam).replace(/"/g,"'")+'">'+
      sample+'</span><span class="n">'+f.label+'</span>';
    b.addEventListener('click',()=>{
      st.font=f.fam;setFill(!!f.fill);buildFontChips();regen();
    });
    fontsBox.appendChild(b);
  }
  const add=el('button','ps-chip add','<span class="s">+</span><span class="n">kendi .ttf / .otf</span>');
  add.type='button';
  add.addEventListener('click',()=>$('psFontFile').click());
  fontsBox.appendChild(add);
  alignChipSamples();
}
/* El yazısı yüzlerde "Sick" örneği kartta fazla yukarı oturuyor: gerçek mürekkebi ortala. */
const chipMeasure=document.createElement('canvas').getContext('2d');
function alignChipSamples(){
  if(!fontsBox)return;
  fontsBox.querySelectorAll('.ps-chip:not(.add) .s').forEach(e=>{
    const cs=getComputedStyle(e),size=parseFloat(cs.fontSize),lh=e.clientHeight||size*1.15;
    chipMeasure.font=size+'px '+cs.fontFamily;
    const m=chipMeasure.measureText(e.textContent);
    if(!m.fontBoundingBoxAscent)return;
    const content=m.fontBoundingBoxAscent+m.fontBoundingBoxDescent;
    const baseline=(lh-content)/2+m.fontBoundingBoxAscent;
    const inkMid=baseline-(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    e.style.transform='translateY('+(lh/2-inkMid).toFixed(1)+'px)';
  });
}

/* ---- renk aileleri ---- */
function buildFamDots(){
  if(!famBox)return;
  const btn=st.mat==='buttons',list=btn?buttonSprites:sprites;
  famBox.innerHTML='';
  for(const[f,tr,c]of FAMS){
    const key='c:'+f;
    const ok=btn
      ?list.filter(sp=>sp.pal.has(key)).length>=6
      :list.filter(sp=>sp.c==='round'&&sp.pal.has(key)).length>=3;
    if(!ok)continue;
    const nm=f==='white'?(btn?'beyaz & krem':'kristal'):tr;
    const b=el('button','ps-fd'+(f==='white'&&!btn?' crystal':'')+(st.palette===key?' on':''));
    b.type='button';b.dataset.p=key;b.style.setProperty('--c',c);
    b.title=b.ariaLabel='yalnız '+nm+' '+(btn?'düğmeler':'taşlar');
    b.addEventListener('click',()=>pickPalette(st.palette===key?'all':key));  /* yine bas = tüm renkler */
    famBox.appendChild(b);
  }
  if(st.palette.startsWith('c:')&&!famBox.querySelector('.on'))pickPalette('all',true);
}
function pickPalette(p,quiet){
  st.palette=p;
  if(panel){
    panel.querySelectorAll('.ps-li').forEach(x=>x.classList.toggle('on',x.dataset.p===p));
    panel.querySelectorAll('.ps-fd').forEach(x=>x.classList.toggle('on',x.dataset.p===p));
  }
  if(!quiet){layout();render(true);updateCount();}
}

/* ---- kendi renklerim ---- */
function buildMyCols(){
  if(!myColsBox)return;
  myColsBox.innerHTML='';
  st.cols.forEach((c,i)=>{
    const b=el('button','ps-mc'+(i===st.ci?' on':''));b.type='button';
    const hx=hexOf(hsl2rgb(c.hue,satOf(c.vivid),lightOf(c.shade)));
    b.style.setProperty('--c',hx);b.title='renk '+(i+1)+': '+hx;
    b.setAttribute('aria-label',b.title);
    b.addEventListener('click',()=>{st.ci=i;buildMyCols();setColour(c.hue,c.shade,c.vivid);});
    myColsBox.appendChild(b);
  });
  if(st.cols.length<3){
    const a=el('button','ps-mc add','+');a.type='button';
    a.title=a.ariaLabel='renk ekle';
    a.addEventListener('click',()=>{
      const used=new Set(st.cols.map(c=>c.hue));
      const[h,sh,v]=COLPRESETS.find(([hh])=>!used.has(hh))||COLPRESETS[st.cols.length];
      st.cols.push({hue:h,shade:sh/100,vivid:v/100});st.ci=st.cols.length-1;
      buildMyCols();setColour(h,sh/100,v/100);
    });
    myColsBox.appendChild(a);
  }
  if(st.cols.length>1){
    const r=el('button','ps-dl','kaldır');r.type='button';
    r.title='seçili rengi kaldır';
    r.addEventListener('click',()=>{
      st.cols.splice(st.ci,1);st.ci=Math.min(st.ci,st.cols.length-1);
      const c=st.cols[st.ci];buildMyCols();setColour(c.hue,c.shade,c.vivid);
    });
    myColsBox.appendChild(r);
  }
}
const hueName=h=>['kırmızı','mercan','şeftali','altın','fıstık','yeşil','nane','deniz',
  'gök','mavi','menekşe','lila','orkide','pembe','gül','kırmızı'][Math.round((((h%360)+360)%360)/24)];
function syncColour(){
  st.cols[st.ci]={hue:st.hue,shade:st.shade,vivid:st.vivid};
  const h=st.hue,s=satOf(st.vivid),l=lightOf(st.shade);
  const cur=hexOf(hsl2rgb(h,s,l));
  const chip=myColsBox&&myColsBox.querySelector('.ps-mc.on');
  if(chip){chip.style.setProperty('--c',cur);chip.title=chip.ariaLabel='renk '+(st.ci+1)+': '+cur;}
  /* kaydırıcı rayları seçili rengi gösterir: ton çarkı, koyuluk ve canlılık geçişi */
  const stops=[0,60,120,180,240,300,360].map(x=>
    'hsl('+x+' '+Math.round(Math.max(s,.45)*100)+'% '+Math.round(clamp(l,.45,.7)*100)+'%)').join(',');
  if(rHue){
    rHue.host.style.setProperty('--track','linear-gradient(90deg,'+stops+')');
    rHue.sync();
  }
  if(rShade){
    rShade.host.style.setProperty('--track','linear-gradient(90deg,'+
      hexOf(hsl2rgb(h,s,lightOf(0)))+','+hexOf(hsl2rgb(h,s,lightOf(.5)))+','+
      hexOf(hsl2rgb(h,s,lightOf(1)))+')');
    rShade.sync();
  }
  if(rVivid){
    rVivid.host.style.setProperty('--track','linear-gradient(90deg,'+
      hexOf(hsl2rgb(h,satOf(0),l))+','+hexOf(hsl2rgb(h,satOf(1),l))+')');
    rVivid.sync();
  }
  [rHue,rShade,rVivid].forEach(r=>{if(r)r.host.style.setProperty('--cur',cur);});
  const dot=$('psColDot');if(dot)dot.style.setProperty('--cur',cur);
  const hx=$('psColHex');if(hx)hx.textContent=cur;
  const pick=$('psColPick');if(pick)pick.value=cur.toLowerCase();
}
function setColour(h,shade,vivid){
  st.hue=Math.round(h);st.shade=clamp(shade,0,1);st.vivid=clamp(vivid,0,1);
  syncColour();recolourSoon();
}

/* ---- malzeme / dolu harf ---- */
const sizeMin=v=>Math.max(5,Math.round(v*.47));   /* en küçük taş, en büyüğün yarısı kadar */
/* dolu harf küçük ve eşit taşla iyi durur: girişte boyu küçült, çıkışta geri ver */
let sizeBeforeFill=null;
function setFill(on){
  if(on!==st.fill&&rSize){
    const fs=st.mat==='buttons'?32:20;
    if(on&&st.sMax>fs+2){sizeBeforeFill=st.sMax;st.sMax=fs;}
    else if(!on&&sizeBeforeFill){st.sMax=sizeBeforeFill;sizeBeforeFill=null;}
    st.sMin=sizeMin(st.sMax);rSize.sync();
  }
  st.fill=on;
  if(panel)panel.querySelectorAll('.ps-seg').forEach(g=>g._sync&&g._sync());
}
/* taş mı düğme mi: düğmeler daha büyük, yıldız/inci/kalp onlara uygulanmıyor */
let sizeBeforeBtn=null;
async function setMaterial(m){
  if(m===st.mat)return;
  if(rSize){
    rSize.inp.max=m==='buttons'?120:80;
    if(m==='buttons'){sizeBeforeBtn=st.sMax;st.sMax=Math.max(st.sMax,st.fill?32:56);}
    else if(sizeBeforeBtn){st.sMax=sizeBeforeBtn;sizeBeforeBtn=null;}
    else st.sMax=Math.min(st.sMax,80);
    st.sMin=sizeMin(st.sMax);rSize.sync();
  }
  st.mat=m;
  if(panel)panel.querySelectorAll('.ps-seg').forEach(g=>g._sync&&g._sync());
  const hd=$('psMatHd');if(hd)hd.textContent=m==='buttons'?'Düğmeler':'Taşlar';
  const lb=$('psSizeLbl');if(lb)lb.textContent=m==='buttons'?'Düğme boyu':'Taş boyu';
  [rStar,rFancy].forEach(r=>{if(r)r.ctl.classList.toggle('ps-hide',m==='buttons');});
  if(m==='buttons'&&!buttonSprites.length){
    const c=$('psCount');if(c)c.textContent='düğmeler yükleniyor…';
    await loadButtons();
  }
  buildFamDots();
  layout();render(true);updateCount();
}

/* ---- küçük eşleyiciler ---- */
function syncMode(){
  const t=$('psTextBox'),i=$('psImgBox');
  if(t)t.classList.toggle('ps-hide',st.mode!=='text');
  if(i)i.classList.toggle('ps-hide',st.mode!=='image');
}
function syncColMode(){
  const c=$('psCustomBox'),r=$('psRealBox');
  if(c)c.classList.toggle('ps-hide',st.colMode!=='custom');
  if(r)r.classList.toggle('ps-hide',st.colMode!=='real');
}
function syncGifInfo(){
  const i=$('psGifInfo');if(i)i.textContent=gifInfoText();
  if(rSpeed)rSpeed.fill();
}
/* PNG aç: POSTER'ın kendi dosya okuyucusu (uzun kenar sınırlı tuvale çevirir) */
function loadImageFile(file){
  if(!file)return;
  const drop=$('psDrop');
  const note=msg=>{
    if(!drop)return;
    let s=drop.querySelector('.err');
    if(!s){s=el('span','err');drop.appendChild(s);}
    s.textContent=msg;
  };
  App.loadFile(file).then(im=>{
    const c=App.toCanvas(im,1600);
    st.img=c;
    if(drop){
      drop.querySelectorAll('img, .err').forEach(x=>x.remove());
      const th=new Image();th.src=c.toDataURL();drop.insertBefore(th,drop.firstChild);
    }
    if(st.mode!=='image'){
      st.mode='image';syncMode();
      if(panel)panel.querySelectorAll('.ps-seg').forEach(g=>g._sync&&g._sync());
    }
    regen();
  }).catch(()=>note('Bu dosya açılamadı — PNG ya da JPG dene.'));
}

/* ---- dökülen glitter: düğmelerin üstünde parıltı ---- */
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const GLITTER_COLS=['#FC52A3','#FF9CCB','#FFD6EA','#FFFFFF','#E8E4F0','#F7C6DE'];
function sprinkle(layer,rect,n,fall){
  const b=layer.getBoundingClientRect();
  for(let k=0;k<n;k++){
    const e=document.createElement('i');
    const c=GLITTER_COLS[Math.random()*GLITTER_COLS.length|0];
    if(Math.random()<.28){
      e.className='s';e.style.setProperty('--c',c);
      e.style.fontSize=(7+Math.random()*6)+'px';
    }else{
      const size=2+Math.random()*3.5;
      e.style.width=e.style.height=size+'px';e.style.background=c;
      e.style.boxShadow=c==='#FFFFFF'?'0 0 3px rgba(252,82,163,.6)':'0 0 4px rgba(255,255,255,.9)';
    }
    const x0=rect.left-b.left+rect.width*(.1+Math.random()*.8);
    const y0=rect.top-b.top+rect.height*(.35+Math.random()*.45);
    const dx=(Math.random()-.5)*46,dy=fall*(.55+Math.random()*.9),rot=(Math.random()-.5)*540;
    layer.appendChild(e);
    e.animate([
      {transform:'translate('+x0+'px,'+y0+'px) scale(.4) rotate(0deg)',opacity:0},
      {transform:'translate('+(x0+dx*.2)+'px,'+(y0+dy*.1)+'px) scale(1) rotate('+rot*.2+'deg)',opacity:1,offset:.12},
      {transform:'translate('+(x0+dx*.7)+'px,'+(y0+dy*.6)+'px) scale(.95) rotate('+rot*.7+'deg)',opacity:.9,offset:.6},
      {transform:'translate('+(x0+dx)+'px,'+(y0+dy)+'px) scale(.5) rotate('+rot+'deg)',opacity:0}
    ],{duration:900+Math.random()*900,easing:'cubic-bezier(.3,.1,.6,1)'}).onfinish=()=>e.remove();
  }
}
function glitterOn(host,layer,sources,perTick,fall){
  if(!host||!layer||REDUCED)return;
  let timer=null;
  const puff=()=>sources().forEach(s=>sprinkle(layer,s.getBoundingClientRect(),perTick(),fall));
  const start=()=>{if(!timer){puff();timer=setInterval(puff,140);}};
  const stop=()=>{clearInterval(timer);timer=null;};
  host.addEventListener('mouseenter',start);
  host.addEventListener('mouseleave',stop);
  host.addEventListener('touchstart',()=>{start();setTimeout(stop,1400);},{passive:true});
}

/* ---------------- kabuk bağlantısı ---------------- */
let built=false,booting=null,booted=false;
function build(){
  if(built)return;
  built=true;
  buildPane();buildPanel();
  syncMode();syncColMode();buildMyCols();syncColour();
  makeGrain();updateCount();
  /* GIF ilerleme çubuğundaki İptal bizim için de çalışsın */
  const p=$('prog');
  if(p)p.querySelector('button').addEventListener('click',()=>{gifCancel=true;});
  window.addEventListener('resize',debounce(()=>{if(!$('psPane').hidden)syncSheet();},100));
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&anim)render(false);});
  if(document.fonts){
    document.fonts.addEventListener('loadingdone',alignChipSamples);
    document.fonts.ready.then(alignChipSamples);
  }
}
/* 386 taş fotoğrafı yalnız araca ilk girildiğinde yüklenir */
function boot(){
  if(booting)return booting;
  booting=(async()=>{
    const c=$('psCount');if(c)c.textContent='taşlar yükleniyor…';
    await loadSprites();
    if(!sprites.length){
      if(c)c.textContent='taş fotoğrafları açılamadı';
      warn('Taş fotoğrafları yüklenemedi. <b>assets/stone/</b> klasörü yerinde mi, '+
        'sayfa bir sunucudan mı açılıyor?');
      return;
    }
    /* tek bir aksaklık bütün aracı boş bırakmasın: her adım kendi başına korunuyor */
    try{setThumbs();}catch(e){}
    buildFontChips();buildFamDots();
    if(!canReadPixels())warn(FILE_MSG);
    try{await document.fonts.load('80px "Mea Culpa"','Sick');}catch(e){}
    FONTS.slice(1).forEach(f=>{
      try{document.fonts.load('40px "'+f.fam+'"','Sick').catch(()=>{});}catch(e){}
    });
    booted=true;
    await regen();
  })();
  return booting;
}
/* panelin en üstüne tek seferlik uyarı: ne olduğu ve nasıl düzeleceği */
function warn(html){
  if(!panel||panel.querySelector('.ps-warn'))return;
  const w=el('p','note ps-warn',html);
  panel.insertBefore(w,panel.firstChild);
}
function setThumbs(){
  const url='url('+silverStar()+')';
  if(!url||!panel)return;
  panel.style.setProperty('--ps-thumb',url);
}
/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar */
function sync(tool){
  if(!built){
    if(tool!=='stone')return;
    build();
  }
  const on=tool==='stone';
  const pane=$('psPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props');
  const lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    boot();
    if(booted){render(false);syncSheet();}
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
    if(anim){cancelAnimationFrame(anim.raf);anim=null;}
  }
}

window.Stone={sync,
  get count(){return stones.length;},
  get state(){return st;},
  /* testler için: boru hattının parçaları doğrudan çağrılabilsin
     (tools/mkstonetest.py bunları kullanıyor) */
  _regen:regen,_layout:layout,_render:render,_paint:paint,_gif:makeGIF,
  _mask:()=>maskData,_stones:()=>stones,_sprites:()=>sprites,
  _buttons:()=>buttonSprites,_loadButtons:loadButtons,_material:setMaterial,
  _fill:setFill,_palette:pickPalette,_colour:setColour,_boot:boot,_cv:()=>cv};
})();
