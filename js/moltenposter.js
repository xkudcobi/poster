/* POSTER — Sıvı poster: eriyik harflerle akan, yankılanan başlıklar.

   Büyük başlık bir ya da birkaç SATIR; her satır kendi yerinde, kendi boyunda,
   kendi döndürmesiyle. Satır ya gömülü sıvı motordan (js/blob.js + glif tablosu)
   ya da yüklenen bir yazı tipinden geliyor. Sonra her satır kendi maskesine
   rasterleniyor, maske bulanıklaştırılıp eşikleniyor, eşiklenmiş kütleden
   İŞARETLİ MESAFE ALANI çıkarılıyor ve o alan BlobEngine.traceField ile yeniden
   çevreleniyor. Ayrı harfleri tek erimiş kütleye kaynatan şey bu
   bulanıklaştır–eşikle adımı; mesafe alanı ise "aynı şekil, N piksel içeri"
   demeyi mümkün kılıyor — üç çizgi efekti de bundan doğuyor.

   Küçük metin altı mono yüzünde, erimeye hiç karışmadan üste net basılıyor.

   Konumlar YÜZDE olarak saklanıyor: poster boyu değişince kompozisyon yeniden
   ölçekleniyor, dağılmıyor.

   Dışarıdan birebir taşınan bir araç (kaynak kullanıcının kendi deposu, marfo).
   Özgün kaynak `tools/marfo/molten/` (poster.html + poster-engine.js), söküm ve
   doğrulama `tools/marfo/molten/ANALIZ.md`. Yazı tipi aracı ayrı: js/molten.js.

   Motor özgünden harfi harfine aynı: Felzenszwalb–Huttenlocher tam Öklit
   mesafe dönüşümü (edt1d/edt2d), işaretli mesafe, kaydırma alanı, efekt
   düzeyleri ve derinlik kırpması, şerit (ribbon), eğim, cep ayırma, satır
   yerleşimi ve döndürülmüş isabet testi, hazır boyutlar, rampalar, çiftler.

   BİR SAPMA — yüklenen yazı tipi: özgün `opentype.parse` ile ayrıştırıp dış
   çizgi komutlarını alıyordu; o kitaplık bu ortamda indirilemiyor. Dış çizgi
   komutları yalnız üç şey için gerekiyordu — maskeyi rasterlemek, sınır kutusu,
   eğim — ve üçünün de platform karşılığı var: `FontFace` + `fillText`,
   `actualBoundingBox*`, tuval dönüşümü. Büyük başlık nasılsa yazı tipinin yolu
   olarak değil ÇEVRELENMİŞ HALKA olarak dışa veriliyor, yani son çıktı yine
   vektör ve yine motorun ürettiği şey. Yan kazanç: woff2 de çalışıyor.
   Gerekçe ANALIZ.md bölüm 5b'de.

   Kendi çalışma alanı olan bir araç: POSTER'ın rayı ve katman paneli susuyor.
   Ad çakışması yok: $, el, st burada yereldir. */
(function(){
const $=id=>document.getElementById(id);
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}

/* ---------------- sabitler (özgünle birebir) ---------------- */
const GD=window.MoltenData;
const GH=GD.H, GW=GD.W, BASE=GD.glyphs;
const SIDE=5, SPACE=30;

/* Akış durumları yazı tipi aracından aynen alındı, ki orada yoğurulan bir
   gövde burada adıyla bulunabilsin. */
const GLYPH_PRESETS={
  liquid: {mass:1.00,melt:15,tension:-4,wobble:0,  grain:0.045,smooth:2},
  mercury:{mass:1.05,melt:24,tension:-2,wobble:0,  grain:0.045,smooth:3},
  acid:   {mass:1.08,melt:26,tension:-2,wobble:2.2,grain:0.050,smooth:3},
  molten: {mass:1.16,melt:30,tension: 2,wobble:1.2,grain:0.040,smooth:3},
  bubble: {mass:0.94,melt: 7,tension:-7,wobble:0,  grain:0.045,smooth:2},
  goo:    {mass:1.10,melt:20,tension: 0,wobble:3.6,grain:0.070,smooth:3}
};
const GLYPH_ADI={liquid:'Sıvı',mercury:'Cıva',acid:'Asit',molten:'Eriyik',
                 bubble:'Baloncuk',goo:'Yapış',custom:'Kendi ayarım'};

const SIZE_PRESETS={
  square:[1200,1200], portrait:[1000,1333], tall:[1080,1920], landscape:[1333,1000]
};
const SIZE_ADI={square:'Kare',portrait:'Dikey',tall:'Uzun',landscape:'Yatay',
                custom:'Kendi ölçüm'};

/* [css ailesi, etiket, ağırlık]. AĞIRLIK ÖNEMLİ: Space Mono ve Courier Prime
   yalnız 400/700 taşıyor, Google'dan 600 istemek 404 veriyor ve tarayıcı
   sessizce başka bir ağırlık sentezliyor — çıkışın gömdüğünden farklı. Her
   satır o yüzün gerçekten taşıdığı bir ağırlığı adlandırıyor ve aynı sayı
   tuval çiziminde, SVG özniteliğinde ve yüz isteğinde birden kullanılıyor.
   Ad alanı '… Molten': tools/get-moltenfonts.py ile indi, POSTER'ın tipografi
   aracı aynı adları başka ağırlıkla tanıtabiliyor (tessera'nın dersi). */
const MONO_FONTS=[
  ["'JetBrains Mono Molten'",'JetBrains Mono',700],
  ["'IBM Plex Mono Molten'",'IBM Plex Mono',600],
  ["'Space Mono Molten'",'Space Mono',700],
  ["'Roboto Mono Molten'",'Roboto Mono',600],
  ["'Fira Code Molten'",'Fira Code',600],
  ["'Courier Prime Molten'",'Courier Prime',700]
];
function fontWeight(fam){
  for(let i=0;i<MONO_FONTS.length;i++)if(MONO_FONTS[i][0]===fam)return MONO_FONTS[i][2];
  return 400;
}

/* Araçın siyah/beyaz/turuncu kimliğinden türeyen palet, artı turuncunun soğuk
   tümleyeni: poster aileden çıkmadan iki tonlu olabiliyor. */
const RAMPS=[
  ['#000000','#141414','#2b2b2b','#4d4d4d','#7a7a7a','#a8a8a8','#d4cfc5','#f5f2ec','#ffffff'],
  ['#1f0800','#3d1100','#661d00','#8f2900','#c23a00','#ff5000','#ff7a3d','#ffa679','#ffd2b8'],
  ['#001018','#002233','#003d5c','#005c8a','#0084c2','#00a8f0','#4cc3f7','#94dbfb','#d1eefd']
];
const PAIRS=[
  {name:'Kağıt',bg:'#f5f2ec',ink:'#141414'},
  {name:'Siyah',bg:'#000000',ink:'#ffffff'},
  {name:'Alev',bg:'#f5f2ec',ink:'#ff5000'},
  {name:'Kor',bg:'#000000',ink:'#ff5000'},
  {name:'Kum',bg:'#ffd2b8',ink:'#8f2900'},
  {name:'Derin',bg:'#002233',ink:'#00a8f0'}
];

const STYLE_HINTS={
  melt:'Harf siluetleri bulanıklıkla kaynaşıyor — blok gibi, poster ağırlığında.',
  ink:'Harf iskeletleri tek bir değişken kalınlıkta kalem darbesi olarak çiziliyor, '+
      'taban çizgisi boyunca birleşiyor, küçük cepler dolu basılıyor. Gömülü '+
      'iskelete ihtiyacı var; yüklenen yazı tipinde Erime geometrisine düşüyor.'
};
const EFFECT_HINTS={
  solid:'Kütlenin çevresinde tek temiz çizgi.',
  rough:'İlkinin hemen içinde ikinci bir çizgi, yüksek frekanslı gürültüyle '+
        'titretilmiş — kaba çift darbeli bir bant gibi okunuyor.',
  contour:'İçe doğru eşit aralıkla basamaklanan içiçe çizgiler, eşyükselti '+
          'haritası gibi.'
};

/* ---------------- durum ---------------- */
let uid=0;
/* Her satır kendi dönüşümünü VE kendi biçimini taşıyor, böylece tek poster
   erimiş bir manşetle mürekkep bir alt başlığı birleştirebiliyor. */
function makeRow(over){
  const row={
    id:++uid, text:'TEMPO', size:170, tracking:0.02,
    xp:50, yp:40, rot:0,
    /* harf geometrisi nasıl kuruluyor */
    style:'melt', flow:14, slant:8, weight:0.7, pocket:0.045,
    /* çevrelenen kontur nasıl çiziliyor */
    effect:'solid', mode:'outline',
    gap:4, jitter:2.2,      /* kaba */
    lines:5, spacing:9      /* eşyükselti */
  };
  if(over)Object.keys(over).forEach(k=>{ row[k]=over[k]; });
  return row;
}
function makeBlock(over){
  const b={
    id:++uid, text:'YENİ METİN', font:"'JetBrains Mono Molten'",
    size:15, lh:145, align:'left', xp:6, yp:92, color:'#141414'
  };
  if(over)Object.keys(over).forEach(k=>{ b[k]=over[k]; });
  return b;
}

const st={
  fontSource:'builtin', uploadedFamily:'', uploadedFontName:'',
  glyph:{preset:'liquid',mass:1.00,melt:15,tension:-4,wobble:0,grain:0.045,smooth:2},

  bigRows:[makeRow({text:'TEMPO'})],
  smallBlocks:[makeBlock({text:'TEMPO KULÜP / 00:00\n012KM GECE TURU',
    align:'right',xp:94,yp:7})],

  seed:5,
  melt:8, tension:2, wobble:1.6, grain:0.055, smooth:2, strokeWidth:1.5,

  canvasPreset:'portrait', canvasW:1000, canvasH:1333,
  ink:'#141414', bg:'#f5f2ec', bgTransparent:false,

  zoom:0.5,
  selected:null,   /* {type:'row'|'block', id} */
  exportScale:2
};

/* ---------------- küçük yardımcılar ---------------- */
function safeName(){
  const t=(st.bigRows[0]&&st.bigRows[0].text)||'poster';
  return t.trim().replace(/[^a-z0-9\-_]+/gi,'-').toLowerCase()||'poster';
}
function escapeXml(s){
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function findRow(id){
  for(let i=0;i<st.bigRows.length;i++)if(st.bigRows[i].id===id)return st.bigRows[i];
  return null;
}
function findBlock(id){
  for(let i=0;i<st.smallBlocks.length;i++)if(st.smallBlocks[i].id===id)return st.smallBlocks[i];
  return null;
}

/* ---------------- gömülü glifler ---------------- */
let builtinCache={};
function glyphKey(){
  const g=st.glyph;
  return [g.mass,g.melt,g.tension,g.wobble,g.grain,g.smooth].join(',');
}
function builtinRings(L){
  const key=L+'@'+glyphKey();
  if(builtinCache[key])return builtinCache[key];
  const g=st.glyph;
  let r;
  try{
    r=BlobEngine.glyphRings(BASE[L],{
      mass:g.mass,melt:g.melt,tension:g.tension,wobble:g.wobble,
      grain:g.grain,smooth:g.smooth,res:1.6,simplify:0.3,
      seed:7+L.charCodeAt(0)*13
    });
  }catch(e){ r=[]; }
  if(Object.keys(builtinCache).length>400)builtinCache={};
  builtinCache[key]=r;
  return r;
}
function inkBounds(rings){
  let a=1e9,b=-1e9;
  rings.forEach(r=>r.forEach(p=>{ if(p[0]<a)a=p[0]; if(p[0]>b)b=p[0]; }));
  return a>b?[0,GW]:[a,b];
}
/* Her iki yerleşim kurucusu da bitmiş bir şekil değil HAM GEOMETRİ veriyor,
   böylece eğim uygulanıp sonuç ölçülebiliyor — kimse çizmeden önce. */
function builtinRowGeom(text,size,tracking){
  const scale=size/GH, gap=tracking*size;
  let x=0;
  const y=0, polys=[];
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(/\s/.test(ch)){ x+=SPACE*scale+gap; continue; }
    const L=ch.toLocaleUpperCase('tr');
    if(!BASE[L]){ x+=SPACE*scale+gap; continue; }
    const rings=builtinRings(L), bb=inkBounds(rings);
    const w=(bb[1]-bb[0]+SIDE*2)*scale;
    const ox=x-(bb[0]-SIDE)*scale;
    for(let r=0;r<rings.length;r++){
      const ring=rings[r], poly=new Array(ring.length);
      for(let p=0;p<ring.length;p++)poly[p]=[ox+ring[p][0]*scale,y+ring[p][1]*scale];
      polys.push(poly);
    }
    x+=w+gap;
  }
  return {kind:'polys',polys,fallbackW:size*0.6,fallbackH:size};
}
/* Mürekkep biçimi, yalnız gömülü yazı tipi: glif verisi zaten düğüm başına
   yarıçap taşıyan zincirler — yani bir kalem İSKELETİ, dış çizgi değil. Onu
   doğrudan kullanmak, şişman bir siluet eritmek yerine, kolların kesiştiği
   yerde kabaran gerçekten değişken kalınlıkta bir darbe veriyor. */
function builtinInkGeom(text,size,tracking,weight){
  const scale=size/GH, gap=tracking*size;
  let x=0;
  const chains=[];
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(/\s/.test(ch)){ x+=SPACE*scale+gap; continue; }
    const L=ch.toLocaleUpperCase('tr');
    if(!BASE[L]){ x+=SPACE*scale+gap; continue; }
    let nmin=1e9,nmax=-1e9;
    BASE[L].forEach(c=>c.forEach(n=>{
      if(n[0]-n[2]<nmin)nmin=n[0]-n[2];
      if(n[0]+n[2]>nmax)nmax=n[0]+n[2];
    }));
    const w=(nmax-nmin+SIDE*2)*scale;
    const ox=x-(nmin-SIDE)*scale;
    BASE[L].forEach(c=>{
      chains.push(c.map(n=>[ox+n[0]*scale,n[1]*scale,Math.max(0.6,n[2]*scale*weight)]));
    });
    x+=w+gap;
  }
  return {kind:'chains',chains,fallbackW:size*0.6,fallbackH:size};
}

/* ---------------- yüklenen yazı tipi ---------------- */
/* SAPMA (ANALIZ.md 5b): özgün opentype.parse ile dış çizgi komutları alıyordu.
   Burada yazı tipi FontFace ile kaydedilip maskeye fillText ile basılıyor.
   Dış çizgi komutları özgünde de yalnız raster + sınır kutusu + eğim içindi;
   büyük başlık her hâlükârda çevrelenmiş halka olarak dışa veriliyor. */
let ghostFamily='MoltenYokAile';
const glyphHas={};
const probeCtx=document.createElement('canvas').getContext('2d');
/* Bir ailenin bu karakteri gerçekten taşıyıp taşımadığı: `fillText`
   eşlenmemiş karakterde SESSIZCE başka bir yüze düşüyor, o yüzden
   `measureText` karşılaştırması yapıyoruz — aynı karakter bir kez bu aileyle,
   bir kez var olmayan bir aileyle ölçülüyor. Ölçüler aynıysa yedeğe düşmüş.
   (Özgün aynı işi `font.charToGlyphIndex` ile yapıyordu.) */
function hasGlyph(family,ch){
  const k=family+'|'+ch;
  if(glyphHas[k]!=null)return glyphHas[k];
  /* KENDI baglamı: yoklama `font`u degistiriyor, ve cagiran (uploadRowGeom)
     dongusunun basinda bir kez kurdugu punto ile olcmeye devam ediyor.
     measureCtx'i paylassaydik ilk yoklamadan sonra butun genislikler 100px
     yedek yuzden okunurdu — satir yarı genislikte cikardi. */
  const c=probeCtx;
  c.font='100px "'+family+'"';
  const a=c.measureText(ch).width;
  c.font='100px "'+ghostFamily+'"';
  const b=c.measureText(ch).width;
  /* genişlik aynıysa kesin karar veremiyoruz; o yüzden dar bir maske de
     karşılaştırılıyor (boşluk gibi mürekkepsiz karakterler hariç) */
  let same=Math.abs(a-b)<0.01;
  glyphHas[k]=!same;
  return !same;
}
/* Özgünün notu, burada da geçerli: bazı yüklenen yazı tiplerinde — bu aracın
   kendi OTF çıktısı dahil, o yalnız A–Z/0–9/noktalama eşliyor — küçük harf
   cmap'te hiç yok. Her karakteri kendimiz yoklayıp büyük harfe çevirerek bir
   daha deniyoruz, gömülü yazı tipinin belgelediği yedeğin aynısı. */
function uploadChar(family,ch){
  if(hasGlyph(family,ch))return ch;
  const up=ch.toLocaleUpperCase('tr');
  if(up!==ch&&hasGlyph(family,up))return up;
  return null;
}
function uploadRowGeom(family,text,size,trackingPx){
  const c=measureCtx;
  c.font=size+'px "'+family+'"';
  const chars=[];
  let x=0,drawn=0;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(/\s/.test(ch)){ x+=size*0.28+trackingPx; continue; }
    const use=uploadChar(family,ch);
    if(use){ chars.push([use,x]); drawn++; }
    const w=c.measureText(use||ch).width;
    x+=w+trackingPx;
  }
  return {kind:'text',family,size,chars,shear:0,pivotY:0,
          fallbackW:Math.max(x,size*0.6),fallbackH:size,
          empty:text.length>0&&drawn===0};
}

/* Taban çizgisi çevresinde eğim: üstündeki noktalar sağa savruluyor, taban
   çizgisinin kendisi gerçek bir italik gibi yerinde kalıyor. */
function shearGeom(geom,tan,pivotY){
  if(!tan)return;
  if(geom.kind==='polys'){
    geom.polys.forEach(poly=>poly.forEach(p=>{ p[0]-=tan*(p[1]-pivotY); }));
  }else if(geom.kind==='chains'){
    geom.chains.forEach(ch=>ch.forEach(n=>{ n[0]-=tan*(n[1]-pivotY); }));
  }else{
    /* metin geometrisi: dönüşüm çizim anında uygulanıyor */
    geom.shear=tan; geom.pivotY=pivotY;
  }
}

function geomBBox(geom){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  if(geom.kind==='polys'){
    geom.polys.forEach(r=>r.forEach(p=>{
      if(p[0]<x0)x0=p[0]; if(p[0]>x1)x1=p[0];
      if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1];
    }));
  }else if(geom.kind==='chains'){
    geom.chains.forEach(ch=>ch.forEach(n=>{
      if(n[0]-n[2]<x0)x0=n[0]-n[2]; if(n[0]+n[2]>x1)x1=n[0]+n[2];
      if(n[1]-n[2]<y0)y0=n[1]-n[2]; if(n[1]+n[2]>y1)y1=n[1]+n[2];
    }));
  }else{
    /* actualBoundingBox*: mürekkebin gerçek sınırı, ilerleme kutusu değil */
    const c=measureCtx;
    c.font=geom.size+'px "'+geom.family+'"';
    c.textBaseline='alphabetic';
    geom.chars.forEach(([ch,ox])=>{
      const m=c.measureText(ch);
      const l=ox-(m.actualBoundingBoxLeft||0);
      const r=ox+(m.actualBoundingBoxRight!=null?m.actualBoundingBoxRight:m.width);
      const t=-(m.actualBoundingBoxAscent!=null?m.actualBoundingBoxAscent:geom.size*0.8);
      const b=(m.actualBoundingBoxDescent!=null?m.actualBoundingBoxDescent:geom.size*0.2);
      if(l<x0)x0=l; if(r>x1)x1=r;
      if(t<y0)y0=t; if(b>y1)y1=b;
    });
    if(geom.shear){
      /* eğim x'i kaydırıyor: iki köşeyi de eğerek ölç */
      const sx0=x0-geom.shear*(y0-geom.pivotY), sx1=x1-geom.shear*(y0-geom.pivotY);
      const tx0=x0-geom.shear*(y1-geom.pivotY), tx1=x1-geom.shear*(y1-geom.pivotY);
      x0=Math.min(sx0,tx0); x1=Math.max(sx1,tx1);
    }
  }
  if(!(isFinite(x0)&&isFinite(y0)&&x1>x0&&y1>y0)){
    return [0,-geom.fallbackH,geom.fallbackW,0];
  }
  return [x0,y0,x1,y1];
}

/* Zincir boyunca üstüste binen diskler bas, yarıçapı düğümler arasında lerp et.
   Maske aşağı akışta bulanıklaştırılıp eşiklendiği için diskler gerçek bir
   daralan kapsülden ayırt edilemiyor ve kodun küçük bir kısmına mal oluyor. */
function strokeChain(ctx,ch){
  if(ch.length===1){
    const n=ch[0];
    ctx.moveTo(n[0]+n[2],n[1]);
    ctx.arc(n[0],n[1],n[2],0,Math.PI*2);
    return;
  }
  for(let i=0;i<ch.length-1;i++){
    const a=ch[i],b=ch[i+1];
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const steps=Math.max(2,Math.ceil(d/Math.max(0.8,Math.min(a[2],b[2])*0.45)));
    for(let s=0;s<=steps;s++){
      const t=s/steps;
      const px=a[0]+(b[0]-a[0])*t;
      const py=a[1]+(b[1]-a[1])*t;
      const pr=a[2]+(b[2]-a[2])*t;
      ctx.moveTo(px+pr,py);
      ctx.arc(px,py,pr,0,Math.PI*2);
    }
  }
}

function drawGeom(geom,ctx){
  if(geom.kind==='text'){
    /* metin: yol değil, doğrudan basılıyor (bkz. başlıktaki sapma notu) */
    ctx.save();
    if(geom.shear)ctx.transform(1,0,-geom.shear,1,geom.shear*geom.pivotY,0);
    ctx.font=geom.size+'px "'+geom.family+'"';
    ctx.textBaseline='alphabetic';
    ctx.textAlign='left';
    geom.chars.forEach(([ch,ox])=>{ ctx.fillText(ch,ox,0); });
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if(geom.kind==='polys'){
    geom.polys.forEach(r=>{
      if(!r.length)return;
      ctx.moveTo(r[0][0],r[0][1]);
      for(let i=1;i<r.length;i++)ctx.lineTo(r[i][0],r[i][1]);
      ctx.closePath();
    });
  }else{
    geom.chains.forEach(ch=>strokeChain(ctx,ch));
  }
  ctx.fill();
}

/* Bağlayıcı: taban çizgisi boyunca akan, dalgalanan, değişken kalınlıkta bir
   darbe. Erime onu harflere kaynattığında satır ayrı glifler olarak okunmayı
   bırakıp tek sürekli bir mürekkep şeridi olarak okunmaya başlıyor — el yazısı
   bir logotipi "dizilmiş" değil "yazılmış" gösteren şey bu. */
function makeRibbon(bbox,flow,seed){
  if(flow<=0)return [];
  const x0=bbox[0],x1=bbox[2],y0=bbox[1],y1=bbox[3];
  const h=Math.max(1,y1-y0), w=Math.max(1,x1-x0);
  const baseY=y1-h*0.30;
  const amp=h*0.11;
  const n=Math.max(10,Math.round(w/5));
  const pts=[];
  for(let i=0;i<=n;i++){
    const t=i/n;
    const wob=(BlobEngine.valueNoise(t*5.5,seed*0.37,seed)-0.5)*2
            +(BlobEngine.valueNoise(t*13.1,seed*0.71,seed+31)-0.5);
    const rr=flow*(0.45+0.85*BlobEngine.valueNoise(t*7.3+11,seed*0.19,seed+5));
    /* uçları incelt: şerit fırça kalkar gibi girip çıksın */
    const ease=Math.min(1,Math.min(t,1-t)*9);
    pts.push([x0+w*t,baseY+wob*amp,Math.max(0.4,rr*ease)]);
  }
  return pts;
}

/* ---------------- satır yerleşimi ---------------- */
/* Yerleşimler girdilerinin saf fonksiyonu, o yüzden önbellekleniyor: bir satırı
   sürüklemek gliflerini yeniden döşemeyi gerektirmemeli. */
let layoutCache={};
function rowLayout(row){
  const text=(row.text||'').trim();
  if(!text)return null;
  const ink=row.style==='ink';
  const slant=ink?row.slant:0;
  const flow=ink?row.flow*(row.size/180):0;
  const weight=ink?row.weight:1;
  const srcKey=st.fontSource==='upload'?'u:'+st.uploadedFontName:'b:'+glyphKey();
  const key=[srcKey,text,row.size,row.tracking,slant,flow,weight,ink,st.seed].join('|');
  if(layoutCache[key])return layoutCache[key];

  let geom=null;
  if(st.fontSource==='upload'){
    if(!st.uploadedFamily)return null;
    try{ geom=uploadRowGeom(st.uploadedFamily,text,row.size,row.tracking*row.size); }
    catch(e){ console.error('yuklenen yazi tipi yerlesimi cikmadi',e); return null; }
    /* Yalnız gerçekten yeni (metin, yazı tipi) birleşimlerinde çalışıyor —
       önbellek isabetinde bu dal hiç girilmiyor, yani her kaydırıcı
       hareketinde bildirim yağmıyor. */
    if(geom.empty){
      App.toast('"'+text+'" için '+st.uploadedFontName+
        ' içinde eşleşen glif yok (büyük harfe çevirince de)',3800);
    }
  }else{
    geom=ink?builtinInkGeom(text,row.size,row.tracking,weight)
            :builtinRowGeom(text,row.size,row.tracking);
  }

  let bbox=geomBBox(geom);
  if(slant){
    shearGeom(geom,Math.tan(slant*Math.PI/180),bbox[3]);
    bbox=geomBBox(geom);
  }
  const ribbon=makeRibbon(bbox,flow,st.seed+3);
  if(ribbon.length){
    /* şerit gliflerin dışına taşabiliyor, o yüzden onunla birlikte yeniden ölç */
    ribbon.forEach(p=>{
      if(p[0]-p[2]<bbox[0])bbox[0]=p[0]-p[2];
      if(p[0]+p[2]>bbox[2])bbox[2]=p[0]+p[2];
      if(p[1]-p[2]<bbox[1])bbox[1]=p[1]-p[2];
      if(p[1]+p[2]>bbox[3])bbox[3]=p[1]+p[2];
    });
  }

  const out={
    bbox,
    draw:ctx=>{
      drawGeom(geom,ctx);
      if(!ribbon.length)return;
      ctx.beginPath();
      strokeChain(ctx,ribbon);
      ctx.fill();
    }
  };
  if(Object.keys(layoutCache).length>120)layoutCache={};
  layoutCache[key]=out;
  return out;
}

/* Satırın bu posterin genişliğinin `frac` kadarını kaplayacağı punto: yeni
   eklenen bir satır hiç taşarak doğmasın. */
function autoFitRowSize(row,frac){
  const REF=100;
  const lay=rowLayout({text:row.text,size:REF,tracking:row.tracking});
  if(!lay)return;
  const w=lay.bbox[2]-lay.bbox[0];
  if(!(w>0))return;
  row.size=Math.round(Math.max(20,Math.min(500,REF*(frac*st.canvasW)/w)));
}

/* Her satır, mürekkep sınır kutusunun MERKEZİ satırın (xp,yp) noktasına
   düşecek şekilde yerleştiriliyor. */
function buildRowLayouts(){
  const W=st.canvasW,H=st.canvasH,out=[];
  st.bigRows.forEach(row=>{
    const lay=rowLayout(row);
    if(!lay)return;
    const bb=lay.bbox;
    out.push({
      row, layout:lay,
      cx:(bb[0]+bb[2])/2, cy:(bb[1]+bb[3])/2,
      w:bb[2]-bb[0], h:bb[3]-bb[1],
      px:row.xp/100*W, py:row.yp/100*H
    });
  });
  return out;
}
/* Satırlar dönebildiği için seçim kutusu eksen hizalı olmaktan çıkıyor:
   doğruluk kaynağı köşeler, AABB gerekirse ondan türetiliyor. */
function rowCorners(rl){
  const hw=rl.w/2, hh=rl.h/2;
  const rad=(rl.row.rot||0)*Math.PI/180;
  const cos=Math.cos(rad), sin=Math.sin(rad);
  return [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(c=>
    [rl.px+c[0]*cos-c[1]*sin, rl.py+c[0]*sin+c[1]*cos]);
}
function cornersAABB(cs){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  cs.forEach(p=>{
    if(p[0]<x0)x0=p[0]; if(p[0]>x1)x1=p[0];
    if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1];
  });
  return [x0,y0,x1,y1];
}
/* Satırın kendi çerçevesinde test et: döndürme, noktayı geri döndürerek
   hallediliyor. */
function pointInRow(p,rl,slack){
  slack=slack||0;
  const rad=-(rl.row.rot||0)*Math.PI/180;
  const cos=Math.cos(rad), sin=Math.sin(rad);
  const dx=p.x-rl.px, dy=p.y-rl.py;
  const lx=dx*cos-dy*sin, ly=dx*sin+dy*cos;
  return Math.abs(lx)<=rl.w/2+slack&&Math.abs(ly)<=rl.h/2+slack;
}

/* ---------------- mesafe alanı ---------------- */
/* Üç çizgi işlemi de "aynı şekil, N piksel içeri kaydırılmış" demek, yani
   hattın gerçek MESAFEYE ihtiyacı var — bulanık alfa rampasına değil, çünkü
   onun aralığı erime yarıçapıyla sürüklenirdi. Bu, standart
   Felzenszwalb & Huttenlocher tam kare-EDT'si: 1B alt-zarf taramasının iki
   O(n) geçişi, önce kolonlarda sonra satırlarda. */
const EDT_INF=1e20;
function edt1d(f,d,v,z,n){
  let k=0;
  v[0]=0; z[0]=-EDT_INF; z[1]=EDT_INF;
  for(let q=1;q<n;q++){
    let s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);
    while(s<=z[k]){
      k--;
      s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);
    }
    k++; v[k]=q; z[k]=s; z[k+1]=EDT_INF;
  }
  k=0;
  for(let q=0;q<n;q++){
    while(z[k+1]<q)k++;
    const dq=q-v[k];
    d[q]=dq*dq+f[v[k]];
  }
}
function edt2d(grid,w,h){
  const m=Math.max(w,h);
  const d=new Float64Array(m), v=new Int32Array(m), z=new Float64Array(m+1);
  const col=new Float64Array(h);
  let x,y;
  for(x=0;x<w;x++){
    for(y=0;y<h;y++)col[y]=grid[y*w+x];
    edt1d(col,d,v,z,h);
    for(y=0;y<h;y++)grid[y*w+x]=d[y];
  }
  const row=new Float64Array(w);
  for(y=0;y<h;y++){
    for(x=0;x<w;x++)row[x]=grid[y*w+x];
    edt1d(row,d,v,z,w);
    for(x=0;x<w;x++)grid[y*w+x]=d[x];
  }
}
/* Maske pikseli biriminde işaretli mesafe: şeklin içinde eksi, dışında artı.
   İçerideki en derin noktayı da bildiriyor — çağırana şeklin kaç içe konturu
   taşıyabileceğini söyleyen şey o. */
function signedDistance(alpha,w,h,level){
  const n=w*h;
  let i;
  const inside=new Float32Array(n), outside=new Float32Array(n);
  for(i=0;i<n;i++){
    if(alpha[i*4+3]>=level){ inside[i]=0; outside[i]=EDT_INF; }
    else{ inside[i]=EDT_INF; outside[i]=0; }
  }
  edt2d(inside,w,h);
  edt2d(outside,w,h);
  const sd=new Float32Array(n);
  let deepest=0;
  for(i=0;i<n;i++){
    const v=Math.sqrt(inside[i])-Math.sqrt(outside[i]);
    sd[i]=v;
    if(v<deepest)deepest=v;
  }
  return {sd,maxInside:-deepest};
}

/* Mesafe alanını traceField'in çevreleyebileceği bir şeye sar: çizgiyi içeri
   almak için `offset` kadar kaydır, pürüzlendirmek için gürültüyle oynat. */
function makeOffsetField(sd,w,h,maskDpr,ox,oy,offset,noise,grain,seed){
  return function(x,y){
    const px=Math.round((x-ox)*maskDpr), py=Math.round((y-oy)*maskDpr);
    /* maskenin dışındaki her şey "çok dışarıda", böylece her kontur kapanıyor */
    const d=(px<0||px>=w||py<0||py>=h)?1e4:sd[py*w+px]/maskDpr;
    let v=d+offset;
    if(noise>0){
      let nz=BlobEngine.valueNoise(x*grain,y*grain,seed)-0.5;
      nz+=(BlobEngine.valueNoise(x*grain*2.3,y*grain*2.3,seed+91)-0.5)*0.5;
      v+=nz*noise;
    }
    return v;
  };
}

/* ---------------- efektler ---------------- */
/* Her efekt, çevrelenecek kontur düzeylerinin bir listesi. Kaydırmalar şeklin
   kenarından içeri doğru, poster pikseli biriminde. */
function effectLevels(row){
  const wob=st.wobble;
  if(row.effect==='contour'){
    const out=[];
    for(let i=0;i<row.lines;i++)out.push({offset:i*row.spacing,noise:wob,grain:st.grain});
    return out;
  }
  if(row.effect==='rough'){
    return [
      {offset:0,noise:wob,grain:st.grain},
      {offset:row.gap,noise:wob+row.jitter,grain:st.grain*4}
    ];
  }
  return [{offset:0,noise:wob,grain:st.grain}];
}
/* Bu efektin en derin çizgisi ne kadar içeri uzanıyor — maskenin onu hâlâ
   içerecek kadar boşluk payı olması gerekiyor. */
function effectDepth(row){
  if(row.effect==='contour')return row.lines*row.spacing;
  if(row.effect==='rough')return row.gap;
  return 0;
}

/* ---------------- raster alanı ---------------- */
function rowBounds(rl){
  const b=cornersAABB(rowCorners(rl));
  const pad=st.melt*0.8+st.strokeWidth+effectDepth(rl.row)+st.wobble*2+12;
  return [b[0]-pad,b[1]-pad,b[2]+pad,b[3]+pad];
}
function rasterizeRow(rl,bounds,maskDpr){
  const x0=bounds[0], y0=bounds[1];
  const pw=Math.max(1,Math.round((bounds[2]-x0)*maskDpr));
  const ph=Math.max(1,Math.round((bounds[3]-y0)*maskDpr));
  const mask=document.createElement('canvas');
  mask.width=pw; mask.height=ph;
  const mctx=mask.getContext('2d',{willReadFrequently:true});
  mctx.setTransform(maskDpr,0,0,maskDpr,0,0);
  mctx.translate(-x0,-y0);
  mctx.fillStyle='#000';
  mctx.translate(rl.px,rl.py);
  if(rl.row.rot)mctx.rotate(rl.row.rot*Math.PI/180);
  mctx.translate(-rl.cx,-rl.cy);
  rl.layout.draw(mctx);
  return {canvas:mask,w:pw,h:ph};
}

let cachedContour=null;

/* Satırlar bağımsız çevreleniyor, böylece her biri kendi efektini ve kendi
   dolgu kipini taşıyabiliyor. (Artık birbirine erimiyorlar — ortak bir
   çevreleme satır satır geri bölünemezdi.) */
function computeContour(exportMode){
  const out={rows:[]};
  buildRowLayouts().forEach(rl=>{
    const bounds=rowBounds(rl);
    let maskDpr=exportMode?3:1.8;
    const bw=bounds[2]-bounds[0], bh=bounds[3]-bounds[1];
    const MAXPIX=exportMode?2600:1500;
    if(bw*maskDpr>MAXPIX||bh*maskDpr>MAXPIX){
      maskDpr=MAXPIX/Math.max(bw,bh);
    }

    const mask=rasterizeRow(rl,bounds,maskDpr);
    let src=mask.canvas;
    if(st.melt>0){
      const bc=document.createElement('canvas');
      bc.width=mask.w; bc.height=mask.h;
      const bctx=bc.getContext('2d',{willReadFrequently:true});
      bctx.filter='blur('+(st.melt*maskDpr)+'px)';
      bctx.drawImage(mask.canvas,0,0);
      src=bc;
    }
    const img=src.getContext('2d',{willReadFrequently:true})
      .getImageData(0,0,mask.w,mask.h).data;

    /* gerilim eşiği kaydırıyor: kütleyi şişiriyor ya da açlıktan inceltiyor */
    const level=Math.max(10,Math.min(245,128-st.tension*3));
    let dist;
    try{ dist=signedDistance(img,mask.w,mask.h,level); }
    catch(err){ console.error('mesafe alani cikmadi',err); return; }
    const maxInside=dist.maxInside/maskDpr;   /* poster pikseli */

    const seedBase=st.seed*13+7+rl.row.id*101;
    const levels=[];
    effectLevels(rl.row).forEach((lv,i)=>{
      /* Kütlenin en kalın yerinden daha derin bir çizginin çevreleyecek şeyi
         yok; yine denemek alanı binlerce gürültü parçasına bölüyor ve O(n²)
         zincir tamiri sayfayı kilitliyor. */
      if(lv.offset>0&&lv.offset>=maxInside-0.5)return;
      /* aynı sebeple gürültüyü derinlikle azalt */
      const noise=lv.noise*(1-0.6*Math.min(1,lv.offset/Math.max(1,maxInside)));
      const field=makeOffsetField(dist.sd,mask.w,mask.h,maskDpr,bounds[0],bounds[1],
        lv.offset,noise,lv.grain,seedBase+i*37);
      try{
        levels.push(BlobEngine.traceField(field,bounds,{
          res:exportMode?1.1:1.7, smooth:st.smooth, simplify:0.35
        }));
      }catch(err){ console.error('kontur cevrelenemedi',err); levels.push([]); }
    });
    out.rows.push({row:rl.row,levels});
  });
  return out;
}

/* ---------------- küçük metin ---------------- */
const measureCtx=document.createElement('canvas').getContext('2d');
function blockFontStr(b){
  return fontWeight(b.font)+' '+b.size+'px '+b.font+', monospace';
}
function blockLayout(b){
  const W=st.canvasW,H=st.canvasH;
  const lines=b.text.split('\n');
  const lh=b.size*(b.lh/100);
  const x=b.xp/100*W, y=b.yp/100*H;
  measureCtx.font=blockFontStr(b);
  let maxW=0;
  lines.forEach(l=>{ maxW=Math.max(maxW,measureCtx.measureText(l).width); });
  const blockH=lh*(lines.length-1);
  const x0=b.align==='left'?x:b.align==='right'?x-maxW:x-maxW/2;
  return {lines,lh,x,y,align:b.align,width:maxW,
    bbox:[x0,y-b.size*0.82,x0+maxW,y+blockH+b.size*0.26]};
}
function drawSmallBlocks(ctx){
  ctx.textBaseline='alphabetic';
  st.smallBlocks.forEach(b=>{
    const t=blockLayout(b);
    ctx.font=blockFontStr(b);
    ctx.fillStyle=b.color||st.ink;
    ctx.textAlign=b.align==='left'?'left':b.align==='right'?'right':'center';
    t.lines.forEach((line,i)=>ctx.fillText(line,t.x,t.y+t.lh*i));
  });
}

/* ---------------- boyama ---------------- */
/* Arka tampon ölçeği: o anki yakınlaştırmada net, ama yakınlaştırılmış bir
   1080×1920 posterin gigapiksellik tuval ayırmasına izin vermeden. */
function renderScale(){
  const base=Math.min(window.devicePixelRatio||1,2);
  return Math.max(0.5,Math.min(3,st.zoom*base));
}
function sizeCanvases(){
  const W=st.canvasW,H=st.canvasH,s=renderScale(),z=st.zoom;
  ['mpPoster','mpOverlay'].forEach(id=>{
    const c=$(id);
    if(!c)return;
    c.width=Math.max(1,Math.round(W*s));
    c.height=Math.max(1,Math.round(H*s));
    c.style.width=(W*z)+'px';
    c.style.height=(H*z)+'px';
  });
  const holder=$('mpHolder');
  if(holder){
    holder.style.width=(W*z)+'px';
    holder.style.height=(H*z)+'px';
  }
}

/* Mürekkep biçimi, darbenin kendi üstüne katlandığı küçük kapalı cepleri —
   o ince kamaları — dolu basıyor, geri kalanı dış çizgi olarak bırakıyor.
   İçi boş darbeyle birkaç mürekkeplenmiş kama arasındaki bu karşıtlık fırça
   görüntüsünü satan şey. Yalnız en dıştaki kontur uygun; iç efekt çizgileri
   kılpayı kalıyor. */
function splitPockets(row,rings){
  if(row.mode==='filled'||row.style!=='ink'||!(row.pocket>0)||!rings.length){
    return {line:rings,solid:[]};
  }
  const areas=rings.map(r=>Math.abs(BlobEngine.signedArea(r)));
  let maxA=0;
  areas.forEach(a=>{ if(a>maxA)maxA=a; });
  const line=[],solid=[];
  rings.forEach((r,i)=>{ (areas[i]<maxA*row.pocket?solid:line).push(r); });
  return {line,solid};
}
function traceRings(ctx,rings){
  ctx.beginPath();
  rings.forEach(r=>{
    ctx.moveTo(r[0][0],r[0][1]);
    for(let i=1;i<r.length;i++)ctx.lineTo(r[i][0],r[i][1]);
    ctx.closePath();
  });
}
/* Dolu kip, efektin ürettiği her çizgi üstünde tek-çift kuralı kullanıyor:
   böylece Tek çizgi dolu bir kütle, Eşyükselti ise eşmerkezli bantlar
   olarak okunuyor. */
function drawRowRings(ctx,entry){
  const row=entry.row, levels=entry.levels;
  if(!levels.length)return;
  if(row.mode==='filled'){
    ctx.beginPath();
    levels.forEach(rings=>rings.forEach(r=>{
      ctx.moveTo(r[0][0],r[0][1]);
      for(let i=1;i<r.length;i++)ctx.lineTo(r[i][0],r[i][1]);
      ctx.closePath();
    }));
    ctx.fillStyle=st.ink;
    ctx.fill('evenodd');
    return;
  }
  levels.forEach((rings,idx)=>{
    if(!rings.length)return;
    const split=idx===0?splitPockets(row,rings):{line:rings,solid:[]};
    if(split.line.length){
      traceRings(ctx,split.line);
      ctx.strokeStyle=st.ink; ctx.lineWidth=st.strokeWidth;
      ctx.lineJoin='round'; ctx.lineCap='round'; ctx.stroke();
    }
    if(split.solid.length){
      traceRings(ctx,split.solid);
      ctx.fillStyle=st.ink; ctx.fill();
    }
  });
}
function drawContour(ctx,result){
  if(!result||!result.rows)return;
  result.rows.forEach(entry=>drawRowRings(ctx,entry));
}

function paint(result){
  const W=st.canvasW,H=st.canvasH,s=renderScale();
  sizeCanvases();
  const cv=$('mpPoster'); if(!cv)return;
  const ctx=cv.getContext('2d');
  ctx.setTransform(s,0,0,s,0,0);
  ctx.clearRect(0,0,W,H);
  if(!st.bgTransparent){ ctx.fillStyle=st.bg; ctx.fillRect(0,0,W,H); }
  drawContour(ctx,result);
  drawSmallBlocks(ctx);
  paintOverlay();
  const meta=$('mpMeta');
  if(meta)meta.textContent=W+' × '+H+' px — '+
    (st.fontSource==='upload'?(st.uploadedFontName||'yazı tipi yüklenmedi')
                             :'Sıvı (gömülü)');
}
/* Sürüklerken kullanılan kaba, anında vekil: ham siluetler, hiç
   bulanıklaştırma/eşikleme/çevreleme olmadan — kompozisyon etkileşimli kalsın. */
function paintFast(){
  const W=st.canvasW,H=st.canvasH,s=renderScale();
  sizeCanvases();
  const cv=$('mpPoster'); if(!cv)return;
  const ctx=cv.getContext('2d');
  ctx.setTransform(s,0,0,s,0,0);
  ctx.clearRect(0,0,W,H);
  if(!st.bgTransparent){ ctx.fillStyle=st.bg; ctx.fillRect(0,0,W,H); }
  ctx.fillStyle=st.ink;
  ctx.globalAlpha=0.45;
  buildRowLayouts().forEach(rl=>{
    ctx.save();
    ctx.translate(rl.px,rl.py);
    if(rl.row.rot)ctx.rotate(rl.row.rot*Math.PI/180);
    ctx.translate(-rl.cx,-rl.cy);
    rl.layout.draw(ctx);
    ctx.restore();
  });
  ctx.globalAlpha=1;
  drawSmallBlocks(ctx);
  paintOverlay();
}

/* Seçim aracının geometrisi, poster biriminde. Boyayıcı ve isabet testi aynı
   şeyi kullanıyor, böylece gördüğün şey tam olarak tutabildiğin şey. */
const HANDLE_R=5, ROTATE_ARM=26;
function rowGizmo(rl){
  const pad=7/st.zoom;
  const hw=rl.w/2+pad, hh=rl.h/2+pad;
  const rad=(rl.row.rot||0)*Math.PI/180;
  const cos=Math.cos(rad), sin=Math.sin(rad);
  const toWorld=(lx,ly)=>[rl.px+lx*cos-ly*sin, rl.py+lx*sin+ly*cos];
  return {
    corners:[toWorld(-hw,-hh),toWorld(hw,-hh),toWorld(hw,hh),toWorld(-hw,hh)],
    rotate:toWorld(0,-hh-ROTATE_ARM/st.zoom),
    rotateAnchor:toWorld(0,-hh),
    center:[rl.px,rl.py]
  };
}
function paintOverlay(){
  const W=st.canvasW,H=st.canvasH,s=renderScale(),z=st.zoom;
  const cv=$('mpOverlay'); if(!cv)return;
  const ctx=cv.getContext('2d');
  ctx.setTransform(s,0,0,s,0,0);
  ctx.clearRect(0,0,W,H);
  if(!st.selected)return;
  const lw=1.5/z;
  ctx.strokeStyle='#ff5000';
  ctx.fillStyle='#ff5000';
  ctx.lineWidth=lw;

  if(st.selected.type==='row'){
    const rl=buildRowLayouts().filter(r=>r.row.id===st.selected.id)[0];
    if(!rl)return;
    const g=rowGizmo(rl);
    ctx.setLineDash([6/z,4/z]);
    ctx.beginPath();
    ctx.moveTo(g.corners[0][0],g.corners[0][1]);
    for(let i=1;i<4;i++)ctx.lineTo(g.corners[i][0],g.corners[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(g.rotateAnchor[0],g.rotateAnchor[1]);
    ctx.lineTo(g.rotate[0],g.rotate[1]);
    ctx.stroke();
    const hs=HANDLE_R/z;
    g.corners.forEach(p=>ctx.fillRect(p[0]-hs,p[1]-hs,hs*2,hs*2));
    ctx.beginPath();
    ctx.arc(g.rotate[0],g.rotate[1],hs,0,Math.PI*2);
    ctx.fill();
    return;
  }
  const b=findBlock(st.selected.id);
  if(!b)return;
  const bbox=blockLayout(b).bbox, pad=6/z;
  ctx.setLineDash([6/z,4/z]);
  ctx.strokeRect(bbox[0]-pad,bbox[1]-pad,bbox[2]-bbox[0]+pad*2,bbox[3]-bbox[1]+pad*2);
  ctx.setLineDash([]);
}

/* ---------------- sıra ---------------- */
let heavyTimer=null, dragging=false;
function scheduleRender(heavy){
  if(!heavy){ paint(cachedContour); return; }
  paintFast();
  clearTimeout(heavyTimer);
  heavyTimer=setTimeout(()=>{
    if(dragging)return;
    const ld=$('mpLoading');
    if(ld)ld.classList.add('show');
    setTimeout(()=>{
      try{ cachedContour=computeContour(false); }
      catch(e){ console.error(e); cachedContour=null; }
      paint(cachedContour);
      if(ld)ld.classList.remove('show');
    },0);
  },130);
}

/* ---------------- yakınlaştırma ---------------- */
function setZoom(z,focal){
  const scroll=$('mpScroll'); if(!scroll)return;
  const prev=st.zoom;
  st.zoom=Math.max(0.05,Math.min(2,z));
  const zr=$('mpZoom');
  if(zr){ zr.value=Math.round(st.zoom*100); App.setRange(zr,Math.round(st.zoom*100)); }
  /* imlecin (ya da görüntü alanının merkezinin) altındaki noktayı yerinde tut */
  const rect=scroll.getBoundingClientRect();
  const fx=focal?focal.x-rect.left:rect.width/2;
  const fy=focal?focal.y-rect.top:rect.height/2;
  const ratio=st.zoom/prev;
  const nl=(scroll.scrollLeft+fx)*ratio-fx;
  const nt=(scroll.scrollTop+fy)*ratio-fy;
  paint(cachedContour);
  scroll.scrollLeft=nl; scroll.scrollTop=nt;
}
function zoomToFit(){
  const scroll=$('mpScroll'); if(!scroll)return;
  const pad=60;
  /* Açılışta alan henüz yerleşmemiş olabilir; sıfır boyutlu bir kutuya
     oturtmak yakınlaştırmayı %5 tabanına kırpardı. */
  if(scroll.clientWidth<50||scroll.clientHeight<50){
    requestAnimationFrame(zoomToFit);
    return;
  }
  setZoom(Math.min((scroll.clientWidth-pad)/st.canvasW,
                   (scroll.clientHeight-pad)/st.canvasH));
}

/* ---------------- tuval işaretçisi ---------------- */
function canvasPoint(ev){
  const rect=$('mpPoster').getBoundingClientRect();
  return {x:(ev.clientX-rect.left)/st.zoom, y:(ev.clientY-rect.top)/st.zoom};
}
function inBox(p,b,slack){
  slack=slack||0;
  return p.x>=b[0]-slack&&p.x<=b[2]+slack&&p.y>=b[1]-slack&&p.y<=b[3]+slack;
}
function dist(ax,ay,bx,by){ return Math.hypot(ax-bx,ay-by); }

/* SEÇİLİ satırın tutamakları her şeyi yeniyor, böylece bir köşe tutamağı
   başka bir işin üstüne bindiği yerde de tutulabilir kalıyor. */
function hitHandles(p){
  if(!st.selected||st.selected.type!=='row')return null;
  const rl=buildRowLayouts().filter(r=>r.row.id===st.selected.id)[0];
  if(!rl)return null;
  const g=rowGizmo(rl), grab=(HANDLE_R+4)/st.zoom;
  if(dist(p.x,p.y,g.rotate[0],g.rotate[1])<=grab)
    return {mode:'rotate',rl,row:rl.row};
  for(let i=0;i<4;i++){
    if(dist(p.x,p.y,g.corners[i][0],g.corners[i][1])<=grab)
      return {mode:'resize',rl,row:rl.row};
  }
  return null;
}
function hitTest(p){
  const handle=hitHandles(p);
  if(handle)return handle;
  /* küçük metin üstte duruyor, o yüzden eşitlikte o kazanıyor */
  for(let i=st.smallBlocks.length-1;i>=0;i--){
    const b=st.smallBlocks[i];
    if(inBox(p,blockLayout(b).bbox,6))
      return {mode:'move',type:'block',id:b.id,item:b};
  }
  const layouts=buildRowLayouts();
  for(let j=layouts.length-1;j>=0;j--){
    if(pointInRow(p,layouts[j],4))
      return {mode:'move',type:'row',id:layouts[j].row.id,item:layouts[j].row};
  }
  return null;
}

function initCanvasInteraction(){
  const overlay=$('mpOverlay'), scroll=$('mpScroll');
  let drag=null, pan=null;

  function setCursor(hit){
    overlay.classList.toggle('movable',!!hit&&hit.mode==='move');
    overlay.classList.toggle('resizing',!!hit&&hit.mode==='resize');
    overlay.classList.toggle('rotating',!!hit&&hit.mode==='rotate');
  }
  overlay.addEventListener('mousemove',ev=>{
    if(drag||pan)return;
    setCursor(hitTest(canvasPoint(ev)));
  });
  overlay.addEventListener('mousedown',ev=>{
    const p=canvasPoint(ev);
    const hit=hitTest(p);
    if(!hit){
      st.selected=null;
      renderBigRowCards(); renderSmallBlockCards(); paintOverlay();
      pan={x:ev.clientX,y:ev.clientY,sl:scroll.scrollLeft,st:scroll.scrollTop};
      scroll.classList.add('panning');
      return;
    }
    ev.preventDefault();
    dragging=true;
    if(hit.mode==='move'){
      select(hit.type,hit.id);
      drag={mode:'move',hit,startX:p.x,startY:p.y,origXp:hit.item.xp,origYp:hit.item.yp};
      overlay.classList.add('grabbing');
    }else{
      const row=hit.row, rl=hit.rl;
      drag={mode:hit.mode,hit,row,
        cx:rl.px,cy:rl.py,
        origSize:row.size,origRot:row.rot||0,
        startDist:Math.max(1e-3,dist(p.x,p.y,rl.px,rl.py)),
        startAngle:Math.atan2(p.y-rl.py,p.x-rl.px)};
    }
  });
  window.addEventListener('mousemove',ev=>{
    if(drag){
      const p=canvasPoint(ev);
      if(drag.mode==='move'){
        drag.hit.item.xp=drag.origXp+(p.x-drag.startX)/st.canvasW*100;
        drag.hit.item.yp=drag.origYp+(p.y-drag.startY)/st.canvasH*100;
        if(drag.hit.type==='row')paintFast(); else paint(cachedContour);
      }else if(drag.mode==='resize'){
        const f=dist(p.x,p.y,drag.cx,drag.cy)/drag.startDist;
        drag.row.size=Math.max(20,Math.min(500,Math.round(drag.origSize*f)));
        paintFast();
      }else{
        const a=Math.atan2(p.y-drag.cy,p.x-drag.cx);
        let deg=drag.origRot+(a-drag.startAngle)*180/Math.PI;
        if(ev.shiftKey)deg=Math.round(deg/15)*15;
        drag.row.rot=((deg+180)%360+360)%360-180;
        paintFast();
      }
      updateCardMeta();
    }else if(pan){
      scroll.scrollLeft=pan.sl-(ev.clientX-pan.x);
      scroll.scrollTop=pan.st-(ev.clientY-pan.y);
    }
  });
  window.addEventListener('mouseup',()=>{
    if(drag){
      const heavy=drag.mode!=='move'||drag.hit.type==='row';
      drag=null; dragging=false;
      overlay.classList.remove('grabbing');
      if(heavy)scheduleRender(true);
    }
    if(pan){ pan=null; scroll.classList.remove('panning'); }
  });
  scroll.addEventListener('wheel',ev=>{
    if(!(ev.ctrlKey||ev.metaKey))return;
    ev.preventDefault();
    setZoom(st.zoom*(ev.deltaY<0?1.12:1/1.12),{x:ev.clientX,y:ev.clientY});
  },{passive:false});

  window.addEventListener('keydown',ev=>{
    if(!st.selected)return;
    if($('mpPane')&&$('mpPane').hidden)return;
    const tag=(ev.target.tagName||'').toLowerCase();
    if(tag==='input'||tag==='textarea'||tag==='select')return;
    const item=st.selected.type==='row'?findRow(st.selected.id):findBlock(st.selected.id);
    if(!item)return;
    const isRow=st.selected.type==='row';
    const step=ev.shiftKey?1:0.15;
    let moved=true;
    if(ev.key==='ArrowLeft')item.xp-=step;
    else if(ev.key==='ArrowRight')item.xp+=step;
    else if(ev.key==='ArrowUp')item.yp-=step;
    else if(ev.key==='ArrowDown')item.yp+=step;
    else if(isRow&&(ev.key==='['||ev.key===']')){
      item.rot=(item.rot||0)+(ev.key==='['?-1:1)*(ev.shiftKey?15:1);
    }else moved=false;
    if(!moved)return;
    ev.preventDefault();
    if(isRow)updateCardMeta();
    scheduleRender(isRow);
  });
}

/* ---------------- çıktılar ---------------- */
/* Çıktılar ekrandaki yakınlaştırmayı ve seçim süslemelerini miras almamalı,
   o yüzden kendi ayrık tuvalinden geçiyorlar. */
function renderToCanvas(result,scale){
  const W=st.canvasW,H=st.canvasH;
  const c=document.createElement('canvas');
  c.width=Math.round(W*scale); c.height=Math.round(H*scale);
  const ctx=c.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,0);
  if(!st.bgTransparent){ ctx.fillStyle=st.bg; ctx.fillRect(0,0,W,H); }
  drawContour(ctx,result);
  drawSmallBlocks(ctx);
  return c;
}
function withExport(cb){
  const ld=$('mpLoading');
  if(ld)ld.classList.add('show');
  setTimeout(()=>{
    try{ cb(computeContour(true)); }
    catch(err){
      console.error(err);
      App.toast('Çıktı alınamadı: '+err.message,3500);
      if(ld)ld.classList.remove('show');
    }
  },30);
}
function exportPNG(){
  withExport(res=>{
    renderToCanvas(res,st.exportScale).toBlob(blob=>{
      App.download(safeName()+'.png',blob);
      const ld=$('mpLoading');
      if(ld)ld.classList.remove('show');
      App.toast('PNG indiriliyor ('+st.exportScale+'×)');
    });
  });
}
function toLayer(){
  if(!window.Editor||!Editor.addImage){ App.toast('Katman eklenemedi'); return; }
  withExport(res=>{
    Editor.addImage(renderToCanvas(res,2));
    const ld=$('mpLoading');
    if(ld)ld.classList.remove('show');
    App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
  });
}
function ringsToPathD(rings){
  let d='';
  rings.forEach(r=>{
    d+='M'+r[0][0].toFixed(2)+','+r[0][1].toFixed(2);
    for(let i=1;i<r.length;i++)d+='L'+r[i][0].toFixed(2)+','+r[i][1].toFixed(2);
    d+='Z';
  });
  return d;
}
/* Posterin kullandığı her aileyi base64 @font-face olarak gömüyor, böylece
   dışa verilen SVG yüzü hiç görmemiş bir makinede de aynı basılıyor.
   SAPMA: özgün bunu Google'dan `text=` ile alt küme isteyip indiriyordu
   (ağ, 8 saniye zaman aşımı). POSTER'da mono yüzler zaten yerel, o yüzden
   gömme kendi assets/fonts/ dosyamızdan okunuyor: ağsız, zaman aşımsız.
   Özgünün `unicode-range` tuzağına dair notu da gereksizleşiyor, çünkü alt
   küme istemiyoruz. */
function usedFamilies(){
  const out={};
  st.smallBlocks.forEach(b=>{
    if(b.text.replace(/[\n\r]/g,'').length)out[b.font]=1;
  });
  return Object.keys(out);
}
function fetchFontFaceCSS(cb){
  const fams=usedFamilies();
  if(!fams.length)return cb('');
  /* css/moltenfonts.css'ten o ailenin latin woff2'sini bul */
  fetch('css/moltenfonts.css').then(r=>r.ok?r.text():Promise.reject(new Error('css')))
    .then(css=>{
      const jobs=fams.map(fam=>{
        const name=fam.replace(/'/g,'').trim();
        const wt=fontWeight(fam);
        /* ilgili @font-face bloğunu bul: aile adı + ağırlık, latin alt kümesi
           (unicode-range'in ilk 0000 bloğu) */
        const re=new RegExp("@font-face\\{font-family:'"+
          name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+
          "';[^}]*?font-weight:"+wt+";[^}]*?url\\((\\.\\./[^)]+)\\)[^}]*?\\}","g");
        let m,url=null;
        while((m=re.exec(css))){
          /* latin alt kümesi latin-ext'ten SONRA geliyor; temel latin'i
             ayırt etmek için unicode-range'de U+0000 arıyoruz */
          const blockTxt=m[0];
          if(/unicode-range:[^}]*U\+0000/i.test(blockTxt)){ url=m[1]; break; }
          if(!url)url=m[1];
        }
        if(!url)return Promise.resolve('');
        const abs=url.replace(/^\.\.\//,'');
        return fetch(abs).then(r=>r.ok?r.blob():Promise.reject(new Error('yuz')))
          .then(blob=>new Promise(res=>{
            const fr=new FileReader();
            fr.onload=()=>res('@font-face{font-family:"'+name+'";src:url('+
              fr.result+') format("woff2");font-weight:'+wt+';}');
            fr.onerror=()=>res('');
            fr.readAsDataURL(blob);
          }));
      });
      return Promise.all(jobs);
    })
    .then(list=>cb(list.join('')))
    .catch(err=>{ console.warn('yuz gomme basarisiz',err); cb(''); });
}
function exportSVG(){
  withExport(res=>{
    const W=st.canvasW,H=st.canvasH;
    const bgRect=st.bgTransparent?''
      :'<rect width="100%" height="100%" fill="'+st.bg+'"/>';
    /* satır başına bir yol öbeği, drawRowRings'in bastığı gibi */
    const strokeAttrs='fill="none" stroke="'+st.ink+'" stroke-width="'+
      st.strokeWidth+'" stroke-linejoin="round" stroke-linecap="round"';
    const pathEl=(res.rows||[]).map(entry=>{
      const row=entry.row;
      let out='';
      if(row.mode==='filled'){
        let all=[];
        entry.levels.forEach(rings=>{ all=all.concat(rings); });
        return all.length
          ?'<path d="'+ringsToPathD(all)+'" fill="'+st.ink+
            '" fill-rule="evenodd" stroke="none"/>':'';
      }
      entry.levels.forEach((rings,idx)=>{
        if(!rings.length)return;
        const split=idx===0?splitPockets(row,rings):{line:rings,solid:[]};
        if(split.line.length)
          out+='<path d="'+ringsToPathD(split.line)+'" '+strokeAttrs+'/>';
        if(split.solid.length)
          out+='<path d="'+ringsToPathD(split.solid)+'" fill="'+st.ink+
            '" fill-rule="nonzero" stroke="none"/>';
      });
      return out;
    }).join('');

    const anchorOf={left:'start',center:'middle',right:'end'};
    const textEls=st.smallBlocks.map(b=>{
      const t=blockLayout(b);
      const fam=b.font.replace(/"/g,"'");
      return t.lines.map((line,i)=>
        '<text x="'+t.x.toFixed(1)+'" y="'+(t.y+t.lh*i).toFixed(1)+
        '" text-anchor="'+(anchorOf[b.align]||'start')+
        '" font-family="'+fam+', monospace" font-size="'+b.size+
        '" font-weight="'+fontWeight(b.font)+'" fill="'+(b.color||st.ink)+
        '">'+escapeXml(line)+'</text>').join('');
    }).join('');

    fetchFontFaceCSS(faceCss=>{
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+
        '" viewBox="0 0 '+W+' '+H+'">'+
        (faceCss?'<style>'+faceCss+'</style>':'')+bgRect+pathEl+textEls+'</svg>';
      App.download(safeName()+'.svg',new Blob([svg],{type:'image/svg+xml'}));
      const ld=$('mpLoading');
      if(ld)ld.classList.remove('show');
      App.toast('SVG indiriliyor'+(faceCss?'':' (küçük metnin yüzü yalnız adıyla anıldı)'));
    });
  });
}

/* ---------------- panel: kartlar ---------------- */
function sliderRow(par,label,min,max,step,value,fmt,onInput){
  const row=el('div','ctl');
  const lab=el('label',null,label+' <span class="val"></span>');
  const inp=document.createElement('input');
  inp.type='range'; inp.min=min; inp.max=max; inp.step=step; inp.value=value;
  inp.className='range';
  row.appendChild(lab); row.appendChild(inp);
  par.appendChild(row);
  App.bindRange(inp,fmt);
  inp.addEventListener('input',()=>onInput(parseFloat(inp.value)));
  return inp;
}
function segRow(par,options,current,onPick){
  const row=el('div','acts');
  options.forEach(o=>{
    const b=el('button','tog'+(o.v===current?' on':''),o.t);
    b.type='button';
    if(o.title)b.title=o.title;
    b.addEventListener('click',()=>{
      row.querySelectorAll('.tog').forEach(x=>x.classList.remove('on'));
      b.classList.add('on');
      onPick(o.v);
    });
    row.appendChild(b);
  });
  par.appendChild(row);
  return row;
}
function textArea(par,label,value,onChange){
  const row=el('div','ctl');
  row.appendChild(el('label',null,label));
  const ta=document.createElement('textarea');
  ta.className='ta'; ta.value=value; ta.rows=2; ta.spellcheck=false;
  ta.addEventListener('input',()=>onChange(ta.value));
  row.appendChild(ta);
  par.appendChild(row);
  return ta;
}

let bigList=null, smallList=null;
function rowMetaText(row){
  const bits=[Math.round(row.size)+'px'];
  if(row.rot)bits.push(Math.round(row.rot)+'°');
  bits.push(Math.round(row.xp)+' / '+Math.round(row.yp)+'%');
  return bits.join(' · ');
}
function updateCardMeta(){
  if(bigList)bigList.querySelectorAll('[data-meta-row]').forEach(e=>{
    const r=findRow(+e.dataset.metaRow);
    if(r)e.textContent=rowMetaText(r);
  });
  if(smallList)smallList.querySelectorAll('[data-meta-block]').forEach(e=>{
    const b=findBlock(+e.dataset.metaBlock);
    if(b)e.textContent=Math.round(b.size)+'px · '+Math.round(b.xp)+' / '+Math.round(b.yp)+'%';
  });
}
function select(type,id){
  st.selected={type,id};
  renderBigRowCards(); renderSmallBlockCards(); paintOverlay();
}
function moveItem(arr,idx,dir){
  const j=idx+dir;
  if(j<0||j>=arr.length)return;
  const t=arr[idx]; arr[idx]=arr[j]; arr[j]=t;
}

function cardHead(par,label,meta,onClick){
  const h=el('div','mp-chead');
  h.appendChild(el('span','mp-clabel',label));
  const m=el('span','mp-cmeta',meta);
  h.appendChild(m);
  h.addEventListener('click',onClick);
  par.appendChild(h);
  return m;
}

function renderBigRowCards(){
  if(!bigList)return;
  bigList.innerHTML='';
  st.bigRows.forEach((row,idx)=>{
    const sel=st.selected&&st.selected.type==='row'&&st.selected.id===row.id;
    const card=el('div','mp-card'+(sel?' on':''));
    const meta=cardHead(card,row.text.slice(0,18)||'(boş)',rowMetaText(row),
      ()=>select('row',row.id));
    meta.dataset.metaRow=row.id;
    if(sel){
      const body=el('div','mp-cbody');
      textArea(body,'Yazı',row.text,v=>{
        row.text=v; layoutCache={};
        card.querySelector('.mp-clabel').textContent=v.slice(0,18)||'(boş)';
        scheduleRender(true);
      });
      sliderRow(body,'Punto',20,500,1,row.size,v=>Math.round(v)+'px',
        v=>{ row.size=v; updateCardMeta(); scheduleRender(true); });
      sliderRow(body,'Harf aralığı',-0.05,0.5,0.005,row.tracking,v=>v.toFixed(3)+'em',
        v=>{ row.tracking=v; scheduleRender(true); });
      sliderRow(body,'Döndür',-180,180,1,row.rot||0,v=>Math.round(v)+'°',
        v=>{ row.rot=v; updateCardMeta(); scheduleRender(true); });

      body.appendChild(el('div','sub','Harf biçimi'));
      segRow(body,[{v:'melt',t:'Erime',title:STYLE_HINTS.melt},
                   {v:'ink',t:'Mürekkep',title:STYLE_HINTS.ink}],row.style,v=>{
        row.style=v; layoutCache={};
        renderBigRowCards(); scheduleRender(true);
      });
      body.appendChild(el('p','note',STYLE_HINTS[row.style]));
      if(row.style==='ink'){
        sliderRow(body,'Şerit',0,40,0.5,row.flow,v=>v.toFixed(1),
          v=>{ row.flow=v; layoutCache={}; scheduleRender(true); });
        sliderRow(body,'Eğim',-25,25,0.5,row.slant,v=>v.toFixed(1)+'°',
          v=>{ row.slant=v; layoutCache={}; scheduleRender(true); });
        sliderRow(body,'Kalem',0.2,2,0.05,row.weight,v=>v.toFixed(2)+'×',
          v=>{ row.weight=v; layoutCache={}; scheduleRender(true); });
        sliderRow(body,'Cep',0,0.3,0.005,row.pocket,v=>v.toFixed(3),
          v=>{ row.pocket=v; scheduleRender(false); });
      }

      body.appendChild(el('div','sub','Çizgi efekti'));
      segRow(body,[{v:'solid',t:'Tek',title:EFFECT_HINTS.solid},
                   {v:'rough',t:'Kaba',title:EFFECT_HINTS.rough},
                   {v:'contour',t:'Eşyükselti',title:EFFECT_HINTS.contour}],
        row.effect,v=>{ row.effect=v; renderBigRowCards(); scheduleRender(true); });
      body.appendChild(el('p','note',EFFECT_HINTS[row.effect]));
      if(row.effect==='rough'){
        sliderRow(body,'Aralık',1,30,0.5,row.gap,v=>v.toFixed(1),
          v=>{ row.gap=v; scheduleRender(true); });
        sliderRow(body,'Titreklik',0,12,0.1,row.jitter,v=>v.toFixed(1),
          v=>{ row.jitter=v; scheduleRender(true); });
      }else if(row.effect==='contour'){
        sliderRow(body,'Çizgi sayısı',2,14,1,row.lines,v=>Math.round(v),
          v=>{ row.lines=v; scheduleRender(true); });
        sliderRow(body,'Basamak',2,30,0.5,row.spacing,v=>v.toFixed(1),
          v=>{ row.spacing=v; scheduleRender(true); });
      }

      body.appendChild(el('div','sub','Dolgu'));
      segRow(body,[{v:'outline',t:'Dış çizgi'},{v:'filled',t:'Dolu'}],row.mode,
        v=>{ row.mode=v; scheduleRender(false); });

      const acts=el('div','acts');
      const up=el('button','tog','↑'); up.type='button'; up.title='Yukarı taşı';
      up.addEventListener('click',()=>{ moveItem(st.bigRows,idx,-1);
        renderBigRowCards(); scheduleRender(true); });
      const dn=el('button','tog','↓'); dn.type='button'; dn.title='Aşağı taşı';
      dn.addEventListener('click',()=>{ moveItem(st.bigRows,idx,1);
        renderBigRowCards(); scheduleRender(true); });
      const dup=el('button','tog','Çoğalt'); dup.type='button';
      dup.addEventListener('click',()=>{
        const c=makeRow(Object.assign({},row,{id:undefined}));
        c.id=++uid; c.yp=Math.min(96,row.yp+8);
        st.bigRows.push(c); select('row',c.id); scheduleRender(true);
      });
      const del=el('button','tog','Sil'); del.type='button';
      del.addEventListener('click',()=>{
        if(st.bigRows.length<=1){ App.toast('En az bir satır kalmalı'); return; }
        st.bigRows=st.bigRows.filter(r=>r!==row);
        st.selected=null;
        renderBigRowCards(); scheduleRender(true);
      });
      acts.appendChild(up); acts.appendChild(dn); acts.appendChild(dup); acts.appendChild(del);
      body.appendChild(acts);
      card.appendChild(body);
    }
    bigList.appendChild(card);
  });
}

function renderSmallBlockCards(){
  if(!smallList)return;
  smallList.innerHTML='';
  st.smallBlocks.forEach((b,idx)=>{
    const sel=st.selected&&st.selected.type==='block'&&st.selected.id===b.id;
    const card=el('div','mp-card'+(sel?' on':''));
    const meta=cardHead(card,b.text.split('\n')[0].slice(0,18)||'(boş)',
      Math.round(b.size)+'px · '+Math.round(b.xp)+' / '+Math.round(b.yp)+'%',
      ()=>select('block',b.id));
    meta.dataset.metaBlock=b.id;
    if(sel){
      const body=el('div','mp-cbody');
      const ta=textArea(body,'Yazı',b.text,v=>{
        b.text=v;
        card.querySelector('.mp-clabel').textContent=v.split('\n')[0].slice(0,18)||'(boş)';
        scheduleRender(false);
      });
      ta.rows=3;

      const fr=el('div','ctl');
      fr.appendChild(el('label',null,'Yazı tipi'));
      const sel2=document.createElement('select');
      sel2.className='sel';
      MONO_FONTS.forEach(f=>{
        const o=document.createElement('option');
        o.value=f[0]; o.textContent=f[1]+' '+f[2];
        sel2.appendChild(o);
      });
      sel2.value=b.font;
      sel2.addEventListener('change',()=>{
        b.font=sel2.value;
        /* yüz yüklenmeden ölçmek yanlış genişlik veriyor */
        if(document.fonts&&document.fonts.load){
          document.fonts.load(blockFontStr(b)).then(()=>scheduleRender(false))
            .catch(()=>scheduleRender(false));
        }else scheduleRender(false);
      });
      fr.appendChild(sel2);
      body.appendChild(fr);

      sliderRow(body,'Punto',7,90,0.5,b.size,v=>v.toFixed(1)+'px',
        v=>{ b.size=v; updateCardMeta(); scheduleRender(false); });
      sliderRow(body,'Satır aralığı',80,260,1,b.lh,v=>Math.round(v)+'%',
        v=>{ b.lh=v; scheduleRender(false); });
      segRow(body,[{v:'left',t:'Sol'},{v:'center',t:'Orta'},{v:'right',t:'Sağ'}],
        b.align,v=>{ b.align=v; scheduleRender(false); });

      const cr=el('div','ctl');
      cr.appendChild(el('label',null,'Renk'));
      const ci=document.createElement('input');
      ci.type='color'; ci.className='col'; ci.value=b.color||st.ink;
      ci.addEventListener('input',()=>{ b.color=ci.value; scheduleRender(false); });
      cr.appendChild(ci);
      body.appendChild(cr);

      const acts=el('div','acts');
      const up=el('button','tog','↑'); up.type='button';
      up.addEventListener('click',()=>{ moveItem(st.smallBlocks,idx,-1);
        renderSmallBlockCards(); scheduleRender(false); });
      const dn=el('button','tog','↓'); dn.type='button';
      dn.addEventListener('click',()=>{ moveItem(st.smallBlocks,idx,1);
        renderSmallBlockCards(); scheduleRender(false); });
      const del=el('button','tog','Sil'); del.type='button';
      del.addEventListener('click',()=>{
        st.smallBlocks=st.smallBlocks.filter(x=>x!==b);
        st.selected=null;
        renderSmallBlockCards(); scheduleRender(false);
      });
      acts.appendChild(up); acts.appendChild(dn); acts.appendChild(del);
      body.appendChild(acts);
      card.appendChild(body);
    }
    smallList.appendChild(card);
  });
}

/* ---------------- panel ---------------- */
let panel=null,built=false,dropLabel=null,glyphBox=null,dropzone=null;
const glyphRegs=[];

function renderPalette(par){
  par.appendChild(el('div','sub','Hazır çiftler'));
  const pr=el('div','acts');
  PAIRS.forEach(p=>{
    const b=el('button','tog',p.name);
    b.type='button';
    b.style.background=p.bg; b.style.color=p.ink; b.style.borderColor=p.ink;
    b.addEventListener('click',()=>{
      st.bg=p.bg; st.ink=p.ink;
      st.smallBlocks.forEach(x=>{ x.color=p.ink; });
      renderSmallBlockCards();
      scheduleRender(false);
      App.toast('Palet: '+p.name);
    });
    pr.appendChild(b);
  });
  par.appendChild(pr);

  par.appendChild(el('div','sub','Mürekkep'));
  RAMPS.forEach(ramp=>{
    const row=el('div','mp-ramp');
    ramp.forEach(c=>{
      const b=el('button','mp-chip');
      b.type='button'; b.style.background=c; b.title=c;
      b.addEventListener('click',()=>{ st.ink=c; scheduleRender(false); });
      row.appendChild(b);
    });
    par.appendChild(row);
  });
  par.appendChild(el('div','sub','Zemin'));
  RAMPS.forEach(ramp=>{
    const row=el('div','mp-ramp');
    ramp.forEach(c=>{
      const b=el('button','mp-chip');
      b.type='button'; b.style.background=c; b.title=c;
      b.addEventListener('click',()=>{
        st.bg=c; st.bgTransparent=false;
        scheduleRender(false);
      });
      row.appendChild(b);
    });
    par.appendChild(row);
  });
}

function buildPanel(){
  const side=$('side'); if(!side)return;
  panel=el('div','mpanel mp-panel'); panel.id='mpPanel'; panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers); else side.appendChild(panel);

  /* ---- 01 yazı ---- */
  const s1=block(panel,'Yazı <small>gömülü sıvı ya da kendi yazı tipin</small>');
  segRow(s1,[{v:'builtin',t:'Sıvı'},{v:'upload',t:'Yükle'}],st.fontSource,v=>{
    st.fontSource=v; layoutCache={};
    updateFontSourceUI();
    scheduleRender(true);
  });

  dropzone=el('div','mp-drop');
  dropLabel=el('span',null,'Bir .ttf / .otf / .woff / .woff2 bırak, ya da tıkla');
  dropzone.appendChild(dropLabel);
  const fileInput=document.createElement('input');
  fileInput.type='file';
  fileInput.accept='.ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2';
  fileInput.style.display='none';
  dropzone.appendChild(fileInput);
  s1.appendChild(dropzone);
  dropzone.addEventListener('click',()=>fileInput.click());
  dropzone.addEventListener('dragover',e=>{
    e.preventDefault(); dropzone.classList.add('over');
  });
  dropzone.addEventListener('dragleave',()=>dropzone.classList.remove('over'));
  dropzone.addEventListener('drop',e=>{
    e.preventDefault(); dropzone.classList.remove('over');
    if(e.dataTransfer.files[0])loadFontFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change',e=>{
    if(e.target.files[0])loadFontFile(e.target.files[0]);
  });
  fileInput.addEventListener('click',e=>e.stopPropagation());
  s1.appendChild(el('p','note','Yüklediğin yazı tipi tarayıcıya kaydediliyor ve '+
    'maskeye basılıyor. Büyük başlık her hâlükârda çevrelenmiş halka olarak '+
    'çıkıyor, yani çıktı yine vektör.'));

  glyphBox=el('div');
  s1.appendChild(glyphBox);
  const gsel=el('div','ctl');
  gsel.appendChild(el('label',null,'Akış durumu'));
  const gs=document.createElement('select');
  gs.className='sel'; gs.id='mpGlyphPreset';
  Object.keys(GLYPH_PRESETS).concat(['custom']).forEach(k=>{
    const o=document.createElement('option');
    o.value=k; o.textContent=GLYPH_ADI[k];
    gs.appendChild(o);
  });
  gs.value=st.glyph.preset;
  gs.addEventListener('change',()=>{
    const p=GLYPH_PRESETS[gs.value];
    st.glyph.preset=gs.value;
    if(p){
      Object.keys(p).forEach(k=>{ st.glyph[k]=p[k]; });
      syncGlyphSliders();
    }
    builtinCache={}; layoutCache={};
    scheduleRender(true);
  });
  gsel.appendChild(gs);
  glyphBox.appendChild(gsel);
  const gf=[
    ['Ağırlık','mass',0.6,1.5,0.01,v=>v.toFixed(2)+'×'],
    ['Kaynaşma','melt',0,40,1,v=>Math.round(v)],
    ['Gerilim','tension',-12,8,0.5,v=>v.toFixed(1)],
    ['Titreme','wobble',0,8,0.1,v=>v.toFixed(1)]
  ];
  gf.forEach(f=>{
    const inp=sliderRow(glyphBox,f[0],f[2],f[3],f[4],st.glyph[f[1]],f[5],v=>{
      st.glyph[f[1]]=v; st.glyph.preset='custom';
      const s=$('mpGlyphPreset'); if(s)s.value='custom';
      builtinCache={}; layoutCache={};
      scheduleRender(true);
    });
    glyphRegs.push([inp,f[1],f[5]]);
  });
  glyphBox.appendChild(el('p','note','Gömülü harf gövdelerini yeniden '+
    'biçimlendiriyor. Tek tek glifleri düğüm düğüm yoğurmak için '+
    '<b>Eriyik</b> aracına geç.'));

  /* ---- 02 büyük başlık ---- */
  const s2=block(panel,'Büyük başlık');
  bigList=el('div','mp-cards');
  s2.appendChild(bigList);
  const addRow=el('button','tog','+ Satır');
  addRow.type='button';
  addRow.addEventListener('click',()=>{
    const r=makeRow({text:'YENİ SATIR',yp:Math.min(92,30+st.bigRows.length*14)});
    autoFitRowSize(r,0.7);
    st.bigRows.push(r);
    select('row',r.id);
    scheduleRender(true);
  });
  s2.appendChild(addRow);
  s2.appendChild(el('p','note','Kartı seçince ayarları açılıyor. Tuvalde '+
    'kutuyu sürükleyip taşı, köşelerden boyutlandır, üstteki tutamakla döndür '+
    '(Shift basılı: 15° adım). Ok tuşlarıyla ince ayar.'));

  /* ---- 03 küçük metin ---- */
  const s3=block(panel,'Küçük metin');
  smallList=el('div','mp-cards');
  s3.appendChild(smallList);
  const addBlk=el('button','tog','+ Metin');
  addBlk.type='button';
  addBlk.addEventListener('click',()=>{
    const b=makeBlock({color:st.ink,yp:Math.min(95,60+st.smallBlocks.length*8)});
    st.smallBlocks.push(b);
    select('block',b.id);
    scheduleRender(false);
  });
  s3.appendChild(addBlk);
  s3.appendChild(el('p','note','Mono yüzlerde, erimeye karışmadan üste net basılıyor.'));

  /* ---- 04 kaynaşma ---- */
  const s4=block(panel,'Kaynaşma <small>maskeyi eritip çevreleme</small>');
  sliderRow(s4,'Erime',0,40,1,st.melt,v=>Math.round(v),
    v=>{ st.melt=v; scheduleRender(true); });
  sliderRow(s4,'Gerilim',-30,30,1,st.tension,v=>Math.round(v),
    v=>{ st.tension=v; scheduleRender(true); });
  sliderRow(s4,'Titreme',0,10,0.1,st.wobble,v=>v.toFixed(1),
    v=>{ st.wobble=v; scheduleRender(true); });
  sliderRow(s4,'Tanecik',0.01,0.15,0.005,st.grain,v=>v.toFixed(3),
    v=>{ st.grain=v; scheduleRender(true); });
  sliderRow(s4,'Yumuşatma',0,4,1,st.smooth,v=>Math.round(v),
    v=>{ st.smooth=v; scheduleRender(true); });
  sliderRow(s4,'Çizgi kalınlığı',0.3,8,0.1,st.strokeWidth,v=>v.toFixed(1),
    v=>{ st.strokeWidth=v; scheduleRender(false); });
  const seedRow=el('div','acts');
  const stir=el('button','tog','Yeniden karıştır ↻');
  stir.type='button';
  const seedLab=el('span','note','#'+st.seed);
  stir.addEventListener('click',()=>{
    st.seed=Math.floor(Math.random()*100000);
    seedLab.textContent='#'+st.seed;
    layoutCache={};
    scheduleRender(true);
  });
  seedRow.appendChild(stir); seedRow.appendChild(seedLab);
  s4.appendChild(seedRow);
  s4.appendChild(el('p','note','<b>Erime</b> maskeyi bulanıklaştırıyor: '+
    'harfler bu adımda tek kütleye kaynaşıyor. <b>Gerilim</b> eşiği kaydırıp '+
    'kütleyi şişiriyor ya da inceltiyor.'));

  /* ---- 05 palet ---- */
  const s5=block(panel,'Palet');
  renderPalette(s5);
  const tr=el('div','acts');
  const trb=el('button','tog'+(st.bgTransparent?' on':''),'Saydam zemin');
  trb.type='button';
  trb.addEventListener('click',()=>{
    st.bgTransparent=!st.bgTransparent;
    trb.classList.toggle('on',st.bgTransparent);
    scheduleRender(false);
  });
  tr.appendChild(trb);
  s5.appendChild(tr);

  /* ---- 06 tuval ---- */
  const s6=block(panel,'Poster boyu');
  segRow(s6,Object.keys(SIZE_PRESETS).map(k=>({v:k,t:SIZE_ADI[k]})),
    st.canvasPreset,v=>{
      const p=SIZE_PRESETS[v];
      st.canvasPreset=v;
      if(p)applyCanvasSize(p[0],p[1]);
      zoomToFit();
    });
  const wh=el('div','ctl2');
  const wi=document.createElement('input');
  wi.type='number'; wi.className='num'; wi.min=200; wi.max=6000; wi.value=st.canvasW;
  const hi=document.createElement('input');
  hi.type='number'; hi.className='num'; hi.min=200; hi.max=6000; hi.value=st.canvasH;
  const apply=()=>{
    const w=Math.max(200,Math.min(6000,+wi.value||st.canvasW));
    const h=Math.max(200,Math.min(6000,+hi.value||st.canvasH));
    st.canvasPreset='custom';
    applyCanvasSize(w,h);
    zoomToFit();
  };
  wi.addEventListener('change',apply); hi.addEventListener('change',apply);
  wh.appendChild(el('label',null,'Genişlik')); wh.appendChild(wi);
  wh.appendChild(el('label',null,'Yükseklik')); wh.appendChild(hi);
  s6.appendChild(wh);
  s6.appendChild(el('p','note','Konumlar yüzde olarak saklanıyor, yani boyu '+
    'değiştirmek kompozisyonu dağıtmak yerine yeniden ölçekliyor.'));

  /* ---- 07 çıktı ---- */
  const s7=block(panel,'Çıktı');
  sliderRow(s7,'PNG ölçeği',1,4,0.5,st.exportScale,v=>v+'×',
    v=>{ st.exportScale=v; });
  s7.appendChild(el('p','note','SVG, büyük başlığı vektör yol olarak veriyor; '+
    'küçük metnin yüzü projeden base64 olarak gömülüyor, yani yüzü olmayan bir '+
    'makinede de aynı basılıyor.'));
  updateFontSourceUI();
}

function syncGlyphSliders(){
  glyphRegs.forEach(([inp,key])=>App.setRange(inp,st.glyph[key]));
}
function updateFontSourceUI(){
  const isUpload=st.fontSource==='upload';
  if(dropzone)dropzone.hidden=!isUpload;
  if(glyphBox)glyphBox.hidden=isUpload;
}
function applyCanvasSize(w,h){
  st.canvasW=w; st.canvasH=h;
  layoutCache={};
  const wi=panel&&panel.querySelectorAll('.num');
  if(wi&&wi.length===2){ wi[0].value=w; wi[1].value=h; }
  scheduleRender(true);
}

/* Yüklenen dosya: FontFace ile kaydet (bkz. başlıktaki sapma notu). */
let uploadSeq=0;
function loadFontFile(file){
  const fr=new FileReader();
  fr.onload=e=>{
    const fam='MoltenYuklenen'+(++uploadSeq);
    let face;
    try{ face=new FontFace(fam,e.target.result); }
    catch(err){ App.toast('Bu yazı tipi dosyası açılamadı',3200); return; }
    face.load().then(f=>{
      document.fonts.add(f);
      st.uploadedFamily=fam;
      st.uploadedFontName=file.name;
      st.fontSource='upload';
      layoutCache={};
      Object.keys(glyphHas).forEach(k=>delete glyphHas[k]);
      if(dropLabel)dropLabel.textContent='Yüklendi: '+file.name+' — değiştirmek için tıkla';
      if(dropzone)dropzone.classList.add('has-font');
      updateFontSourceUI();
      App.toast('Yazı tipi yüklendi: '+file.name);
      scheduleRender(true);
    }).catch(err=>{
      console.error(err);
      App.toast('Bu yazı tipi dosyası ayrıştırılamadı',3200);
    });
  };
  fr.onerror=()=>App.toast('Dosya okunamadı',3200);
  fr.readAsArrayBuffer(file);
}

/* ---------------- tuval (pane) ---------------- */
function buildPane(){
  const stage=$('stage'); if(!stage)return;
  const pane=el('div','mp-pane'); pane.id='mpPane'; pane.hidden=true;
  pane.innerHTML=
    '<div class="mp-wrap">'+
      '<div class="mp-top">'+
        '<span class="mp-meta" id="mpMeta"></span>'+
        '<span class="mp-spacer"></span>'+
        '<label class="mp-zoomlab">Yakınlaştır <span class="val"></span></label>'+
        '<input type="range" id="mpZoom" class="range mp-zoom" min="5" max="200" step="1">'+
        '<button class="mp-mini" id="mpFit" type="button">Sığdır</button>'+
      '</div>'+
      '<div class="mp-scroll" id="mpScroll">'+
        '<div class="mp-holder" id="mpHolder">'+
          '<canvas id="mpPoster" role="img" aria-label="Sıvı poster"></canvas>'+
          '<canvas id="mpOverlay" class="mp-ov"></canvas>'+
        '</div>'+
        '<div class="mp-loading" id="mpLoading">eriyor…</div>'+
      '</div>'+
      '<p class="mp-hint">Tuvalde kutuyu sürükle · köşelerden boyutlandır · '+
        'üstteki tutamakla döndür (Shift: 15°) · boşluğu sürükleyip kaydır · '+
        'Ctrl+tekerlek yakınlaştırır · ok tuşlarıyla ince ayar</p>'+
      '<div class="mp-acts">'+
        '<button class="mp-big" id="mpPng" type="button">PNG indir</button>'+
        '<button class="mp-big" id="mpSvg" type="button">SVG indir</button>'+
        '<button class="mp-big" id="mpLayer" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);

  const zr=$('mpZoom');
  zr.value=Math.round(st.zoom*100);
  App.bindRange(zr,v=>Math.round(v)+'%');
  zr.addEventListener('input',()=>setZoom(parseFloat(zr.value)/100));
  $('mpFit').addEventListener('click',zoomToFit);
  $('mpPng').addEventListener('click',exportPNG);
  $('mpSvg').addEventListener('click',exportSVG);
  $('mpLayer').addEventListener('click',toLayer);
  initCanvasInteraction();
}

/* ---------------- kurulum ---------------- */
function build(){
  if(built)return;
  built=true;
  buildPane();
  buildPanel();
  renderBigRowCards();
  renderSmallBlockCards();
  /* mono yüzler yüklenmeden ölçmek yanlış genişlik veriyor */
  const need=st.smallBlocks.map(b=>blockFontStr(b));
  if(document.fonts&&document.fonts.load){
    Promise.all(need.map(f=>document.fonts.load(f).catch(()=>null)))
      .then(()=>{ scheduleRender(true); zoomToFit(); });
  }else{ scheduleRender(true); zoomToFit(); }
}

function sync(tool){
  if(!built){
    if(tool!=='moltenposter')return;
    build();
  }
  const on=tool==='moltenposter';
  const pane=$('mpPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    scheduleRender(true);
    zoomToFit();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
  }
}

window.MoltenPoster={sync,
  get state(){return st;},
  /* testler için */
  _build:build,_layouts:buildRowLayouts,_rowLayout:rowLayout,
  _contour:computeContour,_paint:paint,_fast:paintFast,
  _edt2d:edt2d,_edt1d:edt1d,_sd:signedDistance,_offset:makeOffsetField,
  _levels:effectLevels,_depth:effectDepth,_bounds:rowBounds,
  _raster:rasterizeRow,_corners:rowCorners,_aabb:cornersAABB,
  _inRow:pointInRow,_gizmo:rowGizmo,_hit:hitTest,_pockets:splitPockets,
  _ribbon:makeRibbon,_geom:{builtinRowGeom,builtinInkGeom,geomBBox,shearGeom},
  _blockLayout:blockLayout,_render:renderToCanvas,_d:ringsToPathD,
  _fit:autoFitRowSize,_zoom:setZoom,_select:select,
  _makeRow:makeRow,_makeBlock:makeBlock,
  _set:o=>{Object.assign(st,o);builtinCache={};layoutCache={};
           renderBigRowCards();renderSmallBlockCards();},
  _reset:()=>{
    /* Tam sıfırlama: satır kimlikleri tohumu etkiliyor (seedBase'de
       row.id var), o yüzden uid de geri alınıyor. */
    uid=0;
    Object.assign(st,{
      fontSource:'builtin',uploadedFamily:'',uploadedFontName:'',
      glyph:{preset:'liquid',mass:1.00,melt:15,tension:-4,wobble:0,grain:0.045,smooth:2},
      bigRows:[makeRow({text:'TEMPO'})],
      smallBlocks:[makeBlock({text:'TEMPO KULÜP / 00:00\n012KM GECE TURU',
        align:'right',xp:94,yp:7})],
      seed:5,melt:8,tension:2,wobble:1.6,grain:0.055,smooth:2,strokeWidth:1.5,
      canvasPreset:'portrait',canvasW:1000,canvasH:1333,
      ink:'#141414',bg:'#f5f2ec',bgTransparent:false,
      zoom:0.5,selected:null,exportScale:2
    });
    builtinCache={}; layoutCache={}; cachedContour=null;
    Object.keys(glyphHas).forEach(k=>delete glyphHas[k]);
    renderBigRowCards(); renderSmallBlockCards();
  },
  _consts:{GH,GW,SIDE,SPACE,EDT_INF,HANDLE_R,ROTATE_ARM},
  _presets:GLYPH_PRESETS,_sizes:SIZE_PRESETS,_ramps:RAMPS,_pairs:PAIRS,
  _fonts:MONO_FONTS};
})();
