/* POSTER — mozaik: yazıyı ya da bir logoyu karo karo döşenmiş bir panoya çevirir.
   Yazı önce görünmez bir tuvale kırmızı/yeşil/mavi maske olarak çizilir, sonra
   karo ızgarası o maskeyi piksel piksel yoklar: kırmızı gördüğü yere yüz rengini,
   yeşile gölgeyi, maviye parlaklığı koyar. 3B blok görünümü bu üç maskeden geliyor.
   Üstte ve altta istenirse süslü bir bordür bandı var (altı desen).

   Dışarıdan birebir taşınan bir araç (kaynak kullanıcının kendi deposu, marfo).
   Özgün kaynak `tools/marfo/tessera/`, söküm ve doğrulama `tools/marfo/tessera/ANALIZ.md`.

   Motor özgün kaynaktan harfi harfine aynı: hexToHsl / getVariantColor / noise,
   beş bordür deseni, Vietnam motifleri (hem tuval hem SVG), karo biçimleri,
   render ve SVG üreteci — aynı girdi aynı pikseli veriyor. Değişen yalnız kabuk:
   değerler DOM'dan değil `st`'den okunuyor, arayüz POSTER'ın sağ paneli ve Türkçe,
   çıktıya "katmana ekle" eklendi. Özgünün kenar çubuğu, akordeonu ve bildirim
   balonu alınmadı (POSTER'ın kendi paneli ve App.toast'ı var).

   Kendi çalışma alanı olan bir araç (bkz. js/stone.js, js/cut.js): POSTER'ın rayı
   ve katman paneli bu alanda susar, belgeye kendiliğinden dokunmaz.

   Yazı tipleri: özgün altı yüzü Google'dan çekiyordu, biz projeden sunuyoruz —
   css/tesserafonts.css (üretilen: tools/get-tesserafonts.py). Yüz gelmezse
   tarayıcı sessizce yedeğe düşüyor ve bütün pikseller kayıyor, o yüzden şart.

   Ad çakışması yok: $, el, st, render burada yereldir. */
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

/* Yazı tipi değerleri. Altı Google yüzü kendi ad alanında ("… Mozaik"):
   POSTER'ın tipografi aracı "Playfair Display"ı 400/800 ağırlıkla zaten
   tanıtıyor, motor 900 isteyince ortak adla 800'e düşülüyordu ve çıktı özgünden
   ayrılıyordu. Ek yalnız içeride; çıktıda yazı yok, her şey karo. Arial ve
   Times New Roman sistem yüzü, olduğu gibi bırakıldı.
   @font-face'ler: css/tesserafonts.css (tools/get-tesserafonts.py üretiyor). */
const FONTS=[
  {v:'Arial, sans-serif',t:'Arial (kalın sans)'},
  {v:"'Times New Roman', serif",t:'Times New Roman (klasik serif)'},
  {v:"'Cinzel Mozaik', serif",t:'Cinzel (Roma serifi)'},
  {v:"'Shrikhand Mozaik', display",t:'Shrikhand (retro kalın)'},
  {v:"'Space Mono Mozaik', monospace",t:'Space Mono (teknik)'},
  {v:"'Montserrat Mozaik', sans-serif",t:'Montserrat (modern grotesk)'},
  {v:"'Playfair Display Mozaik', serif",t:'Playfair Display (zarif serif)'},
  {v:"'Outfit Mozaik', sans-serif",t:'Outfit (geometrik)'}
];
const STYLES=[
  {v:'square',t:'No. 1 — Düz kareler'},
  {v:'beveled',t:'No. 2 — 3B pahlı bloklar'},
  {v:'circle',t:'No. 3 — Seramik daireler'},
  {v:'hexagon',t:'No. 4 — Altıgen döşeme'},
  {v:'triangle',t:'No. 5 — Dönüşümlü üçgenler'},
  {v:'diamond',t:'No. 6 — Eşkenar dörtgen'}
];
const BORDERS=[
  {v:'none',t:'Bordür yok'},
  {v:'subway',t:'NYC metro mozaiği'},
  {v:'greek',t:'Yunan bordürü (meander)'},
  {v:'artdeco',t:'Art Deco geometrik'},
  {v:'victorian',t:'Viktorya süslemesi'},
  {v:'vietnamese',t:'Vietnam karosu'}
];
/* özgün paletler: renkler birebir, adlar Türkçeleştirildi */
const PRESETS=[
  {name:'Kobalt klasik',    bg:'#ecece6',tileBg:'#cccabf',face:'#1e3d6b',shadow:'#7ba2cc',highlight:'#edd5b2'},
  {name:'Art Deco lacivert',bg:'#e5dec9',tileBg:'#ccc2ad',face:'#162a45',shadow:'#c98f3c',highlight:'#faebcf'},
  {name:'Viktorya adaçayı', bg:'#ece7db',tileBg:'#d0c6b3',face:'#3b5842',shadow:'#b2624f',highlight:'#ebd4b0'},
  {name:'Toskana ocağı',    bg:'#ece3d3',tileBg:'#cca896',face:'#872b22',shadow:'#4d3936',highlight:'#dec08f'},
  {name:'Elli yıllar zeytin',bg:'#e4ded2',tileBg:'#cdbfac',face:'#4f5d2f',shadow:'#8b5a2b',highlight:'#ebd09f'},
  {name:'Retro flamingo',   bg:'#ebdcd3',tileBg:'#cca99c',face:'#d46a78',shadow:'#405d6b',highlight:'#fcedc0'},
  {name:'Saygon laciverti', bg:'#e8e0d5',tileBg:'#c5bfb0',face:'#1e3a5f',shadow:'#7faabf',highlight:'#d4b48c'},
  {name:'Hoi An kiremidi',  bg:'#f0e5d8',tileBg:'#d4a88a',face:'#b85230',shadow:'#5a8a6a',highlight:'#f0d090'},
  {name:'Çinhindi altını',  bg:'#e8dcc5',tileBg:'#c0a870',face:'#1a2d4a',shadow:'#c08828',highlight:'#f0e0a8'},
  {name:'Da Lat mercanı',   bg:'#f5e5e0',tileBg:'#d4a09a',face:'#c03858',shadow:'#e87050',highlight:'#fce4b0'},
  {name:'Hanoi gülü',       bg:'#dde8f0',tileBg:'#a8c5d8',face:'#185878',shadow:'#c8a030',highlight:'#e8f2f8'},
  {name:'Mekong barok',     bg:'#ede8d5',tileBg:'#c5b082',face:'#4a2808',shadow:'#3a8880',highlight:'#e8d0a0'}
];
/* özgünün gömülü örnek logosu — birebir */
const DEFAULT_LOGO=
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">\n'+
'  <path d="M50,5 L95,50 L50,95 L5,50 Z" fill="#000" />\n'+
'  <path d="M50,22 L78,50 L50,78 L22,50 Z" fill="#fff" />\n'+
'  <circle cx="50" cy="50" r="10" fill="#000" />\n'+
'</svg>';

/* ---------------- durum ---------------- */
/* özgün denetimlerin başlangıç değerleriyle birebir aynı */
const st={
  content:'text',
  text:'AMERICAN\nENCAUSTIC\nTILING CO.',
  font:'Arial, sans-serif',
  fontScale:100, spacing:0, rotation:0, show:true, logoScale:100,
  w:900, h:350, autoH:true, hMax:1500,
  border:'none', band:'#e3dbca', line:'#487868', accent:'#e3dbca',
  style:'beveled', tile:12, grout:1.2, bevel:1.5,
  bg:'#ffffff', groutColor:'#e8e8e8',
  face:'#5b7d62', shadow:'#c46a58', highlight:'#5b7d62',
  variance:0, noise:false, shading:false,
  scale:4
};

let cv=null,ctx=null;                 /* görünen tuval */
let hid=null,hctx=null;               /* maske tuvali (yazı/logo kırmızı-yeşil-mavi) */
let panel=null,board=null,resOut=null,msOut=null;
let built=false;
let logo=null,maskR=null,maskG=null,maskB=null;
let tx=0,ty=0;                        /* içeriğin tuval üstünde kaydırılmış yeri */
let dragging=false,dx0=0,dy0=0,tx0=0,ty0=0;
const redraw=[];                      /* seçili/gizli durumu tazeleyen parçalar */

/* ---------------- motor (özgün kaynaktan birebir) ---------------- */

function hexToHsl(hex){
  let r=parseInt(hex.slice(1,3),16)/255;
  let g=parseInt(hex.slice(3,5),16)/255;
  let b=parseInt(hex.slice(5,7),16)/255;
  let max=Math.max(r,g,b),min=Math.min(r,g,b);
  let h,s,l=(max+min)/2;
  if(max===min){h=s=0;}
  else{
    let d=max-min;
    s=l>0.5?d/(2-max-min):d/(max+min);
    switch(max){
      case r:h=(g-b)/d+(g<b?6:0);break;
      case g:h=(b-r)/d+2;break;
      case b:h=(r-g)/d+4;break;
    }
    h/=6;
  }
  return {h:h*360,s:s*100,l:l*100};
}
/* karo karo hafif renk kayması — "organik" doku. Math.random kullanıyor,
   yani varyans>0 iken aynı girdi aynı pikseli VERMEZ (test notuna bak). */
function getVariantColor(hex,variancePercent){
  if(variancePercent===0)return hex;
  const hsl=hexToHsl(hex);
  const hVar=(Math.random()-0.5)*(variancePercent*1.5);
  const sVar=(Math.random()-0.5)*(variancePercent*2.0);
  const lVar=(Math.random()-0.5)*(variancePercent*2.0);
  let h=Math.max(0,Math.min(360,hsl.h+hVar));
  let s=Math.max(0,Math.min(100,hsl.s+sVar));
  let l=Math.max(0,Math.min(100,hsl.l+lVar));
  return 'hsl('+h.toFixed(1)+', '+s.toFixed(1)+'%, '+l.toFixed(1)+'%)';
}
/* derz zemini için kum tanesi gürültüsü (128×128 tekrar eden desen) */
function createNoisePattern(colorHex){
  const n=document.createElement('canvas');
  n.width=128;n.height=128;
  const nc=n.getContext('2d');
  nc.fillStyle=colorHex;nc.fillRect(0,0,128,128);
  const img=nc.getImageData(0,0,128,128),d=img.data;
  for(let i=0;i<d.length;i+=4){
    const noise=(Math.random()-0.5)*12;
    d[i]=Math.max(0,Math.min(255,d[i]+noise));
    d[i+1]=Math.max(0,Math.min(255,d[i+1]+noise));
    d[i+2]=Math.max(0,Math.min(255,d[i+2]+noise));
  }
  nc.putImageData(img,0,0);
  return ctx.createPattern(n,'repeat');
}
/* logoyu tek renge boyayıp maske yapar (yazının RGB maskesinin karşılığı) */
function createColorMask(img,color){
  const m=document.createElement('canvas');
  m.width=img.width;m.height=img.height;
  const mc=m.getContext('2d');
  mc.drawImage(img,0,0);
  mc.globalCompositeOperation='source-in';
  mc.fillStyle=color;
  mc.fillRect(0,0,m.width,m.height);
  return m;
}
function createLogoMasks(img){
  maskR=createColorMask(img,'rgb(255, 0, 0)');
  maskG=createColorMask(img,'rgb(0, 255, 0)');
  maskB=createColorMask(img,'rgb(0, 0, 255)');
}

/* bordür karosunun kendi içinde hafif tonu — konuma bağlı, rastgele değil */
function getBorderVariant(x,y,tileSize){
  const col=Math.floor(x/tileSize);
  const row=Math.floor(y/tileSize);
  const hash=Math.abs(Math.sin(col*12.9898+row*78.233)*43758.5453)%1;
  const hsl=hexToHsl(st.line);
  let hShift=0,lShift=0;
  if(hash<0.35){hShift=-4;lShift=-5;}
  else if(hash<0.7){hShift=4;lShift=5;}
  let h=Math.max(0,Math.min(360,hsl.h+hShift));
  let s=Math.max(0,Math.min(100,hsl.s));
  let l=Math.max(0,Math.min(100,hsl.l+lShift));
  return 'hsl('+h.toFixed(1)+', '+s.toFixed(1)+'%, '+l.toFixed(1)+'%)';
}
/* metro deseninin iki yanındaki çan süsü — 5×6 hücrelik elle yazılmış motif */
function getBellOrnamentColor(relX,relY){
  const gold='#cca05a',green='#1a3b2b',cream=st.accent;
  if(relY===0||relY===5)return cream;
  if(relY===1)return relX===2?green:cream;
  if(relY===2){if(relX===2)return gold;if(relX===1||relX===3)return green;return cream;}
  if(relY===3){if(relX>=1&&relX<=3)return gold;if(relX===0||relX===4)return green;return cream;}
  if(relY===4){if(relX===2)return gold;if(relX===1||relX===3)return green;return cream;}
  return cream;
}
/* maskeden renk oku: kırmızı=yüz, yeşil=gölge, mavi=parlaklık */
function sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc){
  const sx=Math.max(0,Math.min(cw-1,Math.floor(x)));
  const sy=Math.max(0,Math.min(ch-1,Math.floor(y)));
  const idx=(sy*cw+sx)*4;
  const r=data[idx],g=data[idx+1],b=data[idx+2],a=data[idx+3];
  if(a>50){
    if(is3D){
      if(r>g&&r>b)return fc;
      if(g>r&&g>b)return sc;
      if(b>r&&b>g)return hc;
      return fc;
    }
    return fc;
  }
  return null;
}

/* --- desen 1: NYC metro mozaiği --- */
function getSubwayTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  const bandC=st.band,accentC=st.accent;
  if(y>=tbYs&&y<tbYe){
    const col=Math.floor(x/ts),totalCols=Math.floor(cw/ts);
    const sp=Math.max(3,Math.min(6,Math.floor(totalCols*0.06)));
    if(col<sp){if(col===sp-1)return '#1a3b2b';return getBellOrnamentColor(col%5,Math.floor((y-tbYs)/ts)%6);}
    const cfr=totalCols-1-col;
    if(cfr<sp){if(cfr===sp-1)return '#1a3b2b';return getBellOrnamentColor(cfr%5,Math.floor((y-tbYs)/ts)%6);}
    const tc=sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc);
    return tc!==null?tc:bandC;
  }
  if(y>=topYs&&y<tbYs){
    const row=Math.floor((y-topYs)/ts),ar=Math.max(1,Math.floor(bRows*0.2));
    if(row<ar||row>=bRows-ar)return getBorderVariant(x,y,ts);
    const vf=Math.max(ts*10,cw/5),ph=(x%vf)/vf;
    const vcr=topYs+ts*(ar+(bRows-ar*2)/2);
    const va=ts*Math.max(1,(bRows-ar*2)*0.2);
    const vy=vcr+Math.sin(ph*Math.PI*2)*va;
    if(Math.abs(y-vy)<ts*0.6)return accentC;
    const l1cx=vf*0.25,l1cy=vcr+va-ts,l2cx=vf*0.75,l2cy=vcr-va+ts;
    const dx1=(x%vf)-l1cx,dy1=y-l1cy,dx2=(x%vf)-l2cx,dy2=y-l2cy;
    if((dx1*dx1)/(ts*ts*2.5)+(dy1*dy1)/(ts*ts*0.8)<1||(dx2*dx2)/(ts*ts*2.5)+(dy2*dy2)/(ts*ts*0.8)<1)return accentC;
    return '#1a3b2b';
  }
  if(y>=tbYe&&y<botYe){
    const row=Math.floor((y-tbYe)/ts),cr=Math.max(1,Math.floor(bRows*0.2)),ar=Math.max(1,Math.floor(bRows*0.2));
    if(row<cr){const col=Math.floor(x/ts);return (col+row)%2===0?'#1a3b2b':accentC;}
    if(row>=bRows-ar)return getBorderVariant(x,y,ts);
    const col=Math.floor(x/ts),pr=Math.max(6,Math.floor(cw/ts/8));
    const rc=col%pr,rr=row-cr,pir=bRows-cr-ar;
    if(rc===0)return '#1a3b2b';
    if(Math.abs(rc-pr/2)+Math.abs(rr-pir/2)<=Math.min(pr,pir)/2.5)return '#cca05a';
    return accentC;
  }
  return bg;
}

/* --- desen 2: Yunan bordürü (meander) --- */
function getGreekKeyTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  const borderC=st.line,accentC=st.accent,bandC=st.band;
  if(y>=tbYs&&y<tbYe){
    const tc=sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc);
    return tc!==null?tc:bandC;
  }
  if((y>=topYs&&y<tbYs)||(y>=tbYe&&y<botYe)){
    const bs=y<tbYs?topYs:tbYe;
    const row=Math.floor((y-bs)/ts),col=Math.floor(x/ts);
    if(row===0||row===bRows-1)return borderC;
    const kw=Math.max(6,Math.min(12,Math.floor(cw/ts/8)));
    const innerR=bRows-2;
    const rc=((col%kw)+kw)%kw,rr=row-1;
    const hH=Math.floor(innerR/2);
    if(rr===0||rr===innerR-1)return borderC;
    if(rc===0)return borderC;
    if(rc===kw-1&&rr<=hH)return borderC;
    if(rc===1&&rr>hH)return borderC;
    if(rr===hH&&rc>=1&&rc<kw-1)return borderC;
    if(rr===1&&rc<=Math.floor(kw*0.6))return borderC;
    if(rr===innerR-2&&rc>=Math.floor(kw*0.4))return borderC;
    return accentC;
  }
  return bg;
}

/* --- desen 3: Art Deco geometrik --- */
function getArtDecoTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  const borderC=st.line,accentC=st.accent,bandC=st.band;
  if(y>=tbYs&&y<tbYe){
    const col=Math.floor(x/ts),totalCols=Math.floor(cw/ts);
    const sw=Math.max(2,Math.floor(totalCols*0.03));
    if(col<sw||(totalCols-1-col)<sw)return col%2===0?borderC:'#cca05a';
    const tc=sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc);
    return tc!==null?tc:bandC;
  }
  if(y>=topYs&&y<tbYs){
    const row=Math.floor((y-topYs)/ts);
    if(row===0||row===bRows-1)return borderC;
    const fw=Math.max(ts*8,cw/6);
    const fcx=Math.floor(x/fw)*fw+fw/2;
    const dx=x-fcx,dy=y-tbYs;
    const dist=Math.sqrt(dx*dx+dy*dy);
    const angle=Math.atan2(dx,-dy);
    const rw=ts*2;
    const ri=Math.floor(dist/rw),ra=Math.PI/8;
    const rai=Math.floor((angle+Math.PI)/ra);
    if((ri%2===0&&rai%2===0)||(ri%2===1&&rai%2===1))return borderC;
    return accentC;
  }
  if(y>=tbYe&&y<botYe){
    const row=Math.floor((y-tbYe)/ts);
    if(row===0||row===bRows-1)return borderC;
    const chW=Math.max(ts*6,cw/8);
    const rx=((x%chW)+chW)%chW,ry=y-tbYe;
    const chH=(bRows-2)*ts;
    const nx=Math.abs(rx-chW/2)/(chW/2),ny=ry/chH;
    const cd=Math.abs(nx-ny),sw=0.2;
    if(Math.floor(cd/sw)%2===0)return borderC;
    return accentC;
  }
  return bg;
}

/* --- desen 4: Viktorya süslemesi --- */
function getVictorianTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  const borderC=st.line,accentC=st.accent,bandC=st.band;
  if(y>=tbYs&&y<tbYe){
    const col=Math.floor(x/ts),totalCols=Math.floor(cw/ts);
    const rw=Math.max(2,Math.floor(totalCols*0.04));
    if(col<rw||(totalCols-1-col)<rw){
      const rowB=Math.floor((y-tbYs)/ts);
      const rc=col<rw?col:(totalCols-1-col);
      if((rc+rowB)%3===0)return '#cca05a';
      if((rc+rowB)%3===1)return borderC;
      return accentC;
    }
    const tc=sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc);
    return tc!==null?tc:bandC;
  }
  if(y>=topYs&&y<tbYs){
    const row=Math.floor((y-topYs)/ts);
    if(row===0||row===bRows-1)return borderC;
    if(row===1||row===bRows-2)return getBorderVariant(x,y,ts);
    const ms=Math.max(ts*8,cw/6);
    const mcx=Math.floor(x/ms)*ms+ms/2;
    const mcy=topYs+(bRows*ts)/2;
    const dx=x-mcx,dy=y-mcy;
    const dist=Math.sqrt(dx*dx+dy*dy);
    const mr=Math.min(ms*0.35,(bRows-4)*ts*0.45);
    if(dist<mr*0.4)return '#cca05a';
    if(dist<mr*0.6)return borderC;
    if(dist<mr*0.8)return accentC;
    if(dist<mr)return borderC;
    const ds=ts*3,dotX=x%ds,dotY=(y-topYs)%ds;
    if(Math.sqrt(Math.pow(dotX-ds/2,2)+Math.pow(dotY-ds/2,2))<ts*0.4)return borderC;
    return accentC;
  }
  if(y>=tbYe&&y<botYe){
    const row=Math.floor((y-tbYe)/ts);
    if(row===0||row===bRows-1)return borderC;
    if(row===1||row===bRows-2)return getBorderVariant(x,y,ts);
    const sw=Math.max(ts*6,cw/10);
    const scx=Math.floor(x/sw)*sw+sw/2;
    const scy=tbYe+ts*2;
    const dx=x-scx,dy=y-scy;
    const dist=Math.sqrt(dx*dx+dy*dy);
    const sr=sw*0.45;
    if(dist>sr-ts&&dist<sr)return borderC;
    if(dist>sr-ts*2&&dist<sr-ts)return '#cca05a';
    return accentC;
  }
  return bg;
}

/* --- desen 5: Vietnam karosu ---
   Bordür bandı düz renk boyanır, motifler sonra üstüne çizilir. */
function getVietnameseTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  const bandC=st.band;
  if(y>=tbYs&&y<tbYe){
    const tc=sampleTextColor(data,x,y,cw,ch,is3D,fc,sc,hc);
    return tc!==null?tc:bandC;
  }
  return bandC;
}

/* Vietnam karosu: altı motif, mod 6 ile dönüyor. Özgün çizimle birebir. */
function drawVietnameseMotif(tc,tx0_,ty0_,cs,motifIdx,bgC,priC,secC,accC){
  const cmx=tx0_+cs/2,cmy=ty0_+cs/2;
  const r=cs*0.46;
  const lw=Math.max(1,cs*0.042);

  tc.save();
  tc.beginPath();
  tc.rect(tx0_,ty0_,cs,cs);
  tc.clip();

  /* hücre zemini: küçük karo ızgarasını kapatıp temiz alan bırakıyor */
  tc.fillStyle=secC;
  tc.fillRect(tx0_,ty0_,cs,cs);

  /* hücrenin çevresindeki ince çerçeve */
  tc.strokeStyle=priC;
  tc.lineWidth=Math.max(1,lw*0.7);
  tc.strokeRect(tx0_+lw,ty0_+lw,cs-lw*2,cs-lw*2);

  switch(motifIdx%6){
    /* 0 — pusula gülü */
    case 0:{
      tc.strokeStyle=priC;tc.lineWidth=lw;
      tc.beginPath();tc.arc(cmx,cmy,r*0.90,0,Math.PI*2);tc.stroke();
      tc.beginPath();tc.arc(cmx,cmy,r*0.66,0,Math.PI*2);tc.stroke();
      tc.fillStyle=priC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        tc.save();
        tc.translate(cmx+Math.cos(a)*r*0.33,cmy+Math.sin(a)*r*0.33);
        tc.rotate(a+Math.PI/2);
        tc.beginPath();
        tc.ellipse(0,0,r*0.16,r*0.28,0,0,Math.PI*2);
        tc.fill();
        tc.restore();
      }
      tc.fillStyle=accC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/4;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.62,cmy+Math.sin(a)*r*0.62,r*0.12,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=priC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.18,0,Math.PI*2);tc.fill();
      tc.fillStyle=secC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.09,0,Math.PI*2);tc.fill();
      break;
    }
    /* 1 — barok haç */
    case 1:{
      tc.fillStyle=accC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.72,cmy+Math.sin(a)*r*0.72,r*0.28,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=priC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        tc.save();
        tc.translate(cmx,cmy);
        tc.rotate(a);
        tc.beginPath();
        tc.rect(-lw*1.8,0,lw*3.6,r*0.68);
        tc.fill();
        tc.beginPath();tc.arc(0,r*0.72,r*0.13,0,Math.PI*2);tc.fill();
        tc.beginPath();tc.arc(-r*0.15,r*0.64,r*0.09,0,Math.PI*2);tc.fill();
        tc.beginPath();tc.arc(r*0.15,r*0.64,r*0.09,0,Math.PI*2);tc.fill();
        tc.restore();
      }
      tc.fillStyle=accC;
      tc.beginPath();
      for(let i=0;i<12;i++){
        const a=(Math.PI/6)*i;
        const rr=i%2===0?r*0.22:r*0.11;
        const px=cmx+Math.cos(a)*rr,py=cmy+Math.sin(a)*rr;
        i===0?tc.moveTo(px,py):tc.lineTo(px,py);
      }
      tc.closePath();tc.fill();
      tc.fillStyle=bgC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.08,0,Math.PI*2);tc.fill();
      break;
    }
    /* 2 — yonca yayları */
    case 2:{
      tc.fillStyle=priC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.38,cmy+Math.sin(a)*r*0.38,r*0.40,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=secC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.28,0,Math.PI*2);tc.fill();
      tc.fillStyle=accC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        tc.save();
        tc.translate(cmx+Math.cos(a)*r*0.76,cmy+Math.sin(a)*r*0.76);
        tc.rotate(a+Math.PI/4);
        tc.beginPath();
        tc.moveTo(0,-r*0.20);
        tc.lineTo(r*0.11,0);
        tc.lineTo(0,r*0.20);
        tc.lineTo(-r*0.11,0);
        tc.closePath();
        tc.fill();
        tc.restore();
      }
      tc.fillStyle=accC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.14,0,Math.PI*2);tc.fill();
      break;
    }
    /* 3 — zambak dörtlemesi */
    case 3:{
      tc.fillStyle=accC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.82,cmy+Math.sin(a)*r*0.82,r*0.13,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=priC;
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        tc.save();
        tc.translate(cmx,cmy);
        tc.rotate(a);
        tc.beginPath();tc.ellipse(0,-r*0.54,r*0.16,r*0.24,0,0,Math.PI*2);tc.fill();
        tc.beginPath();tc.ellipse(-r*0.18,-r*0.37,r*0.13,r*0.15,-0.38,0,Math.PI*2);tc.fill();
        tc.beginPath();tc.ellipse(r*0.18,-r*0.37,r*0.13,r*0.15,0.38,0,Math.PI*2);tc.fill();
        tc.beginPath();tc.rect(-lw*1.1,-r*0.28,lw*2.2,r*0.28);tc.fill();
        tc.restore();
      }
      tc.fillStyle=accC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.25,0,Math.PI*2);tc.fill();
      tc.fillStyle=priC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.15,0,Math.PI*2);tc.fill();
      break;
    }
    /* 4 — yıldız gülü */
    case 4:{
      tc.strokeStyle=priC;tc.lineWidth=lw*0.85;
      tc.beginPath();tc.arc(cmx,cmy,r*0.88,0,Math.PI*2);tc.stroke();
      tc.fillStyle=priC;
      tc.beginPath();
      for(let i=0;i<16;i++){
        const a=(Math.PI/8)*i-Math.PI/2;
        const rr=i%2===0?r*0.76:r*0.36;
        const px=cmx+Math.cos(a)*rr,py=cmy+Math.sin(a)*rr;
        i===0?tc.moveTo(px,py):tc.lineTo(px,py);
      }
      tc.closePath();tc.fill();
      tc.fillStyle=bgC;
      for(let i=0;i<8;i++){
        const a=(Math.PI/4)*i;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.56,cmy+Math.sin(a)*r*0.56,r*0.075,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=accC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.23,0,Math.PI*2);tc.fill();
      tc.fillStyle=secC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.13,0,Math.PI*2);tc.fill();
      break;
    }
    /* 5 — güneş madalyonu */
    case 5:{
      tc.fillStyle=priC;
      for(let i=0;i<12;i++){
        const a=(Math.PI/6)*i;
        tc.save();
        tc.translate(cmx,cmy);
        tc.rotate(a);
        tc.beginPath();
        tc.ellipse(0,-r*0.60,r*0.11,r*0.27,0,0,Math.PI*2);
        tc.fill();
        tc.restore();
      }
      tc.fillStyle=secC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.38,0,Math.PI*2);tc.fill();
      tc.strokeStyle=priC;tc.lineWidth=lw*1.3;
      tc.beginPath();tc.arc(cmx,cmy,r*0.38,0,Math.PI*2);tc.stroke();
      tc.fillStyle=accC;
      for(let i=0;i<8;i++){
        const a=(Math.PI/4)*i;
        tc.beginPath();
        tc.arc(cmx+Math.cos(a)*r*0.52,cmy+Math.sin(a)*r*0.52,r*0.07,0,Math.PI*2);
        tc.fill();
      }
      tc.fillStyle=priC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.26,0,Math.PI*2);tc.fill();
      tc.fillStyle=accC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.15,0,Math.PI*2);tc.fill();
      tc.fillStyle=secC;
      tc.beginPath();tc.arc(cmx,cmy,r*0.07,0,Math.PI*2);tc.fill();
      break;
    }
  }
  tc.restore();
}

/* Vietnam motiflerini üst ve alt banda döşer (ızgara boyandıktan sonra çağrılır) */
function renderVietnameseBands(target,topYStart,tbYStart,tbYEnd,botYEnd,cw,bandH){
  if(bandH<12)return;                 /* bir şey çizmeye yetmeyecek kadar ince */
  const cs=bandH;                     /* her motif bandın boyu kadar kare */
  const priC=st.line,secC=st.band,accC=st.accent,bgC=st.bg;
  const bands=[{y:topYStart,label:0},{y:tbYEnd,label:3}];
  for(let bi=0;bi<bands.length;bi++){
    const by=bands[bi].y,label=bands[bi].label;
    for(let x=0;x<cw;x+=cs){
      const availW=cw-x;
      if(availW<cs*0.2)continue;      /* kıl payı kalan şeridi atla */
      const motifIdx=Math.floor(x/cs)+label;
      drawVietnameseMotif(target,x,by,Math.min(cs,availW),motifIdx,bgC,priC,secC,accC);
    }
  }
}

/* aynı motifin SVG karşılığı — vektör çıktısı tuvalle aynı görünsün diye */
function vietnameseMotifSVG(tx0_,ty0_,cs,motifIdx,bgC,priC,secC,accC){
  const cmx=tx0_+cs/2,cmy=ty0_+cs/2;
  const r=cs*0.46;
  const lw=Math.max(1,cs*0.042);
  const clipId='clip-viet-'+tx0_.toFixed(0)+'-'+ty0_.toFixed(0);
  let s='    <clipPath id="'+clipId+'">\n      <rect x="'+tx0_.toFixed(1)+'" y="'+ty0_.toFixed(1)+'" width="'+cs.toFixed(1)+'" height="'+cs.toFixed(1)+'" />\n    </clipPath>\n';
  s+='    <g clip-path="url(#'+clipId+')">\n';
  s+='      <rect x="'+tx0_.toFixed(1)+'" y="'+ty0_.toFixed(1)+'" width="'+cs.toFixed(1)+'" height="'+cs.toFixed(1)+'" fill="'+secC+'" />\n';
  s+='      <rect x="'+(tx0_+lw).toFixed(1)+'" y="'+(ty0_+lw).toFixed(1)+'" width="'+(cs-lw*2).toFixed(1)+'" height="'+(cs-lw*2).toFixed(1)+'" fill="none" stroke="'+priC+'" stroke-width="'+(lw*0.7).toFixed(2)+'" />\n';
  switch(motifIdx%6){
    case 0:{
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.90).toFixed(1)+'" fill="none" stroke="'+priC+'" stroke-width="'+lw.toFixed(2)+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.66).toFixed(1)+'" fill="none" stroke="'+priC+'" stroke-width="'+lw.toFixed(2)+'" />\n';
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        const px=cmx+Math.cos(a)*r*0.33,py=cmy+Math.sin(a)*r*0.33;
        const rot=(a+Math.PI/2)*180/Math.PI;
        s+='      <ellipse cx="0" cy="0" rx="'+(r*0.16).toFixed(1)+'" ry="'+(r*0.28).toFixed(1)+'" fill="'+priC+'" transform="translate('+px.toFixed(1)+', '+py.toFixed(1)+') rotate('+rot.toFixed(1)+')" />\n';
      }
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/4;
        const px=cmx+Math.cos(a)*r*0.62,py=cmy+Math.sin(a)*r*0.62;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.12).toFixed(1)+'" fill="'+accC+'" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.18).toFixed(1)+'" fill="'+priC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.09).toFixed(1)+'" fill="'+secC+'" />\n';
      break;
    }
    case 1:{
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        const px=cmx+Math.cos(a)*r*0.72,py=cmy+Math.sin(a)*r*0.72;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.28).toFixed(1)+'" fill="'+accC+'" />\n';
      }
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        const rot=a*180/Math.PI;
        s+='      <g transform="translate('+cmx.toFixed(1)+', '+cmy.toFixed(1)+') rotate('+rot.toFixed(1)+')">\n';
        s+='        <rect x="'+(-lw*1.8).toFixed(1)+'" y="0" width="'+(lw*3.6).toFixed(1)+'" height="'+(r*0.68).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='        <circle cx="0" cy="'+(r*0.72).toFixed(1)+'" r="'+(r*0.13).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='        <circle cx="'+(-r*0.15).toFixed(1)+'" cy="'+(r*0.64).toFixed(1)+'" r="'+(r*0.09).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='        <circle cx="'+(r*0.15).toFixed(1)+'" cy="'+(r*0.64).toFixed(1)+'" r="'+(r*0.09).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='      </g>\n';
      }
      let starPts=[];
      for(let i=0;i<12;i++){
        const a=(Math.PI/6)*i;
        const rr=i%2===0?r*0.22:r*0.11;
        starPts.push((cmx+Math.cos(a)*rr).toFixed(1)+','+(cmy+Math.sin(a)*rr).toFixed(1));
      }
      s+='      <polygon points="'+starPts.join(' ')+'" fill="'+accC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.08).toFixed(1)+'" fill="'+bgC+'" />\n';
      break;
    }
    case 2:{
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i;
        const px=cmx+Math.cos(a)*r*0.38,py=cmy+Math.sin(a)*r*0.38;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.40).toFixed(1)+'" fill="'+priC+'" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.28).toFixed(1)+'" fill="'+secC+'" />\n';
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        const px=cmx+Math.cos(a)*r*0.76,py=cmy+Math.sin(a)*r*0.76;
        const rot=(a+Math.PI/4)*180/Math.PI;
        s+='      <polygon points="0,'+(-r*0.20).toFixed(1)+' '+(r*0.11).toFixed(1)+',0 0,'+(r*0.20).toFixed(1)+' '+(-r*0.11).toFixed(1)+',0" fill="'+accC+'" transform="translate('+px.toFixed(1)+', '+py.toFixed(1)+') rotate('+rot.toFixed(1)+')" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.14).toFixed(1)+'" fill="'+accC+'" />\n';
      break;
    }
    case 3:{
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i+Math.PI/4;
        const px=cmx+Math.cos(a)*r*0.82,py=cmy+Math.sin(a)*r*0.82;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.13).toFixed(1)+'" fill="'+accC+'" />\n';
      }
      for(let i=0;i<4;i++){
        const a=(Math.PI/2)*i-Math.PI/2;
        const rot=a*180/Math.PI;
        s+='      <g transform="translate('+cmx.toFixed(1)+', '+cmy.toFixed(1)+') rotate('+rot.toFixed(1)+')">\n';
        s+='        <ellipse cx="0" cy="'+(-r*0.54).toFixed(1)+'" rx="'+(r*0.16).toFixed(1)+'" ry="'+(r*0.24).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='        <ellipse cx="'+(-r*0.18).toFixed(1)+'" cy="'+(-r*0.37).toFixed(1)+'" rx="'+(r*0.13).toFixed(1)+'" ry="'+(r*0.15).toFixed(1)+'" transform="rotate(-21.7, '+(-r*0.18).toFixed(1)+', '+(-r*0.37).toFixed(1)+')" fill="'+priC+'" />\n';
        s+='        <ellipse cx="'+(r*0.18).toFixed(1)+'" cy="'+(-r*0.37).toFixed(1)+'" rx="'+(r*0.13).toFixed(1)+'" ry="'+(r*0.15).toFixed(1)+'" transform="rotate(21.7, '+(r*0.18).toFixed(1)+', '+(-r*0.37).toFixed(1)+')" fill="'+priC+'" />\n';
        s+='        <rect x="'+(-lw*1.1).toFixed(1)+'" y="'+(-r*0.28).toFixed(1)+'" width="'+(lw*2.2).toFixed(1)+'" height="'+(r*0.28).toFixed(1)+'" fill="'+priC+'" />\n';
        s+='      </g>\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.25).toFixed(1)+'" fill="'+accC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.15).toFixed(1)+'" fill="'+priC+'" />\n';
      break;
    }
    case 4:{
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.88).toFixed(1)+'" fill="none" stroke="'+priC+'" stroke-width="'+(lw*0.85).toFixed(2)+'" />\n';
      let starPts=[];
      for(let i=0;i<16;i++){
        const a=(Math.PI/8)*i-Math.PI/2;
        const rr=i%2===0?r*0.76:r*0.36;
        starPts.push((cmx+Math.cos(a)*rr).toFixed(1)+','+(cmy+Math.sin(a)*rr).toFixed(1));
      }
      s+='      <polygon points="'+starPts.join(' ')+'" fill="'+priC+'" />\n';
      for(let i=0;i<8;i++){
        const a=(Math.PI/4)*i;
        const px=cmx+Math.cos(a)*r*0.56,py=cmy+Math.sin(a)*r*0.56;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.075).toFixed(1)+'" fill="'+bgC+'" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.23).toFixed(1)+'" fill="'+accC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.13).toFixed(1)+'" fill="'+secC+'" />\n';
      break;
    }
    case 5:{
      for(let i=0;i<12;i++){
        const rot=i*30;
        s+='      <ellipse cx="0" cy="'+(-r*0.60).toFixed(1)+'" rx="'+(r*0.11).toFixed(1)+'" ry="'+(r*0.27).toFixed(1)+'" fill="'+priC+'" transform="translate('+cmx.toFixed(1)+', '+cmy.toFixed(1)+') rotate('+rot+')" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.38).toFixed(1)+'" fill="'+secC+'" stroke="'+priC+'" stroke-width="'+(lw*1.3).toFixed(2)+'" />\n';
      for(let i=0;i<8;i++){
        const a=(Math.PI/4)*i;
        const px=cmx+Math.cos(a)*r*0.52,py=cmy+Math.sin(a)*r*0.52;
        s+='      <circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="'+(r*0.07).toFixed(1)+'" fill="'+accC+'" />\n';
      }
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.26).toFixed(1)+'" fill="'+priC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.15).toFixed(1)+'" fill="'+accC+'" />\n';
      s+='      <circle cx="'+cmx.toFixed(1)+'" cy="'+cmy.toFixed(1)+'" r="'+(r*0.07).toFixed(1)+'" fill="'+secC+'" />\n';
      break;
    }
  }
  s+='    </g>\n';
  return s;
}

/* desen seçicisi */
function getBorderTileColor(pat,x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg){
  switch(pat){
    case 'subway':     return getSubwayTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg);
    case 'greek':      return getGreekKeyTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg);
    case 'artdeco':    return getArtDecoTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg);
    case 'victorian':  return getVictorianTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg);
    case 'vietnamese': return getVietnameseTileColor(x,y,data,cw,ch,cx,cy,tbYs,tbYe,topYs,botYe,ts,bRows,is3D,fc,sc,hc,bg);
    default: return bg;
  }
}

/* ---------------- yazı sarma ve çizme (birebir) ---------------- */
function wrapText(context,text,maxWidth){
  const paragraphs=text.split('\n');
  let lines=[];
  for(let p=0;p<paragraphs.length;p++){
    let words=paragraphs[p].split(' ');
    let currentLine=words[0]||'';
    for(let i=1;i<words.length;i++){
      let word=words[i];
      let width=context.measureText(currentLine+' '+word).width;
      if(width<maxWidth){currentLine+=' '+word;}
      else{lines.push(currentLine);currentLine=word;}
    }
    lines.push(currentLine);
  }
  return lines;
}
function drawTextLineOrSpaced(target,text,x,y,spacing,rotation){
  if(spacing===0&&rotation===0){target.fillText(text,x,y);return;}
  target.save();
  target.translate(x,y);
  target.rotate(rotation*Math.PI/180);
  const chars=text.split('');
  const charWidths=chars.map(c=>target.measureText(c).width);
  const totalWidth=charWidths.reduce((a,b)=>a+b,0)+(chars.length-1)*spacing;
  let cx=-totalWidth/2;
  chars.forEach((char,i)=>{const w=charWidths[i];target.fillText(char,cx+w/2,0);cx+=w+spacing;});
  target.restore();
}

/* ---------------- karo biçimleri (birebir) ---------------- */
function drawSquareTile(t,x,y,size,color,bevel,light){
  t.fillStyle=color;t.fillRect(x,y,size,size);
  if(light&&bevel>0){
    t.save();
    t.fillStyle='rgba(255, 255, 255, 0.28)';
    t.beginPath();t.moveTo(x,y);t.lineTo(x+size,y);t.lineTo(x+size-bevel,y+bevel);t.lineTo(x+bevel,y+bevel);t.lineTo(x+bevel,y+size-bevel);t.lineTo(x,y+size);t.closePath();t.fill();
    t.fillStyle='rgba(0, 0, 0, 0.28)';
    t.beginPath();t.moveTo(x+size,y);t.lineTo(x+size,y+size);t.lineTo(x,y+size);t.lineTo(x+bevel,y+size-bevel);t.lineTo(x+size-bevel,y+size-bevel);t.lineTo(x+size-bevel,y+bevel);t.closePath();t.fill();
    t.restore();
  }
}
function drawCircleTile(t,cx,cy,r,color,bevel,light){
  t.beginPath();t.arc(cx,cy,r,0,Math.PI*2);t.fillStyle=color;t.fill();
  if(light&&bevel>0){
    t.save();
    const g=t.createRadialGradient(cx-r*0.3,cy-r*0.3,1,cx,cy,r);
    g.addColorStop(0,'rgba(255,255,255,0.38)');g.addColorStop(0.3,'rgba(255,255,255,0.15)');
    g.addColorStop(0.7,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.35)');
    t.beginPath();t.arc(cx,cy,r,0,Math.PI*2);t.fillStyle=g;t.fill();
    t.restore();
  }
}
function drawHexagonTile(t,cx,cy,r,color,bevel,light){
  const hp=(c,x,y,rad)=>{c.beginPath();for(let i=0;i<6;i++){const a=(Math.PI/3)*i-Math.PI/6;const px=x+rad*Math.cos(a),py=y+rad*Math.sin(a);i===0?c.moveTo(px,py):c.lineTo(px,py);}c.closePath();};
  t.fillStyle=color;hp(t,cx,cy,r);t.fill();
  if(light&&bevel>0){
    t.save();hp(t,cx,cy,r);t.clip();
    const g=t.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    g.addColorStop(0,'rgba(255,255,255,0.35)');g.addColorStop(0.4,'rgba(255,255,255,0.08)');
    g.addColorStop(0.6,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.35)');
    t.fillStyle=g;t.fillRect(cx-r-2,cy-r-2,r*2+4,r*2+4);t.restore();
  }
}
function drawTriangleTile(t,cx,cy,r,color,bevel,light,up){
  const tp=(c,x,y,rad,u)=>{c.beginPath();if(u){c.moveTo(x,y-rad);c.lineTo(x+rad*0.866,y+rad*0.5);c.lineTo(x-rad*0.866,y+rad*0.5);}else{c.moveTo(x,y+rad);c.lineTo(x+rad*0.866,y-rad*0.5);c.lineTo(x-rad*0.866,y-rad*0.5);}c.closePath();};
  t.fillStyle=color;tp(t,cx,cy,r,up);t.fill();
  if(light&&bevel>0){
    t.save();tp(t,cx,cy,r,up);t.clip();
    const g=t.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    g.addColorStop(0,'rgba(255,255,255,0.35)');g.addColorStop(0.4,'rgba(255,255,255,0.08)');
    g.addColorStop(0.6,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.35)');
    t.fillStyle=g;t.fillRect(cx-r-2,cy-r-2,r*2+4,r*2+4);t.restore();
  }
}
function drawDiamondTile(t,cx,cy,r,color,bevel,light){
  const dp=(c,x,y,rad)=>{c.beginPath();c.moveTo(x,y-rad);c.lineTo(x+rad*0.82,y);c.lineTo(x,y+rad);c.lineTo(x-rad*0.82,y);c.closePath();};
  t.fillStyle=color;dp(t,cx,cy,r);t.fill();
  if(light&&bevel>0){
    t.save();dp(t,cx,cy,r);t.clip();
    const g=t.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    g.addColorStop(0,'rgba(255,255,255,0.38)');g.addColorStop(0.4,'rgba(255,255,255,0.08)');
    g.addColorStop(0.6,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.38)');
    t.fillStyle=g;t.fillRect(cx-r-2,cy-r-2,r*2+4,r*2+4);t.restore();
  }
}

/* ---------------- çekirdek: çizim (birebir) ---------------- */
function render(){
  if(!cv)return;
  const t0=performance.now();
  const text=st.text||' ';
  const fontFace=st.font;
  const fontScale=st.fontScale/100;
  const letterSpacing=st.spacing|0;
  const textRotation=st.rotation|0;
  const style=st.style;
  const tileSize=st.tile|0;
  const groutSize=st.grout;
  const bevelDepth=st.bevel;
  const tileBgColor=st.bg;            /* "zemin karoları" */
  const groutColor=st.groutColor;     /* derz */
  const faceColor=st.face,shadowColor=st.shadow,highlightColor=st.highlight;
  const colorVariance=st.variance|0;
  const useGroutNoise=st.noise;
  const useTileShading=st.shading;
  const canvasWidth=(st.w|0)||900;
  const canvasHeight=(st.h|0)||350;
  const autoHeight=st.autoH;
  const borderPattern=st.border;
  const hasBorder=borderPattern!=='none';
  const showText=st.show;
  const contentType=st.content;
  const logoScale=st.logoScale/100;

  const is3DMode=(style==='beveled');

  const isStyle1=(style==='square');
  const baseFontSize=(isStyle1?110:100)*fontScale;
  const lineHeight=(isStyle1?120:110)*fontScale;
  const weight=(fontFace.indexOf('Times New Roman')>=0||fontFace.indexOf('Times')>=0)?'bold':'900';
  const fontString=weight+' '+baseFontSize+'px '+fontFace;
  hctx.font=fontString;
  const padding=60;
  const lines=wrapText(hctx,text,canvasWidth-padding);
  const totalTextHeight=lines.length*lineHeight;

  let contentHeight=totalTextHeight;
  if(contentType==='logo'&&logo)contentHeight=logo.height*logoScale;

  /* bordür satır sayısı: genişliğe göre, elle boyda boşluğu doldurmaya göre */
  let borderRows=0;
  if(hasBorder){
    const widthBased=Math.max(4,Math.min(14,Math.round(canvasWidth/tileSize*0.1)));
    if(autoHeight){borderRows=widthBased;}
    else{
      const availableSpace=Math.max(0,canvasHeight-contentHeight-tileSize*4);
      const heightBased=Math.floor(availableSpace/(2*tileSize));
      borderRows=Math.max(widthBased,Math.min(28,heightBased));
    }
  }
  const borderHeight=borderRows*tileSize;
  const layoutPadding=hasBorder?(borderHeight*2+tileSize*4):(padding*2);
  const reqH=autoHeight?Math.max(350,contentHeight+layoutPadding):canvasHeight;

  if(cv.width!==canvasWidth||cv.height!==reqH){
    cv.width=canvasWidth;cv.height=reqH;
    hid.width=canvasWidth;hid.height=reqH;
    if(reqH>st.hMax)st.hMax=Math.ceil(reqH);
    st.h=Math.round(reqH);
    syncInputs();
  }
  if(resOut)resOut.textContent=canvasWidth+' × '+Math.round(reqH);

  hctx.clearRect(0,0,canvasWidth,reqH);
  const centerX=(canvasWidth/2)+tx;
  const centerY=(reqH/2)+ty;

  if(showText){
    if(contentType==='logo'&&logo){
      const lw=logo.width*logoScale,lh=logo.height*logoScale;
      const drawMask=(m,ox,oy)=>{
        if(!m)return;
        hctx.save();
        hctx.translate(centerX+ox,centerY+oy);
        hctx.rotate(textRotation*Math.PI/180);
        hctx.drawImage(m,-lw/2,-lh/2,lw,lh);
        hctx.restore();
      };
      if(is3DMode){
        drawMask(maskB,-3,-3);
        for(let i=1;i<=8;i++)drawMask(maskG,-i*1.5,i*1.5);
        drawMask(maskR,0,0);
      }else{
        drawMask(maskR,0,0);
      }
    }else{
      hctx.font=fontString;hctx.textBaseline='middle';hctx.textAlign='center';
      let startY=(reqH-totalTextHeight)/2+(lineHeight/2)+ty;
      lines.forEach((line,index)=>{
        const currentY=startY+(index*lineHeight);
        if(is3DMode){
          hctx.fillStyle='rgb(0, 0, 255)';drawTextLineOrSpaced(hctx,line,centerX-3,currentY-3,letterSpacing,textRotation);
          hctx.fillStyle='rgb(0, 255, 0)';for(let i=1;i<=8;i++)drawTextLineOrSpaced(hctx,line,centerX-(i*1.5),currentY+(i*1.5),letterSpacing,textRotation);
          hctx.fillStyle='rgb(255, 0, 0)';drawTextLineOrSpaced(hctx,line,centerX,currentY,letterSpacing,textRotation);
        }else{
          hctx.fillStyle='rgb(255, 0, 0)';drawTextLineOrSpaced(hctx,line,centerX,currentY,letterSpacing,textRotation);
        }
      });
    }
  }

  const data=hctx.getImageData(0,0,canvasWidth,reqH).data;
  ctx.fillStyle=useGroutNoise?createNoisePattern(groutColor):groutColor;
  ctx.fillRect(0,0,canvasWidth,reqH);

  if(hasBorder){
    const textBandHeight=Math.max(tileSize*8,contentHeight+40);
    const tbYs=centerY-textBandHeight/2;
    const tbYe=centerY+textBandHeight/2;
    const topYs=tbYs-borderHeight;
    const botYe=tbYe+borderHeight;

    /* bordürün dışında kalan alan: iri karolarla kaydırmalı döşeme */
    const fts=Math.round(tileSize*2.5);
    let fr=0;
    for(let y=topYs-fts;y>-fts;y-=fts){
      const ox=(fr%2===1)?(fts/2):0;
      for(let x=-fts;x<canvasWidth+fts;x+=fts){
        const ax=x+ox;if(ax>canvasWidth)continue;
        drawSquareTile(ctx,ax+groutSize,y+groutSize,fts-groutSize*2,getVariantColor(tileBgColor,colorVariance),bevelDepth,useTileShading);
      }
      fr++;
    }
    fr=0;
    for(let y=botYe;y<reqH+fts;y+=fts){
      const ox=(fr%2===1)?(fts/2):0;
      for(let x=-fts;x<canvasWidth+fts;x+=fts){
        const ax=x+ox;if(ax>canvasWidth)continue;
        drawSquareTile(ctx,ax+groutSize,y+groutSize,fts-groutSize*2,getVariantColor(tileBgColor,colorVariance),bevelDepth,useTileShading);
      }
      fr++;
    }

    let sr=0;
    for(let y=topYs;y<botYe;y+=tileSize){
      for(let x=0;x<canvasWidth;x+=tileSize){
        const tc=getBorderTileColor(borderPattern,x,y,data,canvasWidth,reqH,centerX,centerY,tbYs,tbYe,topYs,botYe,tileSize,borderRows,is3DMode,faceColor,shadowColor,highlightColor,tileBgColor);
        const col2=getVariantColor(tc,colorVariance);
        const tr=(tileSize/2)-groutSize,tcx=x+tileSize/2,tcy=y+tileSize/2;
        if(style==='square'||style==='beveled')drawSquareTile(ctx,x+groutSize,y+groutSize,tileSize-groutSize*2,col2,bevelDepth,useTileShading);
        else if(style==='circle')drawCircleTile(ctx,tcx,tcy,tr,col2,bevelDepth,useTileShading);
        else if(style==='hexagon')drawHexagonTile(ctx,tcx,tcy,tr+1,col2,bevelDepth,useTileShading);
        else if(style==='triangle'){const col=Math.floor(x/tileSize);drawTriangleTile(ctx,tcx,tcy,tr+1,col2,bevelDepth,useTileShading,(sr+col)%2===0);}
        else if(style==='diamond')drawDiamondTile(ctx,tcx,tcy,(tileSize/2)-groutSize,col2,bevelDepth,useTileShading);
      }
      sr++;
    }

    if(borderPattern==='vietnamese')
      renderVietnameseBands(ctx,topYs,tbYs,tbYe,botYe,canvasWidth,borderHeight);
  }else{
    let stepX=tileSize,stepY=tileSize;
    if(style==='circle'||style==='hexagon')stepY=tileSize*0.866;
    else if(style==='triangle'){stepX=tileSize/2;stepY=tileSize*0.866;}
    else if(style==='diamond'){stepX=tileSize*0.82;stepY=tileSize/2;}
    let row=0;
    for(let y=0;y<reqH;y+=stepY){
      const offsetX=(row%2===1&&(style==='circle'||style==='hexagon'))?(tileSize/2):0;
      for(let x=0;x<canvasWidth;x+=stepX){
        const ax=x+offsetX;if(ax>canvasWidth)continue;
        const si=(Math.floor(y)*canvasWidth+Math.floor(ax))*4;
        const r=data[si],g=data[si+1],b=data[si+2],a=data[si+3];
        let tc=tileBgColor;
        if(a>50){
          if(is3DMode){
            if(r>g&&r>b)tc=faceColor;
            else if(g>r&&g>b)tc=shadowColor;
            else if(b>r&&b>g)tc=highlightColor;
            else tc=faceColor;
          }else tc=faceColor;
        }
        const col2=getVariantColor(tc,colorVariance);
        const radius=(tileSize/2)-groutSize,cx=ax+tileSize/2,cy=y+tileSize/2;
        if(style==='square'||style==='beveled')drawSquareTile(ctx,ax+groutSize,y+groutSize,tileSize-groutSize*2,col2,bevelDepth,useTileShading);
        else if(style==='circle')drawCircleTile(ctx,cx,cy,radius,col2,bevelDepth,useTileShading);
        else if(style==='hexagon')drawHexagonTile(ctx,cx,cy,radius+1,col2,bevelDepth,useTileShading);
        else if(style==='triangle'){const col=Math.floor(x/stepX);drawTriangleTile(ctx,cx,cy,radius+1,col2,bevelDepth,useTileShading,(row+col)%2===0);}
        else if(style==='diamond')drawDiamondTile(ctx,cx,cy,(tileSize/2)-groutSize,col2,bevelDepth,useTileShading);
      }
      row++;
    }
  }
  if(msOut)msOut.textContent=(performance.now()-t0).toFixed(0)+' ms';
}

/* ---------------- SVG çıktısı (birebir) ---------------- */
function svgString(){
  const text=st.text||' ',fontFace=st.font,fontScale=st.fontScale/100;
  const style=st.style,tileSize=st.tile|0,groutSize=st.grout,bevelDepth=st.bevel;
  const tileBgColor=st.bg,groutColor=st.groutColor;
  const faceColor=st.face,shadowColor=st.shadow,highlightColor=st.highlight;
  const colorVariance=st.variance|0,useTileShading=st.shading;
  const canvasWidth=cv.width,canvasHeight=cv.height;
  const data=hctx.getImageData(0,0,canvasWidth,canvasHeight).data;
  let svg='<?xml version="1.0" encoding="utf-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+canvasWidth+' '+canvasHeight+'" width="100%" height="100%">\n  <defs>\n    <linearGradient id="bevel-gloss" x1="0%" y1="0%" x2="100%" y2="100%">\n      <stop offset="0%" stop-color="white" stop-opacity="0.32" />\n      <stop offset="40%" stop-color="white" stop-opacity="0.08" />\n      <stop offset="60%" stop-color="black" stop-opacity="0.0" />\n      <stop offset="100%" stop-color="black" stop-opacity="0.35" />\n    </linearGradient>\n  </defs>\n  <rect width="100%" height="100%" fill="'+groutColor+'" />\n  <g id="tiles">\n';
  const centerX=(canvasWidth/2)+tx,centerY=(canvasHeight/2)+ty;
  const isStyle1=(style==='square'),baseFontSize=(isStyle1?110:100)*fontScale,lineHeight=(isStyle1?120:110)*fontScale;
  const weight=(fontFace.indexOf('Times New Roman')>=0||fontFace.indexOf('Times')>=0)?'bold':'900';
  hctx.font=weight+' '+baseFontSize+'px '+fontFace;
  const lines=wrapText(hctx,text,canvasWidth-60),totalTextHeight=lines.length*lineHeight;
  const contentType=st.content,logoScale=st.logoScale/100;
  let contentHeight=totalTextHeight;
  if(contentType==='logo'&&logo)contentHeight=logo.height*logoScale;

  const is3DMode=(style==='beveled'),borderPattern=st.border,hasBorder=borderPattern!=='none';
  const autoHeight=st.autoH;
  let borderRows=0;
  if(hasBorder){
    const widthBased=Math.max(4,Math.min(14,Math.round(canvasWidth/tileSize*0.1)));
    if(autoHeight){borderRows=widthBased;}
    else{
      const availableSpace=Math.max(0,canvasHeight-contentHeight-tileSize*4);
      const heightBased=Math.floor(availableSpace/(2*tileSize));
      borderRows=Math.max(widthBased,Math.min(28,heightBased));
    }
  }
  const borderHeight=borderRows*tileSize;

  const emitRect=(sx,sy,sz,c)=>{svg+='    <rect x="'+sx.toFixed(1)+'" y="'+sy.toFixed(1)+'" width="'+sz.toFixed(1)+'" height="'+sz.toFixed(1)+'" fill="'+c+'" />\n';if(useTileShading&&bevelDepth>0)svg+='    <rect x="'+sx.toFixed(1)+'" y="'+sy.toFixed(1)+'" width="'+sz.toFixed(1)+'" height="'+sz.toFixed(1)+'" fill="url(#bevel-gloss)" opacity="0.8" />\n';};
  const emitCirc=(cx,cy,r,c)=>{svg+='    <circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="'+r.toFixed(1)+'" fill="'+c+'" />\n';if(useTileShading&&bevelDepth>0)svg+='    <circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="'+r.toFixed(1)+'" fill="url(#bevel-gloss)" opacity="0.8" />\n';};
  const emitPoly=(pts,c)=>{svg+='    <polygon points="'+pts+'" fill="'+c+'" />\n';if(useTileShading&&bevelDepth>0)svg+='    <polygon points="'+pts+'" fill="url(#bevel-gloss)" opacity="0.8" />\n';};
  const emitTile=(x,y,ts,gs,col2,sty,row)=>{
    const r=(ts/2)-gs,cx=x+ts/2,cy=y+ts/2;
    if(sty==='square'||sty==='beveled')emitRect(x+gs,y+gs,ts-gs*2,col2);
    else if(sty==='circle')emitCirc(cx,cy,r,col2);
    else if(sty==='hexagon'){let p=[];for(let i=0;i<6;i++){const a=(Math.PI/3)*i-Math.PI/6;p.push((cx+(r+0.5)*Math.cos(a)).toFixed(1)+','+(cy+(r+0.5)*Math.sin(a)).toFixed(1));}emitPoly(p.join(' '),col2);}
    else if(sty==='triangle'){const col=Math.floor(x/ts),up=(row+col)%2===0,rad=r+1;let p=[];if(up){p.push(cx.toFixed(1)+','+(cy-rad).toFixed(1));p.push((cx+rad*0.866).toFixed(1)+','+(cy+rad*0.5).toFixed(1));p.push((cx-rad*0.866).toFixed(1)+','+(cy+rad*0.5).toFixed(1));}else{p.push(cx.toFixed(1)+','+(cy+rad).toFixed(1));p.push((cx+rad*0.866).toFixed(1)+','+(cy-rad*0.5).toFixed(1));p.push((cx-rad*0.866).toFixed(1)+','+(cy-rad*0.5).toFixed(1));}emitPoly(p.join(' '),col2);}
    else if(sty==='diamond'){const dr=(ts/2)-gs;let p=[];p.push(cx.toFixed(1)+','+(cy-dr).toFixed(1));p.push((cx+dr*0.82).toFixed(1)+','+cy.toFixed(1));p.push(cx.toFixed(1)+','+(cy+dr).toFixed(1));p.push((cx-dr*0.82).toFixed(1)+','+cy.toFixed(1));emitPoly(p.join(' '),col2);}
  };

  if(hasBorder){
    const tbH=Math.max(tileSize*8,contentHeight+40),tbYs=centerY-tbH/2,tbYe=centerY+tbH/2;
    const topYs=tbYs-borderHeight,botYe=tbYe+borderHeight;
    const fts=Math.round(tileSize*2.5);
    let fr=0;
    for(let y=topYs-fts;y>-fts;y-=fts){const ox=(fr%2===1)?(fts/2):0;for(let x=-fts;x<canvasWidth+fts;x+=fts){const ax=x+ox;if(ax>canvasWidth)continue;emitRect(ax+groutSize,y+groutSize,fts-groutSize*2,getVariantColor(tileBgColor,colorVariance));}fr++;}
    fr=0;
    for(let y=botYe;y<canvasHeight+fts;y+=fts){const ox=(fr%2===1)?(fts/2):0;for(let x=-fts;x<canvasWidth+fts;x+=fts){const ax=x+ox;if(ax>canvasWidth)continue;emitRect(ax+groutSize,y+groutSize,fts-groutSize*2,getVariantColor(tileBgColor,colorVariance));}fr++;}
    let sr=0;
    for(let y=topYs;y<botYe;y+=tileSize){for(let x=0;x<canvasWidth;x+=tileSize){const tc=getBorderTileColor(borderPattern,x,y,data,canvasWidth,canvasHeight,centerX,centerY,tbYs,tbYe,topYs,botYe,tileSize,borderRows,is3DMode,faceColor,shadowColor,highlightColor,tileBgColor);emitTile(x,y,tileSize,groutSize,getVariantColor(tc,colorVariance),style,sr);}sr++;}

    if(borderPattern==='vietnamese'&&borderHeight>=12){
      const cs=borderHeight;
      const priC=st.line,secC=st.band,accC=st.accent,bgC=st.bg;
      const bands=[{y:topYs,label:0},{y:tbYe,label:3}];
      for(let bi=0;bi<bands.length;bi++){
        const by=bands[bi].y,label=bands[bi].label;
        for(let x=0;x<canvasWidth;x+=cs){
          const availW=canvasWidth-x;
          if(availW<cs*0.2)continue;
          const motifIdx=Math.floor(x/cs)+label;
          svg+=vietnameseMotifSVG(x,by,Math.min(cs,availW),motifIdx,bgC,priC,secC,accC);
        }
      }
    }
  }else{
    let stepX=tileSize,stepY=tileSize;
    if(style==='circle'||style==='hexagon')stepY=tileSize*0.866;
    else if(style==='triangle'){stepX=tileSize/2;stepY=tileSize*0.866;}
    else if(style==='diamond'){stepX=tileSize*0.82;stepY=tileSize/2;}
    let row=0;
    for(let y=0;y<canvasHeight;y+=stepY){
      const ox=(row%2===1&&(style==='circle'||style==='hexagon'))?(tileSize/2):0;
      for(let x=0;x<canvasWidth;x+=stepX){
        const ax=x+ox;if(ax>canvasWidth)continue;
        const si=(Math.floor(y)*canvasWidth+Math.floor(ax))*4;
        let tc=tileBgColor;
        if(data[si+3]>50){
          if(is3DMode){
            const r=data[si],g=data[si+1],b=data[si+2];
            if(r>g&&r>b)tc=faceColor;
            else if(g>r&&g>b)tc=shadowColor;
            else if(b>r&&b>g)tc=highlightColor;
            else tc=faceColor;
          }else tc=faceColor;
        }
        emitTile(ax,y,tileSize,groutSize,getVariantColor(tc,colorVariance),style,row);
      }
      row++;
    }
  }
  svg+='  </g>\n</svg>';
  return svg;
}

/* ---------------- çıktı ---------------- */
function baseName(){
  return st.content==='logo'?'logo':(st.text.toLowerCase().replace(/[^a-z0-9]/g,'_')||'bos');
}
/* yüksek çözünürlük: bütün ölçüleri kat sayısıyla büyütüp bir kez çizip geri alır */
function hires(scale,fn){
  const ow=cv.width,oh=cv.height;
  const o={tile:st.tile,grout:st.grout,bevel:st.bevel,fontScale:st.fontScale,
    spacing:st.spacing,w:st.w,h:st.h,logoScale:st.logoScale,hMax:st.hMax};
  const otx=tx,oty=ty;
  st.hMax=20000;
  st.tile=o.tile*scale;st.grout=o.grout*scale;st.bevel=o.bevel*scale;
  st.fontScale=o.fontScale*scale;st.spacing=o.spacing*scale;
  st.w=ow*scale;st.h=oh*scale;st.logoScale=o.logoScale*scale;
  tx*=scale;ty*=scale;
  render();
  let out=null;
  try{out=fn();}finally{
    st.tile=o.tile;st.grout=o.grout;st.bevel=o.bevel;st.fontScale=o.fontScale;
    st.spacing=o.spacing;st.w=o.w;st.h=o.h;st.logoScale=o.logoScale;st.hMax=o.hMax;
    tx=otx;ty=oty;
    render();
    syncInputs();
  }
  return out;
}
function exportPNG(){
  const scale=st.scale|0;
  const url=hires(scale,()=>cv.toDataURL('image/png'));
  const a=document.createElement('a');
  a.download='mozaik_'+baseName()+'_'+scale+'x.png';
  a.href=url;document.body.appendChild(a);a.click();a.remove();
  App.toast('PNG indiriliyor ('+scale+'×)');
}
function exportSVG(){
  const blob=new Blob([svgString()],{type:'image/svg+xml;charset=utf-8'});
  App.download('mozaik_'+baseName()+'.svg',blob);
  App.toast('SVG indiriliyor');
}
/* POSTER'a özgü: mozaiği belgeye katman olarak bırak */
function toLayer(){
  if(!window.Editor||!Editor.addImage){App.toast('Katman eklenemedi');return;}
  const c=document.createElement('canvas');
  c.width=cv.width;c.height=cv.height;
  c.getContext('2d').drawImage(cv,0,0);
  c._name='Mozaik';
  Editor.addImage(c);
  App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
}

/* ---------------- arayüz ---------------- */
function syncInputs(){
  for(let i=0;i<redraw.length;i++)redraw[i]();
}
/* kaydırıcı: POSTER'ın .ctl/.range birimi + App.bindRange çıktısı */
function slider(par,label,id,min,max,step,get,set,fmt){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const rg=el('div','range');
  const inp=document.createElement('input');
  inp.type='range';inp.id=id;inp.min=min;inp.max=max;if(step)inp.step=step;
  inp.value=get();
  rg.append(inp,document.createElement('output'));
  c.appendChild(rg);par.appendChild(c);
  const upd=App.bindRange(inp,fmt);
  inp.addEventListener('input',()=>{set(parseFloat(inp.value));render();});
  redraw.push(()=>{
    if(inp.max!=String(st.hMax)&&id==='teH')inp.max=st.hMax;
    const v=get();
    if(String(v)!==inp.value){inp.value=v;upd();}
  });
  return inp;
}
function picker(par,label,get,set){
  const row=el('div','colorrow');
  const inp=document.createElement('input');
  inp.type='color';inp.value=get();
  const span=el('span',null,label);
  row.append(inp,span);par.appendChild(row);
  inp.addEventListener('input',()=>{set(inp.value);render();});
  redraw.push(()=>{if(inp.value!==get())inp.value=get();});
  return row;
}
function dropdown(par,label,id,opts,get,set){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const sel=document.createElement('select');sel.id=id;
  opts.forEach(o=>{const op=document.createElement('option');op.value=o.v;op.textContent=o.t;sel.appendChild(op);});
  sel.value=get();
  c.appendChild(sel);par.appendChild(c);
  sel.addEventListener('change',()=>{set(sel.value);render();syncInputs();});
  redraw.push(()=>{if(sel.value!==get())sel.value=get();});
  return sel;
}
function check(par,label,get,set){
  const l=el('label','chk');
  const i=document.createElement('input');i.type='checkbox';i.checked=!!get();
  l.append(i,document.createTextNode(' '+label));
  i.addEventListener('change',()=>{set(i.checked);render();syncInputs();});
  par.appendChild(l);
  redraw.push(()=>{i.checked=!!get();});
  return l;
}

function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','te-pane');pane.id='tePane';pane.hidden=true;
  pane.innerHTML=
    '<div class="te-wrap">'+
      '<div class="te-board" id="teBoard">'+
        '<canvas id="teCv" width="900" height="350" role="img" '+
          'aria-label="Karo karo döşenmiş mozaik pano"></canvas>'+
      '</div>'+
      '<p class="te-hint">Yazıyı tuvalin üstünde sürükleyerek yerini değiştirebilirsin '+
        '· <span id="teRes">900 × 350</span> · <span id="teMs">0 ms</span></p>'+
      '<div class="te-acts">'+
        '<button class="te-big" id="tePng" type="button">PNG indir</button>'+
        '<button class="te-big" id="teSvg" type="button">SVG indir</button>'+
        '<button class="te-big" id="teLayer" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('teCv');ctx=cv.getContext('2d',{willReadFrequently:true});
  hid=document.createElement('canvas');
  hid.width=cv.width;hid.height=cv.height;
  hctx=hid.getContext('2d',{willReadFrequently:true});
  board=$('teBoard');resOut=$('teRes');msOut=$('teMs');
  $('tePng').addEventListener('click',exportPNG);
  $('teSvg').addEventListener('click',exportSVG);
  $('teLayer').addEventListener('click',toLayer);

  /* içeriği tuval üstünde sürükle — dolu pikselin üstünde imleç değişir */
  const at=e=>{
    const r=cv.getBoundingClientRect();
    return {x:(e.clientX-r.left)*(cv.width/r.width),y:(e.clientY-r.top)*(cv.height/r.height)};
  };
  const solid=p=>{
    if(p.x<0||p.y<0||p.x>=cv.width||p.y>=cv.height)return false;
    return hctx.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data[3]>50;
  };
  cv.addEventListener('pointerdown',e=>{
    const p=at(e);
    if(!solid(p))return;
    cv.setPointerCapture(e.pointerId);
    dragging=true;board.classList.add('drag');
    dx0=e.clientX;dy0=e.clientY;tx0=tx;ty0=ty;
  });
  cv.addEventListener('pointermove',e=>{
    if(!dragging){cv.style.cursor=solid(at(e))?'move':'crosshair';return;}
    const r=cv.getBoundingClientRect();
    tx=tx0+(e.clientX-dx0)*(cv.width/r.width);
    ty=ty0+(e.clientY-dy0)*(cv.height/r.height);
    render();
  });
  const stop=()=>{if(dragging){dragging=false;board.classList.remove('drag');}};
  cv.addEventListener('pointerup',stop);
  cv.addEventListener('pointercancel',stop);
}

function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel te-panel');panel.id='tePanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 içerik ---- */
  const s1=block(panel,'Mozaik <small>yazı ya da logo</small>');
  s1.appendChild(el('p','note','Yazdığın şey karo karo döşenir. 3B pahlı blok '+
    'biçiminde yüz, gölge ve parlaklık ayrı renklerle çıkar.'));
  dropdown(s1,'Kaynak','teContent',
    [{v:'text',t:'Yazı'},{v:'logo',t:'Logo (PNG/SVG)'}],
    ()=>st.content,v=>{st.content=v;});

  /* yazı tarafı */
  const txtBox=el('div');s1.appendChild(txtBox);
  const tc=el('div','ctl');
  const tl=el('label',null,'<span>Mozaik yazısı</span>');tl.setAttribute('for','teText');
  tc.appendChild(tl);
  const ta=document.createElement('textarea');
  ta.id='teText';ta.rows=3;ta.value=st.text;
  ta.addEventListener('input',()=>{st.text=ta.value;render();});
  tc.appendChild(ta);txtBox.appendChild(tc);
  dropdown(txtBox,'Yazı tipi','teFont',FONTS,()=>st.font,v=>{st.font=v;});
  slider(txtBox,'Punto','teFs',30,250,1,()=>st.fontScale,v=>{st.fontScale=v;},v=>Math.round(v)+'%');
  slider(txtBox,'Harf aralığı','teLs',-20,40,1,()=>st.spacing,v=>{st.spacing=v;},v=>Math.round(v)+'px');

  /* logo tarafı */
  const logoBox=el('div');s1.appendChild(logoBox);
  const act=el('div','actions');
  const pick=el('button',null,'Logo seç ↑');pick.type='button';
  pick.addEventListener('click',()=>$('teFile').click());
  act.appendChild(pick);logoBox.appendChild(act);
  const fname=el('p','note','Dosya seçilmedi — gömülü örnek kullanılıyor');
  logoBox.appendChild(fname);
  const fi=document.createElement('input');
  fi.type='file';fi.accept='image/png, image/svg+xml, image/jpeg';fi.hidden=true;fi.id='teFile';
  fi.addEventListener('change',e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    fname.textContent=f.name;
    const rd=new FileReader();
    rd.onload=ev=>{
      const img=new Image();
      img.onload=()=>{logo=img;createLogoMasks(img);render();};
      img.onerror=()=>App.toast('Logo açılamadı');
      img.src=ev.target.result;
    };
    rd.readAsDataURL(f);
  });
  logoBox.appendChild(fi);
  slider(logoBox,'Logo ölçeği','teLogoS',10,300,1,()=>st.logoScale,v=>{st.logoScale=v;},v=>Math.round(v)+'%');

  /* ortak */
  slider(s1,'Döndürme','teRot',-45,45,1,()=>st.rotation,v=>{st.rotation=v;},v=>Math.round(v)+'°');
  check(s1,'İçeriği göster',()=>st.show,v=>{st.show=v;});
  redraw.push(()=>{
    const isLogo=st.content==='logo';
    txtBox.hidden=isLogo;logoBox.hidden=!isLogo;
  });

  /* ---- 02 tuval ve yerleşim ---- */
  const s2=block(panel,'Tuval');
  slider(s2,'Genişlik','teW',300,2400,1,()=>st.w,v=>{st.w=v;},v=>Math.round(v)+'px');
  slider(s2,'Yükseklik','teH',150,st.hMax,1,()=>st.h,v=>{st.h=v;},v=>Math.round(v)+'px');
  check(s2,'Yüksekliği içeriğe göre ayarla',()=>st.autoH,v=>{st.autoH=v;});
  dropdown(s2,'Bordür deseni','teBorder',BORDERS,()=>st.border,v=>{st.border=v;});
  const bbox=el('div');s2.appendChild(bbox);
  picker(bbox,'Bant rengi',()=>st.band,v=>{st.band=v;});
  picker(bbox,'Bordür rengi',()=>st.line,v=>{st.line=v;});
  picker(bbox,'Vurgu rengi',()=>st.accent,v=>{st.accent=v;});
  redraw.push(()=>{bbox.hidden=st.border==='none';});

  /* ---- 03 karo ---- */
  const s3=block(panel,'Karo');
  dropdown(s3,'Katalog deseni','teStyle',STYLES,()=>st.style,v=>{st.style=v;});
  slider(s3,'Karo boyu','teTile',5,30,1,()=>st.tile,v=>{st.tile=v;},v=>Math.round(v)+'px');
  slider(s3,'Derz kalınlığı','teGrout',0,5,0.2,()=>st.grout,v=>{st.grout=v;},v=>v.toFixed(1)+'px');
  slider(s3,'Pah','teBevel',0,4,0.5,()=>st.bevel,v=>{st.bevel=v;},v=>v.toFixed(1)+'px');

  /* ---- 04 renk ---- */
  const s4=block(panel,'Renk');
  const pg=el('div','te-presets');s4.appendChild(pg);
  PRESETS.forEach(p=>{
    const b=el('button','te-preset');b.type='button';b.title=p.name+' paletini uygula';
    b.innerHTML='<span class="te-pname">'+p.name+'</span><span class="te-pcols">'+
      [p.bg,p.tileBg,p.face,p.shadow,p.highlight]
        .map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>';
    b.addEventListener('click',()=>{
      st.bg=p.bg;st.groutColor=p.tileBg;st.face=p.face;st.shadow=p.shadow;st.highlight=p.highlight;
      syncInputs();render();App.toast('Palet: '+p.name);
    });
    pg.appendChild(b);
  });
  picker(s4,'Zemin karoları',()=>st.bg,v=>{st.bg=v;});
  picker(s4,'Derz rengi',()=>st.groutColor,v=>{st.groutColor=v;});
  picker(s4,'Yazı yüzü',()=>st.face,v=>{st.face=v;});
  const shRow=picker(s4,'3B gölge',()=>st.shadow,v=>{st.shadow=v;});
  const hlRow=picker(s4,'Parlaklık',()=>st.highlight,v=>{st.highlight=v;});
  redraw.push(()=>{
    const is3D=st.style==='beveled';
    shRow.classList.toggle('off',!is3D);
    hlRow.classList.toggle('off',!is3D);
  });

  /* ---- 05 doku ---- */
  const s5=block(panel,'Doku');
  slider(s5,'Renk oynaması','teVar',0,30,1,()=>st.variance,v=>{st.variance=v;},v=>Math.round(v)+'%');
  check(s5,'Derzde kum tanesi',()=>st.noise,v=>{st.noise=v;});
  const shBox=el('div');s5.appendChild(shBox);
  check(shBox,'3B seramik ışığı',()=>st.shading,v=>{st.shading=v;});
  redraw.push(()=>{shBox.hidden=st.style!=='beveled';});
  s5.appendChild(el('p','note','Renk oynaması ve kum tanesi rastgele — her çizimde '+
    'biraz başka çıkar. Aynı sonucu geri istiyorsan ikisini de kapat.'));

  /* ---- 06 çıkış ---- */
  const s6=block(panel,'Çıkış');
  dropdown(s6,'PNG çözünürlüğü','teScale',
    [{v:'1',t:'1×'},{v:'2',t:'2×'},{v:'4',t:'4×'},{v:'8',t:'8×'}],
    ()=>String(st.scale),v=>{st.scale=parseInt(v,10);});
  const a6=el('div','actions');
  const b1=el('button','wide accent','PNG indir ↓');b1.type='button';
  b1.addEventListener('click',exportPNG);
  const b2=el('button','wide','SVG indir ↓');b2.type='button';
  b2.addEventListener('click',exportSVG);
  a6.append(b1,b2);s6.appendChild(a6);
  const lay=el('button','wide','Katmana ekle');lay.type='button';
  lay.addEventListener('click',toLayer);s6.appendChild(lay);
}

/* ---------------- kurulum ---------------- */
/* gömülü örnek logo: özgündeki gibi açılışta yüklenir */
function loadDefaultLogo(){
  const img=new Image();
  img.onload=()=>{logo=img;createLogoMasks(img);render();};
  img.src='data:image/svg+xml;base64,'+btoa(DEFAULT_LOGO);
}
function build(){
  if(built)return;
  built=true;
  buildPane();buildPanel();
  syncInputs();
  /* yüzler inmeden ölçülen yazı kayık çıkıyor — hazır olunca bir daha çiz */
  render();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>render());
  loadDefaultLogo();
}
/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar */
function sync(tool){
  if(!built){
    if(tool!=='tessera')return;
    build();
  }
  const on=tool==='tessera';
  const pane=$('tePane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    render();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
  }
}

window.Tessera={sync,
  get state(){return st;},
  /* testler için: motor parçaları doğrudan çağrılabilsin */
  _render:render,_svg:svgString,_cv:()=>cv,_hid:()=>hid,_build:build,
  _set:o=>{Object.assign(st,o);render();syncInputs();},
  _move:(x,y)=>{tx=x;ty=y;render();},
  _presets:PRESETS,_fonts:FONTS,_styles:STYLES,_borders:BORDERS};
})();
