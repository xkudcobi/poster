/* POSTER — belge modeli: katmanlar, çizim, şablonlar, geçmiş */
(function(){
const PALETTES=[
  ['#FFFFFF','#111111','#FF4D00'],   /* temiz sayfa: açılış buradan gelir */
  ['#0E0E0E','#F2F2F2','#FF4D00'],
  ['#F1EDE4','#111111','#E63312'],
  ['#1B1BFF','#F4F1EA','#FF5FA2'],
  ['#FFE500','#0A0A0A','#FF2E63'],
  ['#0B3D2E','#F3E9D2','#F2A541'],
  ['#EDEDED','#1E1E1E','#2B59FF'],
  ['#1A1A2E','#F7F7F2','#FF6B35'],
  ['#C6FF00','#111111','#7A00FF'],
  ['#F5D0C5','#2A1A1F','#D7263D'],
  ['#101820','#FEE715','#00B3FF'],
  ['#E8E1D3','#2E2A24','#4F7942'],
  ['#FF3EA5','#14002E','#FFF35C']
];
const FONTS=[
  ['Anton','400'],['Archivo Black','400'],['Bebas Neue','400'],['Unbounded','800'],['Bricolage Grotesque','800'],
  ['Syne','800'],['Rubik Mono One','400'],['Space Grotesk','700'],['Instrument Serif','400','italic'],['Playfair Display','800'],
  ['Inter','900'],['Inter','400'],['IBM Plex Mono','700'],['IBM Plex Mono','500'],
  /* şablonların istediği yüzler: gotik, el yazısı, serif, daktilo, Arapça */
  ['Inter','700'],['Inter','500'],['Playfair Display','400'],['Merriweather','700'],['Merriweather','900'],
  ['Roboto Mono','400'],['Roboto Mono','700'],['UnifrakturMaguntia','400'],['Great Vibes','400'],
  ['Zain','400'],['Zain','700'],['Zain','900'],
  /* taş işinin on yüzü (Great Vibes zaten yukarıda): el yazısı, gotik, yuvarlak, neon.
     Dosyaları projenin içinde — assets/fonts, css/stonefonts.css — o yüzden ağ gerekmiyor.
     Bkz. tools/get-stonefonts.py ve assets/fonts/LICENSE.md */
  ['Mea Culpa','400'],['Ballet','400'],['Lovers Quarrel','400'],['Yellowtail','400'],
  ['Lobster','400'],['Grenze Gotisch','700'],['Fredoka','600'],['Poppins','600'],
  ['Monoton','400']
];
const SIZES=[
  {k:'ig',t:'Instagram 4:5',w:1080,h:1350},{k:'sq',t:'Kare 1:1',w:1080,h:1080},{k:'story',t:'Hikâye 9:16',w:1080,h:1920},
  {k:'poster',t:'Poster 2:3',w:1600,h:2400},{k:'a4',t:'A4 (150 dpi)',w:1240,h:1754},{k:'wide',t:'Yatay 16:9',w:1920,h:1080},
  {k:'yt',t:'Kapak 3:1',w:1500,h:500}
];
const TITLES=['SICAK\nDALGA','GECE\nYARISI','YENİ\nDÜNYA','SES VE\nIŞIK','KAOS\nTEORİSİ','BETON\nÇİÇEK','ELEKTRİK\nBAHAR','SONSUZ\nDÖNGÜ','HIZLI\nYAŞA','DERİN\nMAVİ','ALTIN\nORAN','GÜNEŞ\nSİSTEMİ','SAF\nENERJİ','YERÇEKİMİ','KISA\nDEVRE','RÜYA\nMAKİNESİ'];
const SUBS=['Yaz festivali — açık hava gösterimi','Bir gecelik elektronik müzik deneyi','Grafik tasarım sergisi, giriş serbest','Kısa film gecesi ve söyleşi','Yeraltı ses sanatçıları buluşması','Analog fotoğraf atölyesi'];
const SHAPES=[
  {k:'rect',t:'Kare'},{k:'ellipse',t:'Daire'},{k:'triangle',t:'Üçgen'},{k:'star',t:'Yıldız'},{k:'ring',t:'Halka'},{k:'arch',t:'Kemer'},
  {k:'sun',t:'Güneş'},{k:'rings',t:'Halkalar'},{k:'spiral',t:'Spiral'},{k:'stripes',t:'Çizgiler'},{k:'grid',t:'Izgara'},{k:'wave',t:'Dalga'},
  {k:'blobs',t:'Leke'},{k:'dots',t:'Noktalar'}
];
const PATTERNS=new Set(['sun','rings','spiral','stripes','grid','wave','blobs','dots']);

let uid=1;
const nid=()=>'L'+(uid++)+Math.random().toString(36).slice(2,6);
const bid=c=>c&&(c._bid||(c._bid=Math.random().toString(36).slice(2)));
const pick=a=>a[Math.floor(Math.random()*a.length)];

/* açılış: boş, beyaz, dokusuz bir sayfa. gren ve şablon isteyen kendi açar. */
const Doc={version:0,w:1080,h:1350,bg:'#FFFFFF',transparent:false,layers:[],pal:PALETTES[0].slice(),grain:0,glitch:0,seed:7,safe:false,outK:null};

/* ---------- katman üreticiler ---------- */
function base(type,o){
  return Object.assign({id:nid(),type,name:'',x:Doc.w/2,y:Doc.h/2,w:200,h:200,rot:0,opacity:1,blend:'source-over',
    visible:true,locked:false,flipX:false,flipY:false,shadow:0},o);
}
function makeText(o){
  const L=base('text',Object.assign({name:'Metin',text:'Metin',font:'Anton',weight:'400',italic:false,size:120,lead:1,track:0,
    align:'left',color:Doc.pal[1],style:'fill',strokeW:4,upper:false,autoW:true,boxW:400,
    sx:1,sy:1,skew:0,
    optical:0,inflate:0,charVar:0,charSeed:Math.floor(Math.random()*1e5),glyphs:null,mot:null},o));
  if(!o||!o.name)L.name=nameFromText(L.text);
  syncText(L,true);return L;
}
function makeShape(o){
  const L=base('shape',Object.assign({name:'Şekil',kind:'rect',fill:Doc.pal[2],fill2:Doc.pal[1],radius:0,seed:Math.floor(Math.random()*1e5)},o));
  if(!o||!o.name){const s=SHAPES.find(s=>s.k===L.kind);L.name=s?s.t:'Şekil';}
  return L;
}
function makeImage(src,o){
  bid(src);
  return base('image',Object.assign({name:src._name||'Görsel',src,cut:null,matte:null,crop:null,fx:'none',fxAmt:40,
    fxC:[Doc.pal[1],Doc.pal[2],Doc.pal[0]],adj:{bri:100,con:100,sat:100,hue:0,blur:0},tint:null,
    w:src.width,h:src.height},o));
}
function makeSplit(o){
  const L=base('split',Object.assign({name:'Split Type',text:'SPLIT\nTYPE',font:'Syne',weight:'800',italic:false,
    c1:Doc.pal[0],c2:Doc.pal[1],swap:false,alt:'cell',fit:'fill',gap:0,pad:5,
    w:Doc.w,h:Doc.h},o));
  if(!o||!o.name)L.name=nameFromText(L.text);
  return L;
}
function nameFromText(t){const s=(t||'').replace(/\s+/g,' ').trim();return s?(s.length>22?s.slice(0,22)+'…':s):'Metin';}

/* ---------- metin yerleşimi ---------- */
const mctx=document.createElement('canvas').getContext('2d');
const fontStr=(L,px)=>`${L.italic?'italic ':''}${L.weight} ${px}px "${L.font}"`;
/* büyütme dile bağlı: Türkçe'de i→İ doğru, İngilizce metinde değil (VICE → VİCE olmasın) */
const textOf=L=>L.upper?L.text.toLocaleUpperCase(L.lang||'tr-TR'):L.text;
const hasLS='letterSpacing' in mctx;
function setFont(x,L,px){x.font=fontStr(L,px);if(hasLS)x.letterSpacing=(L.track*px).toFixed(2)+'px';}
function wrapPara(s,maxW){
  if(!s)return[''];
  const words=s.split(/(\s+)/),out=[];let line='';
  const push=w=>{ /* tek kelime sığmıyorsa harf harf böl */
    if(mctx.measureText(w).width<=maxW){line=w;return;}
    let part='';for(const ch of w){if(mctx.measureText(part+ch).width>maxW&&part){out.push(part);part=ch;}else part+=ch;}
    line=part;
  };
  for(const w of words){
    if(!w)continue;
    const t=line+w;
    if(mctx.measureText(t.trimEnd()).width>maxW&&line.trim()){out.push(line.trimEnd());if(/^\s+$/.test(w)){line='';continue;}push(w);}
    else if(!line&&mctx.measureText(w).width>maxW)push(w);
    else line=t;
  }
  out.push(line.trimEnd());
  return out;
}
function layoutText(L){
  const key=[L.text,L.font,L.weight,L.italic,L.size,L.lead,L.track,L.autoW,L.autoW?0:L.boxW,L.upper,
    L.sx,L.sy,L.skew,L.lang,L.fitW].join('|');
  if(L._lay&&L._lay.key===key)return L._lay;
  setFont(mctx,L,L.size);
  const paras=textOf(L).split('\n');let lines=[];
  if(L.autoW)lines=paras;else paras.forEach(p=>lines.push(...wrapPara(p,Math.max(4,L.boxW))));
  const widths=lines.map(s=>mctx.measureText(s).width);
  const mm=mctx.measureText('HÇgÖ');
  const asc=mm.fontBoundingBoxAscent||mm.actualBoundingBoxAscent||L.size*.8;
  const desc=mm.fontBoundingBoxDescent||mm.actualBoundingBoxDescent||L.size*.2;
  const lh=L.size*L.lead;
  /* bw/bh: esnetme ve eğim uygulanmamış ham kutu — çizim bu koordinatta yapılır.
     w/h: katmanın gerçek kutusu (tutamaçlar, mürekkep tamponu ve seçim bunu kullanır). */
  /* fitW: her satır tek tek bu genişliğe yayılır (satır başına yatay ölçek).
     Blok dizgi gibi: satırlar kenardan kenara dolar, punto değişmez. */
  const fw=L.fitW>0?L.fitW:0;
  const ls=fw?widths.map(w=>Math.max(.2,Math.min(9,fw/Math.max(1,w)))):null;
  const bw=fw?fw:(L.autoW?Math.max(L.size*.25,...widths):L.boxW);
  const bh=Math.max(1,lines.length)*lh;
  const sx=L.sx==null?1:L.sx,sy=L.sy==null?1:L.sy,sk=L.skew||0;
  const lean=sk?Math.abs(Math.tan(sk*Math.PI/180))*bh:0;   /* eğim kutuyu yatay genişletir */
  const lay={key,lines,widths,bw,bh,sx,sy,skew:sk,ls,
    w:bw*sx+lean*sx,h:bh*sy,lh,base:(lh-(asc+desc))/2+asc};
  Object.defineProperty(L,'_lay',{value:lay,writable:true,configurable:true,enumerable:false});
  return lay;
}
/* metin kutusunu yeniden ölç; hizalamaya göre sabit kenarı koru */
function syncText(L,init){
  L._run=null;
  const ow=L.w,oh=L.h,lay=layoutText(L);
  L.w=lay.w;L.h=lay.h;
  if(!init&&ow){
    const dx=(L.w-ow)/2*(L.align==='left'?1:L.align==='right'?-1:0),dy=(L.h-oh)/2;
    const c=Math.cos(L.rot),s=Math.sin(L.rot);L.x+=dx*c-dy*s;L.y+=dx*s+dy*c;
  }
}

/* ---------- görsel kaynağı (efekt + ayar önbellekli) ---------- */
const imgCache=new WeakMap();
function adjFilter(a){
  if(!a)return'none';
  const f=[];
  if(a.bri!==100)f.push(`brightness(${a.bri}%)`);
  if(a.con!==100)f.push(`contrast(${a.con}%)`);
  if(a.sat!==100)f.push(`saturate(${a.sat}%)`);
  if(a.hue)f.push(`hue-rotate(${a.hue}deg)`);
  if(a.blur)f.push(`blur(${a.blur}px)`);
  return f.length?f.join(' '):'none';
}
function imageSource(L,pw,ph,over){
  const b=over||L.cut||L.src;
  const flt=adjFilter(L.adj),fx=L.fx||'none';
  if(flt==='none'&&fx==='none'&&!L.tint)return b;
  const sized=fx==='dither'||fx==='halftone';
  let cw=b.width,ch=b.height;
  if(sized){const k=Math.min(1,Math.max(pw,ph,64)/Math.max(cw,ch));cw=Math.max(1,Math.round(cw*k/16)*16||16);ch=Math.max(1,Math.round(cw*b.height/b.width));}
  const key=[bid(b),flt,fx,L.fxAmt,L.fxC.join(),L.tint,cw,ch].join('|');
  const c0=imgCache.get(L);if(c0&&c0.key===key)return c0.c;
  let c=document.createElement('canvas');c.width=cw;c.height=ch;let x=c.getContext('2d');
  /* bulanıklık kaynak çözünürlüğüne göre */
  x.filter=flt;x.drawImage(b,0,0,cw,ch);x.filter='none';
  if(L.tint){x.globalCompositeOperation='source-in';x.fillStyle=L.tint;x.fillRect(0,0,cw,ch);x.globalCompositeOperation='source-over';}
  if(fx!=='none'){
    const t=L.fxAmt/100,c1=FX.hex(L.fxC[0]),c2=FX.hex(L.fxC[1]),c3=FX.hex(L.fxC[2]);
    if(fx==='duotone'){const d=x.getImageData(0,0,cw,ch);FX.duotone(d,c1,c3,t);x.putImageData(d,0,0);}
    else if(fx==='threshold'){const d=x.getImageData(0,0,cw,ch);FX.threshold(d,c1,c3,t);x.putImageData(d,0,0);}
    else if(fx==='posterize'){const d=x.getImageData(0,0,cw,ch);FX.posterize(d,Math.round(2+t*6),[c1,c2,c3]);x.putImageData(d,0,0);}
    else if(fx==='dither'||fx==='halftone'){
      const o=fx==='dither'?FX.dither(c,Math.max(1,cw*(.0015+t*.012)),t>.5?'bayer':'atkinson',c1,c3)
        :FX.halftone(c,Math.max(3,cw*(.006+t*.03)),Math.PI/4,L.fxC[0],L.fxC[2]);
      const ox=o.getContext('2d');ox.globalCompositeOperation='destination-in';ox.drawImage(b,0,0,cw,ch);
      c=o;
    }
  }
  bid(c);imgCache.set(L,{key,c});
  return c;
}

/* ---------- kırpma penceresi ----------
   crop={z:yakınlaşma, fx,fy:odak (0..1)}. Kaynak dikdörtgeni çerçeve oranından hesaplanır:
   çerçeve yeniden şekillendiğinde görsel ezilmez, kırpma kendini uyarlar. Her çıktı kendi
   odak noktasını sakladığı için aynı görsel Feed'de ve Hikâye'de farklı kadrajla durabilir. */
function cropRect(L,src){
  const c=L.crop;if(!c)return null;
  const fa=Math.max(.01,L.w/Math.max(.01,L.h));
  let cw=Math.min(src.width,src.height*fa),ch=cw/fa;
  if(ch>src.height){ch=src.height;cw=ch*fa;}
  const z=Math.max(1,c.z||1);cw/=z;ch/=z;
  let sx=(c.fx===undefined?.5:c.fx)*src.width-cw/2,sy=(c.fy===undefined?.5:c.fy)*src.height-ch/2;
  sx=Math.max(0,Math.min(src.width-cw,sx));sy=Math.max(0,Math.min(src.height-ch,sy));
  return{x:sx,y:sy,w:cw,h:ch};
}

/* ---------- şekiller ---------- */
function starPath(x,w,h,n,inner){
  x.beginPath();
  for(let i=0;i<n*2;i++){const r=i%2?inner:1,a=-Math.PI/2+i*Math.PI/n;const px=Math.cos(a)*r*w/2,py=Math.sin(a)*r*h/2;i?x.lineTo(px,py):x.moveTo(px,py);}
  x.closePath();
}
function drawPattern(x,L,W,H,s){
  const rnd=FX.rng(L.seed),u=Math.min(W,H)/100,ac=L.fill,ink=L.fill2;
  switch(L.kind){
    case'sun':{
      const cx=W/2,cy=H/2,r=Math.min(W,H)/2;
      x.fillStyle=ac;x.beginPath();x.arc(cx,cy,r,0,Math.PI*2);x.fill();
      x.globalCompositeOperation='destination-out';
      for(let i=0;i<7;i++){const y=cy+r*(.15+i*.13),hh=r*(.02+i*.014);x.fillRect(cx-r-2,y,2*r+4,hh);}
      x.globalCompositeOperation='source-over';
      break;}
    case'rings':{
      const cx=W/2,cy=H/2,n=10+Math.floor(rnd()*8),R=Math.hypot(W,H)*.5;
      x.strokeStyle=ac;x.lineWidth=u*(.5+rnd()*1.4);
      for(let i=1;i<=n;i++){x.beginPath();x.arc(cx,cy,R*i/n,0,Math.PI*2);x.stroke();}
      break;}
    case'spiral':{
      const PHI=(1+Math.sqrt(5))/2;let w,h;
      if(W/H>PHI){h=H*.96;w=h*PHI;}else{w=W*.96;h=w/PHI;}
      x.translate(W/2,H/2);x.rotate(rnd()<.5?0:Math.PI);x.translate(-w/2,-h/2);
      let X=0,Y=0,first=true;const d=new Path2D();
      x.strokeStyle=ac;x.lineWidth=u*.35;x.globalAlpha=.55;x.strokeRect(0,0,w,h);
      for(let q=0;q<14;q++){
        const c=q%4;let sz,cx,cy,a0;
        if(c===0){sz=h;cx=X+sz;cy=Y+sz;a0=Math.PI;x.strokeRect(X,Y,sz,sz);X+=sz;w-=sz;}
        else if(c===1){sz=w;cx=X;cy=Y+sz;a0=1.5*Math.PI;x.strokeRect(X,Y,sz,sz);Y+=sz;h-=sz;}
        else if(c===2){sz=h;cx=X+w-sz;cy=Y;a0=0;x.strokeRect(X+w-sz,Y,sz,sz);w-=sz;}
        else{sz=w;cx=X+sz;cy=Y+h-sz;a0=.5*Math.PI;x.strokeRect(X,Y+h-sz,sz,sz);h-=sz;}
        if(first){d.moveTo(cx+Math.cos(a0)*sz,cy+Math.sin(a0)*sz);first=false;}
        d.arc(cx,cy,sz,a0,a0+Math.PI/2);
        if(sz<1)break;
      }
      x.globalAlpha=1;x.lineWidth=u*1.1;x.stroke(d);
      break;}
    case'stripes':{
      const ang=(rnd()<.5?-1:1)*Math.PI/4,gap=u*(2.5+rnd()*3),R=Math.hypot(W,H);
      x.translate(W/2,H/2);x.rotate(ang);x.fillStyle=ac;
      for(let y=-R/2;y<R/2;y+=gap)x.fillRect(-R,y,2*R,gap*.45);
      break;}
    case'grid':{
      x.strokeStyle=ink;x.globalAlpha=.32;x.lineWidth=Math.max(.5,u*.15);
      const cols=12,rows=Math.max(2,Math.round(12*H/W));
      for(let i=1;i<cols;i++){x.beginPath();x.moveTo(W*i/cols,0);x.lineTo(W*i/cols,H);x.stroke();}
      for(let i=1;i<rows;i++){x.beginPath();x.moveTo(0,H*i/rows);x.lineTo(W,H*i/rows);x.stroke();}
      x.globalAlpha=1;x.fillStyle=ac;
      const c=Math.floor(rnd()*(cols-3)),r=Math.floor(rnd()*(rows-2));
      x.fillRect(W*c/cols,H*r/rows,W/cols*(2+Math.floor(rnd()*3)),H/rows*(2+Math.floor(rnd()*2)));
      break;}
    case'wave':{
      x.strokeStyle=ac;x.lineWidth=u*(.4+rnd()*.8);
      const n=14+Math.floor(rnd()*10),A=H*(.02+rnd()*.04),f=(2+rnd()*4)*Math.PI/W,ph=rnd()*6;
      for(let i=0;i<n;i++){
        const y0=H*(.08+.84*i/n);x.beginPath();
        for(let X=0;X<=W;X+=W/120){const y=y0+Math.sin(X*f+ph+i*.35)*A*(1+i/n);X?x.lineTo(X,y):x.moveTo(X,y);}
        x.stroke();
      }
      break;}
    case'blobs':{
      x.filter=`blur(${Math.max(1,Math.round(u*6*s))}px)`;
      const cols=[ac,ink,ac];
      for(let i=0;i<4;i++){
        x.globalAlpha=.55+rnd()*.35;x.fillStyle=cols[i%3];
        x.beginPath();x.ellipse(W*(.15+.7*rnd()),H*(.15+.7*rnd()),W*(.15+rnd()*.2),H*(.12+rnd()*.18),rnd()*3,0,Math.PI*2);x.fill();
      }
      x.filter='none';x.globalAlpha=1;
      break;}
    case'dots':{
      const g=u*(4+rnd()*4),r=g*.28;x.fillStyle=ac;x.beginPath();
      for(let y=g/2;y<H;y+=g)for(let X=g/2;X<W;X+=g){x.moveTo(X+r,y);x.arc(X,y,r,0,Math.PI*2);}
      x.fill();
      break;}
  }
}
function drawShape(x,L,s){
  const w=L.w,h=L.h;
  x.fillStyle=L.fill;x.strokeStyle=L.fill;
  if(PATTERNS.has(L.kind)){
    x.save();x.beginPath();x.rect(-w/2,-h/2,w,h);x.clip();x.translate(-w/2,-h/2);
    drawPattern(x,L,w,h,s);x.restore();return;
  }
  switch(L.kind){
    case'rect':{const r=Math.min(w,h)/2*L.radius/100;x.beginPath();if(r>0&&x.roundRect)x.roundRect(-w/2,-h/2,w,h,r);else x.rect(-w/2,-h/2,w,h);x.fill();break;}
    case'ellipse':x.beginPath();x.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);x.fill();break;
    case'triangle':x.beginPath();x.moveTo(0,-h/2);x.lineTo(w/2,h/2);x.lineTo(-w/2,h/2);x.closePath();x.fill();break;
    case'star':starPath(x,w,h,5,.45);x.fill();break;
    case'ring':{const t=Math.max(.02,(L.radius||30)/100)*Math.min(w,h)/2;x.beginPath();x.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);x.ellipse(0,0,Math.max(0,w/2-t),Math.max(0,h/2-t),0,0,Math.PI*2);x.fill('evenodd');break;}
    case'arch':x.beginPath();x.moveTo(-w/2,h/2);x.lineTo(-w/2,-h/2+w/2);x.ellipse(0,-h/2+w/2,w/2,w/2,0,Math.PI,0);x.lineTo(w/2,h/2);x.closePath();x.fill();break;
  }
}

/* ---------- metin çizimi ---------- */
function drawText(x,L){
  const lay=layoutText(L);
  const warp=lay.sx!==1||lay.sy!==1||lay.skew;
  if(warp)x.save();
  /* esnetme ve eğim: ham kutuda çizip dönüşümle katmanın kutusuna oturtuyoruz */
  if(lay.skew)x.transform(1,0,-Math.tan(lay.skew*Math.PI/180),1,0,0);
  if(lay.sx!==1||lay.sy!==1)x.scale(lay.sx,lay.sy);
  setFont(x,L,L.size);x.textBaseline='alphabetic';x.textAlign=L.align;
  x.fillStyle=x.strokeStyle=L.color;x.lineWidth=Math.max(.5,L.size*L.strokeW/100);x.lineJoin='round';
  const ax=L.align==='left'?-lay.bw/2:L.align==='right'?lay.bw/2:0;
  lay.lines.forEach((ln,i)=>{
    const y=-lay.bh/2+i*lay.lh+lay.base,mode=L.style==='mix'?(i%2?'outline':'fill'):L.style;
    const d=lay.ls?lay.ls[i]:1;
    /* yayılan satır kendi ölçeğinde ve ortalanmış çizilir */
    if(d!==1){x.save();x.scale(d,1);x.textAlign='center';}
    if(mode==='outline')x.strokeText(ln,d!==1?0:ax,y);else x.fillText(ln,d!==1?0:ax,y);
    if(d!==1){x.restore();x.textAlign=L.align;}
  });
  if(hasLS)x.letterSpacing='0px';
  if(warp)x.restore();
}

/* ---------- katman çizimi ---------- */
/* katmanın kendi içeriği: dönüşüm uygulanmış, merkez başlangıç noktasında */
function drawContent(x,L,s,opts){
  if(L.type==='image'){
    const ov=opts&&opts.override&&opts.override(L);
    const src=ov&&ov.raw?ov.c:imageSource(L,L.w*s,L.h*s,ov&&ov.c);
    x.imageSmoothingQuality='high';
    const cr=cropRect(L,src);
    if(cr)x.drawImage(src,cr.x,cr.y,cr.w,cr.h,-L.w/2,-L.h/2,L.w,L.h);
    else x.drawImage(src,-L.w/2,-L.h/2,L.w,L.h);
  }else if(L.type==='text'){
    /* harf kaydırması, optik aralık, şişme, karakter varyasyonu ya da hareket varsa harf harf çiz */
    const warp=opts&&opts.warp?opts.warp(L):null;
    if(window.Glyph&&Glyph.active(L,warp))Glyph.draw(x,L,{warp});
    else drawText(x,L);
  }
  else if(L.type==='shape')drawShape(x,L,s);
  else if(L.type==='split'&&window.Split)Split.draw(x,L);
}
/* mürekkep efekti: katmanı kendi tamponuna çiz, boz, sonucu tek görsel olarak bas */
const inkCache=new Map();
const inkColor=L=>L.type==='text'?L.color:L.type==='shape'?L.fill:L.type==='split'?L.c2:'#000000';
function layerKey(L){
  const o={};
  for(const k in L){
    if(k[0]==='_')continue;
    const v=L[k];
    o[k]=(k==='src'||k==='cut'||k==='matte')?(v?bid(v):null):v;
  }
  return JSON.stringify(o);
}
function drawInk(x,L,s,opts){
  const p=Bleed.par(L);
  /* ekranda çözünürlük tavanı var (kaydırıcı sürüklerken akıcı kalsın); dışa aktarımda yok */
  const ws=(opts&&opts.full)?s:Bleed.capScale(L.w,L.h,s);
  const cw=Math.max(1,Math.round(L.w*ws)),ch=Math.max(1,Math.round(L.h*ws));
  const r=Math.max(cw,ch)/1000,pd=Bleed.pad(p,r);
  const W=cw+2*pd,H=ch+2*pd;
  if(W>8192||H>8192)return drawContent(x,L,s,opts);
  const col=p.color||inkColor(L);
  const key=[W,H,col,Bleed.gen(),layerKey(L)].join('|');
  let hit=inkCache.get(L);
  if(!hit||hit.key!==key){
    const buf=document.createElement('canvas');buf.width=W;buf.height=H;
    const bx=buf.getContext('2d');
    /* save/restore şart: efekt yığını aynı bağlamı piksel koordinatında kullanıyor */
    bx.save();
    bx.translate(pd+cw/2,pd+ch/2);bx.scale(ws,ws);
    drawContent(bx,L,ws,opts);
    bx.restore();
    let out;
    if(window.BleedFX){
      BleedFX.pre(buf,p,r,col);                 /* pikselleştirme / tram: ham çizim üstünde */
      /* tram açıkken noktalar zaten son görüntü: yayılma, eşik ve renklendirme atlanır */
      out=BleedFX.htOnly(p)?buf:Bleed.process(buf,p,col,r,L.type==='image');
      BleedFX.post(out,p,r,col);
    }else out=Bleed.process(buf,p,col,r,L.type==='image');
    hit={key,c:out};
    inkCache.set(L,hit);
    if(inkCache.size>24)for(const k of inkCache.keys()){if(k!==L){inkCache.delete(k);break;}}
  }
  x.drawImage(hit.c,-L.w/2-pd/ws,-L.h/2-pd/ws,W/ws,H/ws);
}
function drawLayer(x,L,s,opts){
  x.save();
  x.globalAlpha=L.opacity;x.globalCompositeOperation=L.blend||'source-over';
  x.translate(L.x,L.y);x.rotate(L.rot);
  if(L.flipX||L.flipY)x.scale(L.flipX?-1:1,L.flipY?-1:1);
  if(L.shadow>0){
    x.shadowColor='rgba(0,0,0,'+Math.min(.85,.25+L.shadow/150)+')';
    x.shadowBlur=L.shadow*.6*s;x.shadowOffsetY=L.shadow*.25*s;
  }
  if(window.Bleed&&Bleed.active(L))drawInk(x,L,s,opts);
  else drawContent(x,L,s,opts);
  x.restore();
}
/* belgeyi bir bağlama çiz: s=ölçek, (ox,oy)=sol üst belge koordinatı, W×H=hedef piksel */
function render(x,s,ox,oy,W,H,opts){
  opts=opts||{};
  if(opts.time!=null&&window.Motion&&!opts.warp)opts=Object.assign({},opts,{warp:Motion.factory(opts.time)});
  x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.clearRect(0,0,W,H);
  x.setTransform(s,0,0,s,-ox*s,-oy*s);
  const fill=opts.bgFill!==undefined?opts.bgFill:(opts.transparent?null:Doc.bg);
  if(fill){x.fillStyle=fill;x.fillRect(0,0,Doc.w,Doc.h);}
  x.save();x.beginPath();x.rect(0,0,Doc.w,Doc.h);x.clip();
  for(const L of Doc.layers){
    if(!L.visible||(opts.hide&&opts.hide===L.id))continue;
    if(opts.only&&opts.only!==L.id)continue;
    drawLayer(x,L,s,opts);
  }
  x.restore();
  x.setTransform(1,0,0,1,0,0);
  if(!opts.only){
    if(Doc.glitch>0)FX.glitch(x,W,H,Doc.glitch,Doc.seed);
    if(Doc.grain>0){if(opts.transparent)x.globalCompositeOperation='source-atop';FX.grain(x,W,H,Doc.grain*.5);x.globalCompositeOperation='source-over';}
  }
}
function exportCanvas(mult,transparent,time){
  let s=mult;const lim=8192;s=Math.min(s,lim/Doc.w,lim/Doc.h);
  const W=Math.round(Doc.w*s),H=Math.round(Doc.h*s);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  render(c.getContext('2d'),s,0,0,W,H,{transparent,time:time==null?null:time,full:true});
  return c;
}

/* ---------- geçmiş ---------- */
function cloneLayer(L){
  const c=Object.assign({},L);
  if(L.adj)c.adj=Object.assign({},L.adj);
  if(L.fxC)c.fxC=L.fxC.slice();
  if(L.crop)c.crop=Object.assign({},L.crop);
  if(L.mot)c.mot=Object.assign({},L.mot);
  if(L.glyphs){c.glyphs={};for(const k in L.glyphs)c.glyphs[k]=Object.assign({},L.glyphs[k]);}
  return c;
}
function snap(){
  return{w:Doc.w,h:Doc.h,bg:Doc.bg,transparent:Doc.transparent,pal:Doc.pal.slice(),grain:Doc.grain,glitch:Doc.glitch,seed:Doc.seed,layers:Doc.layers.map(cloneLayer)};
}
const Hist={stack:[],i:-1};
function commit(){
  Hist.stack=Hist.stack.slice(0,Hist.i+1);Hist.stack.push(snap());
  if(Hist.stack.length>100)Hist.stack.shift();
  Hist.i=Hist.stack.length-1;Doc.version=(Doc.version||0)+1;
}
function restore(st){Object.assign(Doc,st,{pal:st.pal.slice(),layers:st.layers.map(cloneLayer)});}
function undo(){if(Hist.i<=0)return false;Hist.i--;restore(Hist.stack[Hist.i]);Doc.version++;return true;}
function redo(){if(Hist.i>=Hist.stack.length-1)return false;Hist.i++;restore(Hist.stack[Hist.i]);Doc.version++;return true;}

/* ---------- palet ---------- */
function applyPalette(np){
  const op=Doc.pal.map(c=>c.toLowerCase());
  const map=c=>{if(!c)return c;const k=op.indexOf(c.toLowerCase());return k>=0?np[k]:c;};
  Doc.bg=map(Doc.bg);
  for(const L of Doc.layers){
    if(L.type==='text')L.color=map(L.color);
    else if(L.type==='shape'){L.fill=map(L.fill);L.fill2=map(L.fill2);}
    else if(L.type==='image'){L.fxC=L.fxC.map(map);if(L.tint)L.tint=map(L.tint);}
    else if(L.type==='split'){L.c1=map(L.c1);L.c2=map(L.c2);}
  }
  Doc.pal=np.slice();
}

/* ---------- şablonlar ---------- */
function fitSize(L,txt,width){
  const t=Object.assign({},L,{size:100});setFont(mctx,t,100);
  const lines=(t.upper?txt.toLocaleUpperCase('tr-TR'):txt).split('\n');
  const w=Math.max(1,...lines.map(l=>mctx.measureText(l).width));
  return 100*width/w;
}
/* sol-üst köşeye göre yerleştir */
function placeTL(L,x,y){L.x=x+L.w/2;L.y=y+L.h/2;return L;}
function placeTR(L,x,y){L.x=x-L.w/2;L.y=y+L.h/2;return L;}
function placeBL(L,x,y){L.x=x+L.w/2;L.y=y-L.h/2;return L;}
function placeBR(L,x,y){L.x=x-L.w/2;L.y=y-L.h/2;return L;}
function placeBC(L,x,y){L.x=x;L.y=y-L.h/2;return L;}
function placeTC(L,x,y){L.x=x;L.y=y+L.h/2;return L;}

const MONO={font:'IBM Plex Mono',weight:'500',italic:false,upper:true,lead:1.25,track:.02};
function template(name,opt){
  const W=Doc.w,H=Doc.h,u=Math.min(W,H)/100,m=u*6,P=Doc.pal,ink=P[1],ac=P[2];
  const f=opt.font,title=opt.title,sub=opt.sub,info=(opt.info||'').split('|').map(s=>s.trim()).filter(Boolean);
  const T=o=>makeText(Object.assign({font:f[0],weight:f[1],italic:f[2]==='italic',upper:true,color:ink,lead:.88,tpl:true},o));
  const M=o=>makeText(Object.assign({},MONO,{color:ink,size:u*1.9,tpl:true},o));
  const S=o=>makeShape(Object.assign({fill:ac,fill2:ink,tpl:true},o));
  const out=[],shapes=[];
  const no='№ '+String(Doc.seed%1000).padStart(3,'0');
  const sc=opt.size||1;
  if(name==='swiss'){
    const base={text:title,role:'title'};const t0=T(base);
    t0.size=Math.min(fitSize(t0,title,W-2*m)*sc,H*.5/Math.max(1,title.split('\n').length));syncText(t0,true);
    placeTL(t0,m-t0.size*.03,m);out.push(t0);
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,autoW:false,boxW:W*.55});syncText(s,true);placeTL(s,m,t0.y+t0.h/2+u*4);out.push(s);}
    shapes.push(placeTL(S({kind:'rect',fill:ink,w:W-2*m,h:Math.max(2,u*.2),name:'Çizgi'}),m,H-m-u*7));
    info.forEach((c,i)=>{const t=M({text:c,role:'info'+i});out.push(placeBL(t,m+(W-2*m)*i/Math.max(info.length,3),H-m-u*1.5));});
    out.push(placeTR(M({text:no,role:'no',size:u*1.6}),W-m,m));
    shapes.unshift(S({kind:'sun',x:W*.5,y:H*.47,w:Math.min(W,H)*.66,h:Math.min(W,H)*.66}));
  }else if(name==='brutal'){
    const lines=title.split('\n').filter(l=>l.trim());let y=H-m;
    for(let i=lines.length-1;i>=0;i--){
      const t=T({text:lines[i],role:i===0?'title':'title'+i,lead:.9});t.size=Math.min(fitSize(t,lines[i],W-2*m)*sc,H*.6);syncText(t,true);
      placeBL(t,m-t.size*.03,y+t.size*.12);y-=t.h*.92;out.unshift(t);
    }
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,weight:'700',color:P[0],autoW:false,boxW:W*.48});syncText(s,true);
      const pad=u*1.6;shapes.push(placeTL(S({kind:'rect',fill:ac,w:s.w+pad*2,h:s.h+pad*2,name:'Etiket'}),m,m));placeTL(s,m+pad,m+pad);out.push(s);}
    out.push(placeTR(M({text:info.join('\n'),role:'info0',align:'right'}),W-m,m));
    const v=M({text:'POSTER. '+no,role:'no',size:u*1.6});v.rot=Math.PI/2;v.x=W-m*.5;v.y=H/2;out.push(v);
    shapes.unshift(S({kind:pick(['blobs','stripes','dots']),x:W/2,y:H/2,w:W,h:H}));
  }else if(name==='center'){
    const t=T({text:title,role:'title',align:'center'});t.size=Math.min(fitSize(t,title,(W-2*m)*.92)*sc,H*.4/Math.max(1,title.split('\n').length));syncText(t,true);
    t.x=W/2;t.y=H/2;out.push(t);
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,align:'center',autoW:false,boxW:W*.7});syncText(s,true);placeTC(s,W/2,t.y+t.h/2+u*4);out.push(s);}
    out.push(placeBC(M({text:info.join('   ·   '),role:'info0',align:'center'}),W/2,H-m));
    out.push(placeTL(M({text:'POSTER.',role:'brand',size:u*1.6}),m,m));
    out.push(placeTR(M({text:no,role:'no',size:u*1.6}),W-m,m));
    shapes.unshift(S({kind:'rings',x:W/2,y:H/2,w:W,h:H}));
  }else if(name==='vertical'){
    const txt=title.replace(/\n/g,' ');const t=T({text:txt,role:'title'});
    t.size=Math.min(fitSize(t,txt,H-2*m)*sc,W*.55);syncText(t,true);
    t.rot=-Math.PI/2;t.x=m+t.h/2;t.y=H/2;out.push(t);
    const col=M({text:info.join('\n'),role:'info0',align:'right'});placeBR(col,W-m,H-m);out.push(col);
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,align:'right',autoW:false,boxW:W*.42});syncText(s,true);placeBR(s,W-m,col.y-col.h/2-u*3);out.push(s);}
    out.push(placeTR(M({text:no+'  /  POSTER.',role:'no',size:u*1.6}),W-m,m));
    shapes.unshift(S({kind:'stripes',x:W*.62,y:H/2,w:W*.76,h:H}));
  }else if(name==='repeat'){
    const one=title.split('\n').filter(l=>l.trim())[0]||title;
    const t0=T({text:one,role:'title',align:'center',style:'mix'});t0.size=Math.min(fitSize(t0,one,W-2*m)*sc,H*.28);
    const n=Math.ceil(H/(t0.size*t0.lead))+1;t0.text=Array(n).fill(one).join('\n');syncText(t0,true);t0.x=W/2;t0.y=H/2;out.push(t0);
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,weight:'700',color:P[0],align:'center'});const bh=s.h*2.2;
      shapes.push(S({kind:'rect',fill:ac,x:W/2,y:H/2,w:W,h:bh,name:'Bant'}));s.x=W/2;s.y=H/2;out.push(s);}
    out.push(placeBL(M({text:info.join('  /  '),role:'info0'}),m,H-m*.6));
    shapes.unshift(S({kind:'wave',x:W/2,y:H/2,w:W,h:H}));
  }else{ /* corner */
    const t=T({text:title,role:'title',align:'right'});t.size=Math.min(fitSize(t,title,W-2*m)*sc,H*.45/Math.max(1,title.split('\n').length));syncText(t,true);
    placeBR(t,W-m,H-m-u*10);out.push(t);
    if(sub){const s=M({text:sub,role:'sub',size:u*2.6,autoW:false,boxW:W*.45});syncText(s,true);placeTL(s,m,m);out.push(s);}
    out.push(placeBR(M({text:info.join('  ·  '),role:'info0',align:'right'}),W-m,H-m));
    out.push(placeBL(M({text:no,role:'no',size:u*1.6}),m,H-m));
    shapes.unshift(S({kind:'grid',x:W/2,y:H/2,w:W,h:H}));
  }
  return shapes.concat(out);
}
/* mevcut şablon metinlerini oku (kullanıcı değiştirdiyse korunur) */
function currentTexts(){
  const get=r=>{const L=Doc.layers.find(l=>l.tpl&&l.role===r);return L?L.text:null;};
  let title=get('title');
  const extra=Doc.layers.filter(l=>l.tpl&&/^title\d/.test(l.role||'')).map(l=>l.text);
  if(title!==null&&extra.length)title=[title].concat(extra).join('\n');
  if(title!==null){const rows=title.split('\n');if(rows.length>3&&rows.every(r=>r===rows[0]))title=rows[0];}
  const infos=Doc.layers.filter(l=>l.tpl&&/^info/.test(l.role||'')).map(l=>l.text.replace(/\s*(·|\/|\n)\s*/g,' | '));
  return{title:title||'SICAK\nDALGA',sub:get('sub')??SUBS[0],info:infos.length?infos.join(' | '):'07.11.2026 | İstanbul | Giriş serbest'};
}
function applyTemplate(name,opt){
  opt=Object.assign(currentTexts(),{font:FONTS[0]},opt||{});
  const keep=Doc.layers.filter(l=>!l.tpl);
  const imgs=keep.filter(l=>l.type==='image'),rest=keep.filter(l=>l.type!=='image');
  const tl=template(name,opt);
  const sh=tl.filter(l=>l.type==='shape'),tx=tl.filter(l=>l.type!=='shape');
  /* desen: görselin üstünde değil altında olsun diye ilk desen en alta */
  const bgPat=sh.length&&PATTERNS.has(sh[0].kind)&&sh[0].w>=Doc.w*.7?[sh.shift()]:[];
  Doc.layers=(imgs.length?imgs.concat(bgPat):bgPat).concat(sh,rest,tx);
  Doc.tplName=name;
  return Doc.layers;
}

/* hazır görünüm: bitmiş bir tasarım kurar — sayfa oranı, zemin, metin katmanı, mürekkep, efekt.
   mode 'add' ise sayfaya dokunmaz, katmanı mevcut tasarımın üstüne ekler. */
function applyPreset(k,mode){
  if(!window.Presets)return null;
  const b=Presets.build(k);
  if(!b)return null;
  const o=b.preset,L=b.layer;
  if(mode==='add'){
    L.x=Doc.w/2;L.y=Doc.h/2;
    Doc.layers.push(L);
  }else{
    Doc.w=o.w;Doc.h=o.h;
    Doc.bg=o.bg||'#FFFFFF';Doc.transparent=!o.bg;
    Doc.grain=0;Doc.glitch=0;Doc.safe=false;Doc.outK=null;Doc.tplName=null;
    /* sonradan eklenen katmanlar da şablonla uyumlu olsun */
    const pal=Doc.pal.slice();pal[0]=Doc.bg;pal[1]=o.color;Doc.pal=pal;
    Doc.layers=[L];
  }
  Doc.presetName=o.k;
  return L;
}

window.Doc=Object.assign(Doc,{
  PALETTES,FONTS,SIZES,SHAPES,PATTERNS,TITLES,SUBS,applyPreset,
  makeText,makeShape,makeImage,makeSplit,layoutText,syncText,nameFromText,fontStr,setFont,textOf,
  render,drawLayer,imageSource,exportCanvas,applyPalette,applyTemplate,currentTexts,cropRect,
  commit,undo,redo,cloneLayer,bid,
  find(id){return Doc.layers.find(l=>l.id===id)||null;},
  canUndo(){return Hist.i>0;},canRedo(){return Hist.i<Hist.stack.length-1;}
});
})();
