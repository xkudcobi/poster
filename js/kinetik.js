/* POSTER — kinetik: sözcükleri üst üste dizip kutuya geren, 12 hareket şablonuyla
   canlandıran yazı animatörü. Her satır kendi ara tuvalinde kurulur, gerçek glif
   yüksekliği ölçülür, sonra satır kutusuna gerilir — satır payları (lineScales)
   kutuların boyunu, hareket şablonu da o payları her karede yeniden hesaplar.

   Dışarıdan birebir taşınan bir araç (kaynak kullanıcının kendi deposu, marfo).
   Özgün kaynak `tools/marfo/kinetik/index.html`, söküm ve doğrulama
   `tools/marfo/kinetik/ANALIZ.md`.

   Motor özgün kaynaktan harfi harfine aynı: E (easing'ler), getNoise,
   motionPresets (12), applyCase, renk yardımcıları, computeLayout, createTextFill,
   drawBgPattern, drawSidebarText, applyWarp, applyFx (7 efekt + 3 stroboskop
   sahnesi), renderScene, animLoop'un matematiği, drawGraph ve buildSvgString —
   aynı girdi aynı pikseli veriyor. Değişen yalnız kabuk: değerler DOM'dan değil
   buradaki değişkenlerden okunuyor, arayüz POSTER'ın sağ paneli ve Türkçe,
   çıktıya "katmana ekle" eklendi. Özgünün kenar çubuğu, akordeonu, özel imleci,
   kum dokusu ve retro üst çubuğu alınmadı (POSTER'ın kendi kabuğu var).

   Kendi çalışma alanı olan bir araç (bkz. js/tessera.js, js/halo.js): POSTER'ın
   rayı ve katman paneli bu alanda susar, belgeye kendiliğinden dokunmaz.

   Yazı tipleri: özgün 13 yüzü Google'dan çekiyordu, biz 12'sini projeden
   sunuyoruz — css/kinetikfonts.css (üretilen: tools/get-kinetikfonts.py).
   13.'sü Impact sistem yüzü. Yüzler kendi ad alanında ("… Kinetik"): motor her
   satırı 900 ağırlıkla istiyor ve bu adların altısını POSTER zaten kendi adıyla
   tanıtıyor — ortak adla measureText başka değer döner, satır bütünüyle kayar.

   Ad çakışması yok: canvas, ctx, words, draw, E, $ hepsi bu IIFE'de yereldir.
   Dışarıya yalnız window.Kinetik çıkıyor. */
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

/* ═══════════════════ MOTOR — özgünden birebir ═══════════════════ */

const E={
  sine: t => 1 - Math.cos((t * Math.PI) / 2),
  outQuint: t => 1 - Math.pow(1 - t, 5),
  inOutQuart: t => t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2,
  bounce: t => { const n1 = 7.5625, d1 = 2.75; if (t < 1 / d1) return n1 * t * t; if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75; if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375; return n1 * (t -= 2.625 / d1) * t + 0.984375; },
  elastic: t => { const c4 = (2 * Math.PI) / 3; return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1; },
  spring: t => { const c4 = (2 * Math.PI) / 3; return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1; }
};

/* 256×256 gürültü tablosu: sayfa yüklenirken bir kez doluyor, oturum içinde
   kararlı. entropy şablonunun tek rastgelelik kaynağı. */
let noiseData=new Float32Array(256*256);
for(let i=0;i<noiseData.length;i++)noiseData[i]=Math.random()*2-1;
function getNoise(x,y){
  const ix=Math.floor(Math.abs(x)%256),iy=Math.floor(Math.abs(y)%256);
  return noiseData[iy*256+ix];
}

const motionPresets={
  wave: (t, i, n, I) => Math.sin(t * 3 + i * 0.5) * (0.4 * I) + 0.6,
  accordion: (t, i, n, I) => { const ph = (t * 2 + i * 0.3) % 4; const v = ph < 2 ? 0.3 + ph * 0.7 : 1.7 - (ph - 2) * 0.7; return 1 + (v - 1) * I; },
  cascade: (t, i, n, I) => { const delay = i * 0.15, p = (t * 0.8 - delay) % 2.5; const v = p < 0 ? 0.2 : p < 0.4 ? 0.2 + (p/0.4)*1.1 : p < 1.0 ? 1.3 - ((p-0.4)/0.6)*1.1 : 0.2; return 1 + (v - 1) * I; },
  warpFlow: (t, i, n, I) => 0.7 + (Math.sin(t * 1.5 + i * 0.8) + Math.sin(t * 4.2 + i * 1.2) * 0.3) * (0.4 * I),
  blockIn: (t, i, n, I) => { const c = (t * 0.8) % 3; const v = c < 1 ? E.outQuint(c) : c < 2 ? 1.0 : 1.0 - E.outQuint(c - 2); return 1 + (v - 1) * I; },
  bounce: (t, i, n, I) => { const tt = (t * 1.2 + i * 0.1) % 2; const v = tt < 1 ? E.bounce(tt) : 1 - E.bounce(tt - 1); return 1 + (v - 1) * I; },
  spring: (t, i, n, I) => { const tt = (t * 0.7 + i * 0.05) % 2.5; const v = tt < 1.5 ? E.spring(tt/1.5) : 1; return 1 + (v - 1) * I; },
  breathe: (t, i, n, I) => 0.8 + Math.sin(t * 1.2) * (0.35 * I),
  typewriter: (t, i, n, I) => (t * 0.8 - i * 0.05) % 2 < 1 ? 1 : 0.01,
  elastic: (t, i, n, I) => { const tt = (t * 0.6 + i * 0.1) % 2; const v = tt < 1 ? E.elastic(tt) : 1 - E.elastic(tt - 1); return 1 + (v - 1) * I; },
  entropy: (t, i, n, I) => 1.0 + (getNoise(i * 10, t * 2) * 0.5 + getNoise(t * 1.5, i * 8) * 0.5) * I,
  quantum: (t, i, n, I) => 1.0 + (Math.sin(t * 3.5 + i * 0.4) * Math.sin(t * 7.2 + i * 0.9) * 0.5) * I
};
const PRESET_NAMES=[
  {v:'wave',t:'Dalga'},{v:'accordion',t:'Akordeon'},{v:'cascade',t:'Şelale'},
  {v:'warpFlow',t:'Büküm akışı'},{v:'blockIn',t:'Blok gir'},{v:'bounce',t:'Sekme'},
  {v:'spring',t:'Yay'},{v:'breathe',t:'Nefes'},{v:'typewriter',t:'Daktilo'},
  {v:'elastic',t:'Esnek'},{v:'entropy',t:'Entropi alanı'},{v:'quantum',t:'Kuantum'}
];

/* Yüzler kendi ad alanında. Özgün adlar SVG çıktısında geri konuyor (orig).
   Impact sistem yüzü — özgün de indirmiyor, ad alanı yok. */
const ALL_FONTS=[
  {name:'Anton',    css:"'Anton Kinetik', sans-serif",             orig:'Anton'},
  {name:'Bebas',    css:"'Bebas Neue Kinetik', sans-serif",        orig:'Bebas Neue'},
  {name:'Oswald',   css:"'Oswald Kinetik', sans-serif",            orig:'Oswald'},
  {name:'Playfair', css:"'Playfair Display Kinetik', serif",       orig:'Playfair Display'},
  {name:'Righteous',css:"'Righteous Kinetik', sans-serif",         orig:'Righteous'},
  {name:'Archivo',  css:"'Archivo Black Kinetik', sans-serif",     orig:'Archivo Black'},
  {name:'Russo',    css:"'Russo One Kinetik', sans-serif",         orig:'Russo One'},
  {name:'Impact',   css:"Impact, sans-serif",                      orig:'Impact'},
  {name:'Monoton',  css:"'Monoton Kinetik', sans-serif",           orig:'Monoton'},
  {name:'Rubik',    css:"'Rubik Mono One Kinetik', sans-serif",    orig:'Rubik Mono One'},
  {name:'BlackOps', css:"'Black Ops One Kinetik', sans-serif",     orig:'Black Ops One'},
  {name:'Bungee',   css:"'Bungee Kinetik', sans-serif",            orig:'Bungee'},
  {name:'Ultra',    css:"'Ultra Kinetik', serif",                  orig:'Ultra'}
];

const BG_PRESETS=['#0a0a0f','#ffffff','#1a1a2e','#0f3460','#e94560','#16213e','#533483','#2c3333','#ffd369','#CDFF00','#FF6B35','#00ff87'];
const TEXT_PRESETS=['#ffffff','#000000','#FF4D00','#FF2D55','#6c5ce7','#00d2d3','#feca57','#ff6b6b','#48dbfb','#2ed573','#a29bfe','#fd79a8'];

/* ═══════════════════ DURUM — özgünle aynı adlar ═══════════════════ */

let words=['KINE','TIK'];
let wordColors=[null,null];
let wordFonts=[null,null];
let wordSkew=[0,0];
let wordCondense=[1.0,1.0];
let wordAlign=['fill','fill'];
let lineScales=[1.0,1.0];
let canvasW=500,canvasH=500;
let bgColor='#0a0a0f',textColor='#ffffff';
let letterSpacing=0,rowPadPx=0;
let currentFont="'Anton Kinetik', sans-serif";
let animFrame=null,activePreset=null;
let animTime=0,lastTimestamp=null,motionSpeed=1,motionIntensity=0.6;
let textCase='upper';
let fillMode='solid';
let gradColor1='#ff4757',gradColor2='#6c5ce7',gradAngle=0;
let stripeWidth=8,stripeAngle=45;
let bgPattern='none';
let patOpacity=0.15,patScale=1.0;
let sidebarEnabled=false,sidebarText='KINETIK',sidebarPos='left',sidebarWidth=36;
let audioCtx=null,analyser=null,audioSource=null,audioActive=false;
let audioData=new Uint8Array(0),audioLevel=0;
let webcamActive=false,webcamStream=null;
let noiseCanvas=null;
let exportRes=1;
let activeFx=null,fxStrength=0.5;
let strobeEnabled=false,strobeBpm=120,lastBeatOffset=0;
let activeScenes=new Set();
let splitPhase=0,shutterPhase=0;
let warpEnabled=false,warpOpacity=0.7;
let warpPoints=[];
const WARP_RADIUS=60;
let customFonts=[],customFontCounter=0;
let activeBgIdx=0,activeTextIdx=0;
let motionSkews=[];
let crazyMode=false,crazyTimer=null;
let isRecording=false,recordedChunks=[];

/* DOM — buildPane kuruyor */
let canvas=null,ctx=null,graphCanvas=null,gCtx=null,spectrumFill=null;
let warpOverlay=null,warpCtx=null,webcamVideo=null,canvasWrap=null;
let panel=null,pane=null,built=false;
const redraw=[];

/* ═══════════════════ YÜZ SİSTEMİ ═══════════════════ */

function getAllFonts(){return [...ALL_FONTS,...customFonts];}
function getFontName(css){
  if(!css)return 'Genel';
  const f=getAllFonts().find(f=>f.css===css);
  return f?f.name:'Genel';
}
function getNextFont(css){
  const fonts=getAllFonts();
  const idx=fonts.findIndex(f=>f.css===css);
  if(idx===-1)return fonts[0].css;
  return fonts[(idx+1)%fonts.length].css;
}
/* SVG'ye ad alanı yazmak işe yaramaz: dosya POSTER'ın dışında açılıyor ve
   'Anton Kinetik' hiçbir yerde tanımlı değil. Özgünün YAPTIĞI ŞEY korunuyor —
   o da yüz listesinin tamamını yazıp tırnakları atıyor
   ('Anton', sans-serif → Anton, sans-serif) — yalnız ad alanı eki soyuluyor.
   Yani çıktı özgünün yazdığıyla harf harf aynı, tek fark " Kinetik" eki. */
function origFamily(css){
  return (css||'').replace(/ Kinetik'/g,"'").replace(/'/g,'');
}
const MAX_FONT_SIZE=10*1024*1024;

async function addFontFiles(files){
  for(const file of files){
    if(file.size>MAX_FONT_SIZE){
      App.toast('Yazı tipi çok büyük: '+file.name+' (en çok 10 MB)');
      continue;
    }
    const name=file.name.replace(/\.(ttf|otf|woff|woff2)$/i,'').replace(/[<>"'&]/g,'');
    const familyName='Custom_'+(++customFontCounter)+'_'+name.replace(/[^a-zA-Z0-9]/g,'');
    const url=URL.createObjectURL(file);
    const face=new FontFace(familyName,`url(${url})`);
    try{
      const loaded=await face.load();
      document.fonts.add(loaded);
      customFonts.push({name,css:`'${familyName}', sans-serif`,url,orig:familyName});
      rebuildFontPresets();syncInputs();
      if(!activePreset)draw();
    }catch(err){
      App.toast('Yazı tipi yüklenemedi: '+name);
    }
  }
}

/* ═══════════════════ BÜYÜK/KÜÇÜK HARF ═══════════════════ */

function applyCase(text){
  switch(textCase){
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'title': return text.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).join(' ');
    case 'alt': return [...text].map((c,i)=>i%2===0?c.toLowerCase():c.toUpperCase()).join('');
    case 'none': default: return text;
  }
}

/* ═══════════════════ RENK ═══════════════════ */

function hexLum(hex){if(!hex||hex.length<7)return 0.5;const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;return 0.2126*r+0.7152*g+0.0722*b;}
function contrast(a,b){const la=hexLum(a),lb=hexLum(b);return(Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05);}
function hslToHex(h,s,l){s/=100;l/=100;const a=s*Math.min(l,1-l);const f=n=>{const k=(n+h/30)%12;const c=l-a*Math.max(-1,Math.min(k-3,9-k,1));return Math.round(255*c).toString(16).padStart(2,'0');};return`#${f(0)}${f(8)}${f(4)}`;}
function randHex(){return '#'+Math.floor(Math.random()*16777215).toString(16).padStart(6,'0');}

function randomColors(){
  const bh=Math.random()*360,bs=65+Math.random()*35,bl=Math.random()<0.5?8+Math.random()*25:60+Math.random()*30;
  bgColor=hslToHex(bh,bs,bl); noiseCanvas=null;
  let tries=0;
  do{ const th=(bh+90+Math.random()*180)%360,ts=55+Math.random()*40,tl=bl>45?8+Math.random()*30:65+Math.random()*30; textColor=hslToHex(th,ts,tl); tries++; }
  while(contrast(bgColor,textColor)<4.5&&tries<30);
  activeBgIdx=-1;activeTextIdx=-1;syncInputs();if(!activePreset)draw();
}

/* ═══════════════════ SATIRLAR ═══════════════════ */

function ensureArrays(){const n=words.length;while(wordColors.length<n)wordColors.push(null);while(wordFonts.length<n)wordFonts.push(null);while(wordSkew.length<n)wordSkew.push(0);while(wordCondense.length<n)wordCondense.push(1);while(wordAlign.length<n)wordAlign.push('fill');while(lineScales.length<n)lineScales.push(1);wordColors.length=wordFonts.length=wordSkew.length=wordCondense.length=wordAlign.length=lineScales.length=n;}
function getLines(){return words.filter(w=>w.trim()!=='');}

/* ═══════════════════ ÇİZİM ═══════════════════ */

function drawSidebarText(dctx,W,H){if(!sidebarEnabled||!sidebarText)return;const sw=sidebarWidth;const x=sidebarPos==='left'?0:W-sw;dctx.save();dctx.fillStyle=textColor;dctx.globalAlpha=0.95;dctx.fillRect(x,0,sw,H);dctx.translate(x+sw/2,H/2);dctx.rotate(-Math.PI/2);const sz=Math.round(sw*0.65);dctx.font=`900 ${sz}px ${currentFont}`;dctx.fillStyle=bgColor;dctx.globalAlpha=1;dctx.textAlign='center';dctx.textBaseline='middle';dctx.fillText(applyCase(sidebarText),0,0);dctx.restore();}

function drawBgPattern(dctx,W,H){if(bgPattern==='none')return;dctx.save();dctx.globalAlpha=patOpacity;const sc=patScale;const patColor=hexLum(bgColor)>0.5?'rgba(0,0,0,':'rgba(255,255,255,';if(bgPattern==='grid'){const gap=Math.round(20*sc);dctx.strokeStyle=patColor+'1)';dctx.lineWidth=0.5;for(let x=0;x<=W;x+=gap){dctx.beginPath();dctx.moveTo(x,0);dctx.lineTo(x,H);dctx.stroke();}for(let y=0;y<=H;y+=gap){dctx.beginPath();dctx.moveTo(0,y);dctx.lineTo(W,y);dctx.stroke();}}else if(bgPattern==='dots'){const gap=Math.round(16*sc);const r=Math.max(1,1.5*sc);dctx.fillStyle=patColor+'1)';for(let x=gap/2;x<W;x+=gap)for(let y=gap/2;y<H;y+=gap){dctx.beginPath();dctx.arc(x,y,r,0,Math.PI*2);dctx.fill();}}else if(bgPattern==='noise'){if(!noiseCanvas||noiseCanvas.width!==W||noiseCanvas.height!==H){noiseCanvas=document.createElement('canvas');noiseCanvas.width=W;noiseCanvas.height=H;const nctx=noiseCanvas.getContext('2d');const id=nctx.createImageData(W,H);for(let i=0;i<id.data.length;i+=4){const v=Math.random()*255;id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=40;}nctx.putImageData(id,0,0);}dctx.drawImage(noiseCanvas,0,0);}else if(bgPattern==='pixels'){const bs=Math.round(12*sc);dctx.fillStyle=patColor+'1)';const cols=Math.ceil(W/bs),rows=Math.ceil(H/bs);for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)if(Math.random()>0.7){dctx.globalAlpha=patOpacity*(0.3+Math.random()*0.7);dctx.fillRect(c*bs,r*bs,bs-1,bs-1);}}else if(bgPattern==='lines'){const gap=Math.round(6*sc);dctx.strokeStyle=patColor+'1)';dctx.lineWidth=1;for(let i=-H;i<W+H;i+=gap){dctx.beginPath();dctx.moveTo(i,0);dctx.lineTo(i+H,H);dctx.stroke();}}dctx.restore();}

function applyWarp(dctx,W,H){
  if(!warpPoints.length)return;
  const imgData=dctx.getImageData(0,0,W,H);
  const src=new Uint8ClampedArray(imgData.data);
  const dst=imgData.data;
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      let sx=x,sy=y;
      warpPoints.forEach(wp=>{
        const wpx=wp.x*W,wpy=wp.y*H;
        const ddx=x-wpx,ddy=y-wpy;
        const dist=Math.sqrt(ddx*ddx+ddy*ddy);
        const r=WARP_RADIUS*(W/500);
        if(dist<r){const f=(1-dist/r);sx-=wp.dx*W*f*0.5;sy-=wp.dy*H*f*0.5;}
      });
      sx=Math.round(Math.max(0,Math.min(W-1,sx)));
      sy=Math.round(Math.max(0,Math.min(H-1,sy)));
      const di=(y*W+x)*4,si=(sy*W+sx)*4;
      dst[di]=src[si];dst[di+1]=src[si+1];dst[di+2]=src[si+2];dst[di+3]=src[si+3];
    }
  }
  dctx.putImageData(imgData,0,0);
}

function computeLayout(scales){
  const lines=getLines();if(!lines.length)return[];
  const n=lines.length,total=scales.reduce((a,s)=>a+(s||1),0);
  const sideW=sidebarEnabled?sidebarWidth:0;
  const usableW=canvasW-sideW;
  const totalPad=rowPadPx*(n-1);
  const unitH=(canvasH-totalPad)/Math.max(total,0.001);
  let y=0;
  return lines.map((line,i)=>{const lineH=unitH*(scales[i]||1);const gap=i<n-1?rowPadPx:0;const xOffset=sidebarEnabled&&sidebarPos==='left'?sideW:0;const r={y,lineH,text:line.trim()||' ',gap,xOffset,usableW};y+=lineH+gap;return r;});
}

function getFont(sz,idx){const font=(idx!==undefined&&wordFonts[idx])?wordFonts[idx]:currentFont;return`900 ${sz}px ${font}`;}
function createTextFill(oc,color,W,H,y,lineH){if(fillMode==='gradient'){const rad=gradAngle*Math.PI/180;const dx=Math.cos(rad)*W,dy=Math.sin(rad)*lineH;const grad=oc.createLinearGradient(0,0,dx,dy);grad.addColorStop(0,gradColor1);grad.addColorStop(1,gradColor2);return grad;}return color;}

function applyFx(dctx,W,H){
  if(activeFx){
    const s=fxStrength;
    if(activeFx==='shadow'){dctx.save();dctx.globalCompositeOperation='destination-over';dctx.shadowColor='rgba(0,0,0,'+(0.6*s)+')';dctx.shadowBlur=20*s;dctx.shadowOffsetX=6*s;dctx.shadowOffsetY=6*s;dctx.drawImage(dctx.canvas,0,0);dctx.restore();}
    else if(activeFx==='glow'){dctx.save();dctx.globalCompositeOperation='lighter';dctx.filter=`blur(${Math.round(12*s)}px)`;dctx.globalAlpha=0.4*s;dctx.drawImage(dctx.canvas,0,0);dctx.restore();dctx.filter='none';}
  else if(activeFx==='outline'){dctx.save();dctx.globalCompositeOperation='destination-over';dctx.filter=`blur(${Math.max(1,Math.round(3*s))}px)`;dctx.globalAlpha=0.8;dctx.drawImage(dctx.canvas,2*s,2*s);dctx.drawImage(dctx.canvas,-2*s,-2*s);dctx.drawImage(dctx.canvas,2*s,-2*s);dctx.drawImage(dctx.canvas,-2*s,2*s);dctx.restore();dctx.filter='none';}
  else if(activeFx==='double'){dctx.save();dctx.globalAlpha=0.25*s;dctx.globalCompositeOperation='lighter';dctx.drawImage(dctx.canvas,Math.round(8*s),Math.round(8*s));dctx.restore();}
  else if(activeFx==='glitch'){const sliceCount=Math.round(8+12*s);const maxDisp=Math.round(25*s);const snapshot=dctx.getImageData(0,0,W,H);for(let sl=0;sl<sliceCount;sl++){const y=Math.floor(Math.random()*H);const h=Math.floor(3+Math.random()*15*s);const dx=Math.round((Math.random()-0.5)*2*maxDisp);if(y+h<=H){const strip=dctx.getImageData(0,y,W,h);dctx.putImageData(snapshot,0,0);dctx.putImageData(strip,dx,y);}}for(let l=0;l<Math.round(3*s);l++){const y=Math.floor(Math.random()*H);dctx.fillStyle=Math.random()>0.5?'rgba(255,0,80,0.3)':'rgba(0,200,255,0.3)';dctx.fillRect(0,y,W,1+Math.random()*2);}}
  else if(activeFx==='chromatic'){const offR=Math.round(4*s);const offB=Math.round(-4*s);const imgData=dctx.getImageData(0,0,W,H);const src=new Uint8ClampedArray(imgData.data);const dst=imgData.data;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const idx=(y*W+x)*4;const rx=Math.min(W-1,Math.max(0,x+offR));dst[idx]=src[(y*W+rx)*4];dst[idx+1]=src[idx+1];const bx=Math.min(W-1,Math.max(0,x+offB));dst[idx+2]=src[(y*W+bx)*4+2];dst[idx+3]=src[idx+3];}dctx.putImageData(imgData,0,0);}
  else if(activeFx==='smear'){
    const steps=Math.max(30,Math.round(200*s));
    const snapshot=document.createElement('canvas');snapshot.width=W;snapshot.height=H;
    snapshot.getContext('2d').drawImage(dctx.canvas,0,0);

    const trailCanvas=document.createElement('canvas');trailCanvas.width=W;trailCanvas.height=H;
    const trctx=trailCanvas.getContext('2d');

    const tintCanvas=document.createElement('canvas');tintCanvas.width=W;tintCanvas.height=H;
    const tictx=tintCanvas.getContext('2d');

    for(let i=1;i<=steps;i++){
      const t=i/steps;
      const waveOffset=Math.sin(t*Math.PI*2);
      const dx=waveOffset*40*s*t;
      const dy=t*600*s;

      const alpha=0.05*Math.pow(1-t, 2);
      if(alpha<0.002)continue;

      tictx.clearRect(0,0,W,H);tictx.drawImage(snapshot,0,0);
      tictx.globalCompositeOperation='source-in';
      tictx.fillStyle=`hsl(${Math.round(t*1200)},100%,50%)`;
      tictx.fillRect(0,0,W,H);
      tictx.globalCompositeOperation='source-over';

      trctx.save();trctx.translate(dx,dy);
      trctx.globalAlpha=alpha;
      trctx.globalCompositeOperation='lighter';
      trctx.drawImage(tintCanvas,0,0);
      trctx.restore();
    }

    dctx.clearRect(0,0,W,H);
    dctx.drawImage(trailCanvas,0,0);
    dctx.drawImage(snapshot,0,0);
  }
}

  /* ==== STROBOSKOP SAHNELERİ (geometrik işlemler) ====
     Özgünde de if(activeFx) bloğunun DIŞINDA: efekt seçili olmasa da çalışıyorlar. */

  if(activeScenes.has('shutter')){
    const bands=14;
    const bandH=Math.ceil(H/bands);
    const snap=document.createElement('canvas');snap.width=W;snap.height=H;
    snap.getContext('2d').drawImage(dctx.canvas,0,0);
    dctx.clearRect(0,0,W,H);
    for(let i=0;i<bands;i++){
      const y=i*bandH;
      const h=Math.min(bandH, H-y);
      if(h<=0)continue;
      const offX=((i%2===0)?1:-1)*(shutterPhase*W*0.25);
      dctx.drawImage(snap,0,y,W,h,offX,y,W,h);
    }
  }

  if(activeScenes.has('split')){
    const snap=document.createElement('canvas');snap.width=W;snap.height=H;
    snap.getContext('2d').drawImage(dctx.canvas,0,0);
    dctx.clearRect(0,0,W,H);
    const offY1=(splitPhase-0.5)*H*0.4;
    const offY2=-(splitPhase-0.5)*H*0.4;
    const wTop=Math.floor(W*0.33), wMid=Math.floor(W*0.33), wBot=W-wTop-wMid;
    dctx.drawImage(snap,0,0,wTop,H,0,offY1,wTop,H);
    dctx.drawImage(snap,wTop,0,wMid,H,wTop,offY2,wMid,H);
    dctx.drawImage(snap,wTop+wMid,0,wBot,H,wTop+wMid,offY1,wBot,H);
  }

  if(activeScenes.has('bugEye')){
    const snap=dctx.getImageData(0,0,W,H);
    const src=snap.data;
    const dst=new Uint8ClampedArray(src.length);
    const cx=W/2, cy=H/2;
    const maxR=Math.min(W,H)*0.8;
    for(let y=0;y<H;y++){
      for(let x=0;x<W;x++){
        const dx=x-cx, dy=y-cy;
        const r=Math.sqrt(dx*dx+dy*dy);
        if(r<maxR && r>0){
          const nr=(r*r)/maxR;
          const indX=Math.round(cx+(dx/r)*nr);
          const indY=Math.round(cy+(dy/r)*nr);
          if(indX>=0&&indX<W&&indY>=0&&indY<H){
             const si=(indY*W+indX)*4;
             const di=(y*W+x)*4;
             dst[di]=src[si];dst[di+1]=src[si+1];dst[di+2]=src[si+2];dst[di+3]=src[si+3];
          }
        }else{
           const i=(y*W+x)*4;
           dst[i]=src[i];dst[i+1]=src[i+1];dst[i+2]=src[i+2];dst[i+3]=src[i+3];
        }
      }
    }
    const id=new ImageData(dst,W,H);
    dctx.putImageData(id,0,0);
  }
}

function renderScene(dctx,W,H,scales,forExport){
  dctx.fillStyle=bgColor;dctx.fillRect(0,0,W,H);
  drawBgPattern(dctx,W,H);
  if(webcamActive&&!forExport&&webcamVideo&&webcamVideo.readyState>=2){dctx.save();const vw=webcamVideo.videoWidth,vh=webcamVideo.videoHeight;const scale=Math.max(W/vw,H/vh);const sw=vw*scale,sh=vh*scale;dctx.drawImage(webcamVideo,(W-sw)/2,(H-sh)/2,sw,sh);dctx.restore();}

  const textCanvas=document.createElement('canvas');
  textCanvas.width=W;textCanvas.height=H;
  const tctx=textCanvas.getContext('2d');

  const layout=computeLayout(scales);

  layout.forEach((row,i)=>{
    const{y,lineH,text,xOffset,usableW:rW}=row;
    const displayText=applyCase(text);
    const sz=Math.max(Math.ceil(lineH*1.15),10);
    const ls=letterSpacing*sz;
    const color=wordColors[i]||textColor;
    const chars=[...displayText];
    const skewDeg=wordSkew[i]||0;
    const condense=wordCondense[i]||1;
    const align=wordAlign[i]||'fill';

    const off=document.createElement('canvas');
    const tH=Math.max(Math.ceil(sz*2),4);
    off.width=rW;off.height=tH;
    const oc=off.getContext('2d');
    oc.font=getFont(sz,i);
    const charWidths=chars.map(c=>oc.measureText(c).width);
    let nw=0;charWidths.forEach((w,k)=>{nw+=w+(k<chars.length-1?ls:0);});nw=Math.max(nw,1);

    let scaleX,drawX=0;
    if(align==='fill'){scaleX=(rW/nw)*condense;if(condense<1)drawX=(rW-rW*condense)/2;}
    else{scaleX=condense;if(align==='center')drawX=(rW-nw*condense)/2;else if(align==='right')drawX=rW-nw*condense;}

    const fillStyle=createTextFill(oc,color,rW,H,y,lineH);
    oc.fillStyle=fillStyle;oc.textBaseline='top';oc.save();
    oc.scale(scaleX,1);
    let cx=0;chars.forEach((c,k)=>{oc.fillText(c,cx,0);cx+=charWidths[k]+(k<chars.length-1?ls:0);});oc.restore();

    if(fillMode==='stripe'){oc.save();oc.globalCompositeOperation='source-atop';const sA=stripeAngle*Math.PI/180;oc.fillStyle=bgColor;oc.fillRect(0,0,rW,tH);oc.strokeStyle=color;oc.lineWidth=stripeWidth*0.6;const diag=Math.sqrt(rW*rW+tH*tH);oc.translate(rW/2,tH/2);oc.rotate(sA);for(let s=-diag;s<diag;s+=stripeWidth){oc.beginPath();oc.moveTo(s,-diag);oc.lineTo(s,diag);oc.stroke();}oc.restore();}

    const id=oc.getImageData(0,0,rW,tH);const px=id.data;
    let minR=tH,maxR=0;
    for(let py=0;py<tH;py++)for(let px2=0;px2<rW;px2++)if(px[(py*rW+px2)*4+3]>8){if(py<minR)minR=py;if(py>maxR)maxR=py;}
    if(minR>maxR){minR=0;maxR=Math.ceil(lineH);}
    const glyphH=maxR-minR+1;

    tctx.save();
    if(skewDeg!==0){const skewRad=skewDeg*Math.PI/180;tctx.transform(1,0,Math.tan(skewRad),1,xOffset+drawX,0);tctx.drawImage(off,0,minR,rW,glyphH,0,y,rW,lineH);}
    else tctx.drawImage(off,0,minR,rW,glyphH,xOffset+drawX,y,rW,lineH);
    tctx.restore();
  });

  applyFx(tctx,W,H);
  dctx.drawImage(textCanvas,0,0);
  if(warpPoints.length&&!webcamActive)applyWarp(dctx,W,H);

  if(webcamActive&&!forExport){dctx.clearRect(0,0,W,H);dctx.fillStyle=bgColor;dctx.fillRect(0,0,W,H);drawBgPattern(dctx,W,H);const offMask=document.createElement('canvas');offMask.width=W;offMask.height=H;const mCtx=offMask.getContext('2d');if(webcamVideo&&webcamVideo.readyState>=2){const vw=webcamVideo.videoWidth,vh=webcamVideo.videoHeight;const scale=Math.max(W/vw,H/vh);const sw=vw*scale,sh=vh*scale;mCtx.drawImage(webcamVideo,(W-sw)/2,(H-sh)/2,sw,sh);}mCtx.globalCompositeOperation='destination-in';layout.forEach((row,i)=>{const{y,lineH,text,xOffset,usableW:rW}=row;const displayText=applyCase(text);const sz=Math.max(Math.ceil(lineH*1.15),10);const ls=letterSpacing*sz;const chars=[...displayText];const condense=wordCondense[i]||1;const align=wordAlign[i]||'fill';const off=document.createElement('canvas');const tH=Math.max(Math.ceil(sz*2),4);off.width=rW;off.height=tH;const oc=off.getContext('2d');oc.font=getFont(sz,i);const cw2=chars.map(c=>oc.measureText(c).width);let nw2=0;cw2.forEach((w,k)=>{nw2+=w+(k<chars.length-1?ls:0);});let sx2;if(align==='fill')sx2=(rW/Math.max(nw2,1))*condense;else sx2=condense;oc.fillStyle='#fff';oc.textBaseline='top';oc.save();oc.scale(sx2,1);let cx2=0;chars.forEach((c,k)=>{oc.fillText(c,cx2,0);cx2+=cw2[k]+(k<chars.length-1?ls:0);});oc.restore();const id2=oc.getImageData(0,0,rW,tH);const px2=id2.data;let mr=tH,xr=0;for(let py=0;py<tH;py++)for(let px3=0;px3<rW;px3++)if(px2[(py*rW+px3)*4+3]>8){if(py<mr)mr=py;if(py>xr)xr=py;}if(mr>xr){mr=0;xr=Math.ceil(lineH);}mCtx.drawImage(off,0,mr,rW,xr-mr+1,xOffset,y,rW,lineH);});dctx.drawImage(offMask,0,0);}
  drawSidebarText(dctx,W,H);
}

function draw(){
  if(!canvas)return;
  canvas.width=canvasW;canvas.height=canvasH;
  renderScene(ctx,canvasW,canvasH,lineScales,false);
  drawGraph();drawWarpOverlay();
}

/* ═══════════════════ BÜKÜM IZGARASI ═══════════════════ */

function drawWarpOverlay(){
  if(!warpOverlay||!canvasWrap)return;
  const rect=canvasWrap.getBoundingClientRect();
  const cRect=canvas.getBoundingClientRect();
  warpOverlay.width=cRect.width;warpOverlay.height=cRect.height;
  warpOverlay.style.left=(cRect.left-rect.left)+'px';
  warpOverlay.style.top=(cRect.top-rect.top)+'px';
  warpOverlay.style.width=cRect.width+'px';
  warpOverlay.style.height=cRect.height+'px';

  warpCtx.clearRect(0,0,warpOverlay.width,warpOverlay.height);
  if(!warpEnabled)return;

  const gw=warpOverlay.width,gh=warpOverlay.height;
  const cols=8,rows=8;
  const cellW=gw/cols,cellH=gh/rows;
  warpCtx.strokeStyle=`rgba(255,255,255,${warpOpacity*0.3})`;
  warpCtx.lineWidth=0.5;
  for(let c=0;c<=cols;c++){
    warpCtx.beginPath();
    for(let r=0;r<=rows;r++){
      let x=c*cellW,y=r*cellH;
      warpPoints.forEach(wp=>{
        const ddx=x-wp.x*gw,ddy=y-wp.y*gh;
        const dist=Math.sqrt(ddx*ddx+ddy*ddy);
        if(dist<WARP_RADIUS){const f=1-dist/WARP_RADIUS;x+=wp.dx*gw*f*0.3;y+=wp.dy*gh*f*0.3;}
      });
      r===0?warpCtx.moveTo(x,y):warpCtx.lineTo(x,y);
    }
    warpCtx.stroke();
  }
  for(let r=0;r<=rows;r++){
    warpCtx.beginPath();
    for(let c=0;c<=cols;c++){
      let x=c*cellW,y=r*cellH;
      warpPoints.forEach(wp=>{
        const ddx=x-wp.x*gw,ddy=y-wp.y*gh;
        const dist=Math.sqrt(ddx*ddx+ddy*ddy);
        if(dist<WARP_RADIUS){const f=1-dist/WARP_RADIUS;x+=wp.dx*gw*f*0.3;y+=wp.dy*gh*f*0.3;}
      });
      c===0?warpCtx.moveTo(x,y):warpCtx.lineTo(x,y);
    }
    warpCtx.stroke();
  }
  warpPoints.forEach(wp=>{
    warpCtx.beginPath();warpCtx.arc(wp.x*gw,wp.y*gh,5,0,Math.PI*2);
    warpCtx.fillStyle='rgba(255,71,87,0.8)';warpCtx.fill();
    warpCtx.strokeStyle='rgba(255,255,255,0.6)';warpCtx.lineWidth=1;warpCtx.stroke();
  });
}

/* ═══════════════════ GRAFİK ═══════════════════ */

function drawGraph(){
  if(!graphCanvas)return;
  const gw=graphCanvas.offsetWidth||400,gh=graphCanvas.offsetHeight||48;
  if(graphCanvas.width!==gw)graphCanvas.width=gw;
  if(graphCanvas.height!==gh)graphCanvas.height=gh;
  gCtx.fillStyle='rgba(10,10,15,0.9)';gCtx.fillRect(0,0,gw,gh);
  if(!activePreset&&!audioActive){gCtx.fillStyle='rgba(255,255,255,0.1)';gCtx.font='10px Inter,sans-serif';gCtx.textAlign='center';gCtx.textBaseline='middle';gCtx.fillText('Bir hareket şablonu seç ya da sesi aç',gw/2,gh/2);return;}
  const lines=getLines(),n=Math.max(lines.length,1),I=motionIntensity;
  const period=3.5,loopSecs=period/motionSpeed;
  if(audioActive&&analyser){analyser.getByteFrequencyData(audioData);const barW=gw/audioData.length;for(let i=0;i<audioData.length;i++){const h=(audioData[i]/255)*gh;const hue=(i/audioData.length)*120+220;gCtx.fillStyle=`hsla(${hue},80%,65%,0.6)`;gCtx.fillRect(i*barW,gh-h,barW-1,h);}return;}
  const fn=motionPresets[activePreset];if(!fn)return;
  const rc=Math.min(n,4);
  for(let ri=0;ri<rc;ri++){const alpha=ri===0?0.6:Math.max(0.08,0.18-ri*0.04);const hue=260+ri*30;gCtx.strokeStyle=`hsla(${hue},70%,70%,${alpha})`;gCtx.lineWidth=ri===0?1.5:0.8;gCtx.beginPath();for(let px=0;px<=gw;px++){const tv=(px/gw)*loopSecs+animTime-loopSecs;const cyc=(tv/period)%1;const v=fn(cyc,ri,n,I);const y=gh-((v-0.5)*gh*0.7+gh*0.5);px===0?gCtx.moveTo(px,y):gCtx.lineTo(px,y);}gCtx.stroke();}
  gCtx.strokeStyle='rgba(108,92,231,0.3)';gCtx.lineWidth=1;gCtx.setLineDash([3,3]);gCtx.beginPath();gCtx.moveTo(gw,0);gCtx.lineTo(gw,gh);gCtx.stroke();gCtx.setLineDash([]);
  const v0=fn((animTime/period)%1,0,n,I);const cy=gh-((v0-0.5)*gh*0.7+gh*0.5);
  gCtx.beginPath();gCtx.arc(gw,cy,5,0,Math.PI*2);gCtx.fillStyle='rgba(108,92,231,0.3)';gCtx.fill();
  gCtx.beginPath();gCtx.arc(gw,cy,3,0,Math.PI*2);gCtx.fillStyle='#a29bfe';gCtx.fill();
}

/* ═══════════════════ ANİMASYON DÖNGÜSÜ ═══════════════════ */

function animLoop(ts){
  if(!lastTimestamp)lastTimestamp=ts;
  const dt=Math.min((ts-lastTimestamp)/1000,0.05);
  animTime+=dt*motionSpeed;lastTimestamp=ts;
  const lines=getLines(),n=lines.length,I=motionIntensity;
  const period=3.5,cycleT=(animTime/period)%1;

  let audioScales=null;
  if(audioActive&&analyser){analyser.getByteFrequencyData(audioData);const bands=n||1;audioScales=[];const bandSize=Math.floor(audioData.length/bands);let totalLevel=0;for(let b=0;b<bands;b++){let sum=0;for(let j=b*bandSize;j<(b+1)*bandSize&&j<audioData.length;j++)sum+=audioData[j];const avg=sum/bandSize/255;totalLevel+=avg;audioScales.push(1+avg*I*1.5);}audioLevel=totalLevel/bands;if(spectrumFill)spectrumFill.style.width=(audioLevel*100)+'%';}else{if(spectrumFill)spectrumFill.style.width='0%';}

  let finalScales;
  if(audioActive&&audioScales){finalScales=lines.map((_,i)=>Math.max(0.05,(lineScales[i]||1)*(audioScales[i]||1)));}
  else{const fn=motionPresets[activePreset];if(fn){finalScales=lines.map((_,i)=>Math.max(0.05,(lineScales[i]||1)*fn(cycleT,i,n,I)));}else{finalScales=lineScales.slice();}}

  if(activePreset==='warpFlow'){
    motionSkews=lines.map((_,i)=>{
      const ph=i/Math.max(n,1)*0.4;
      const raw=(cycleT-ph+10)%1;
      return Math.sin(raw*Math.PI*2)*I*12;
    });
  } else if(activePreset==='blockIn'){
    motionSkews=lines.map((_,i)=>{
      const ph=i/Math.max(n,1)*0.7;
      const raw=((cycleT-ph+10)%1);
      const dir=i%2===0?1:-1;
      return raw<0.3?dir*(1-E.outQuint(raw/0.3))*I*20:0;
    });
  } else {
    motionSkews=[];
  }

  if(strobeEnabled){
    const beatInterval=60/strobeBpm;
    lastBeatOffset+=dt;
    if(lastBeatOffset>=beatInterval){
      lastBeatOffset=lastBeatOffset%beatInterval;
      if(Math.random()>0.4) randomColors();
      if(Math.random()>0.4) lineScales=lineScales.map(()=>0.5+Math.random()*2.0);
      if(Math.random()>0.7) wordAlign=words.map(()=>{const o=['fill','fill','left','center','right'];return o[Math.floor(Math.random()*o.length)];});
      if(Math.random()>0.7){
        const pats=['none','none','grid','dots','pixels','lines'];
        bgPattern=pats[Math.floor(Math.random()*pats.length)];
      }
      syncInputs();
      splitPhase=Math.random();
      shutterPhase=Math.random();
    }
  }

  canvas.width=canvasW;canvas.height=canvasH;

  /* canlı eğim: wordSkew'in üstüne geçici ekleniyor, çizimden sonra geri yazılıyor.
     Geri yazma korunmazsa eğim her karede birikir. */
  const savedSkew=[...wordSkew];
  if(motionSkews.length){
    for(let i=0;i<n;i++) wordSkew[i]=(savedSkew[i]||0)+(motionSkews[i]||0);
  }
  renderScene(ctx,canvasW,canvasH,finalScales,false);
  wordSkew.splice(0,wordSkew.length,...savedSkew);

  drawGraph();
  animFrame=requestAnimationFrame(animLoop);
}

function stopAnim(){
  if(animFrame){cancelAnimationFrame(animFrame);animFrame=null;}
  lastTimestamp=null;activePreset=null;motionSkews=[];
  syncInputs();draw();
}
function startPreset(preset){
  if(activePreset===preset){stopAnim();return;}
  stopAnim();
  activePreset=preset;animTime=0;lastTimestamp=null;
  syncInputs();
  animFrame=requestAnimationFrame(animLoop);
}

/* ═══════════════════ CILGIN + KARIŞTIR ═══════════════════ */

const PRESETS_LIST=Object.keys(motionPresets);
const FONTS_LIST_FN=()=>getAllFonts().map(f=>f.css);

function runCrazyStep(){
  if(!crazyMode)return;
  randomColors();
  lineScales=lineScales.map(()=>0.3+Math.random()*1.4);
  motionSpeed=0.3+Math.random()*2.5;
  motionIntensity=0.2+Math.random()*1.6;
  const p=PRESETS_LIST[Math.floor(Math.random()*PRESETS_LIST.length)];
  activePreset=p;animTime=Math.random()*10;
  if(!animFrame){lastTimestamp=null;animFrame=requestAnimationFrame(animLoop);}
  const fl=FONTS_LIST_FN();
  if(fl.length)currentFont=fl[Math.floor(Math.random()*fl.length)];
  if(Math.random()>0.5){
    const fxOpts=['shadow','glow','outline','double','glitch','chromatic','smear'];
    activeFx=fxOpts[Math.floor(Math.random()*fxOpts.length)];
    fxStrength=0.3+Math.random()*0.7;
  }else activeFx=null;
  syncInputs();
  crazyTimer=setTimeout(runCrazyStep,1500+Math.random()*1500);
}

function shuffle(){
  randomColors();const fl=FONTS_LIST_FN();
  wordFonts=words.map(()=>Math.random()>0.4?fl[Math.floor(Math.random()*fl.length)]:null);
  wordColors=words.map(()=>Math.random()>0.5?randHex():null);
  lineScales=words.map(()=>0.2+Math.random()*1.6);
  wordSkew=words.map(()=>Math.random()>0.6?Math.round((Math.random()-0.5)*30):0);
  wordCondense=words.map(()=>0.5+Math.random()*0.8);
  wordAlign=words.map(()=>{const o=['fill','fill','fill','left','center','right'];return o[Math.floor(Math.random()*o.length)];});
  const fillOpts=['solid','solid','solid','gradient','stripe'];fillMode=fillOpts[Math.floor(Math.random()*fillOpts.length)];
  if(fillMode==='gradient'){gradColor1=randHex();gradColor2=randHex();gradAngle=Math.floor(Math.random()*360);}
  const cases=['upper','lower','title','none'];textCase=cases[Math.floor(Math.random()*cases.length)];
  const pats=['none','none','grid','dots','pixels','lines'];bgPattern=pats[Math.floor(Math.random()*pats.length)];
  patOpacity=0.05+Math.random()*0.25;
  if(Math.random()>0.4){const fxOpts=['shadow','glow','outline','double','glitch','chromatic','smear'];activeFx=fxOpts[Math.floor(Math.random()*fxOpts.length)];fxStrength=0.3+Math.random()*0.7;}else{activeFx=null;}
  sidebarEnabled=Math.random()>0.65;
  currentFont=fl[Math.floor(Math.random()*fl.length)];
  rowPadPx=Math.round((Math.random()-0.3)*20);
  noiseCanvas=null;rebuildChips();syncInputs();if(!activePreset)draw();
}

/* ═══════════════════ ÇIKTI ═══════════════════ */

function escapeXml(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function buildSvgString(){
  const lines=getLines();const layout=computeLayout(lineScales);
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">`;
  svg+=`<rect width="${canvasW}" height="${canvasH}" fill="${escapeXml(bgColor)}"/>`;
  layout.forEach((row,i)=>{const color=escapeXml(wordColors[i]||textColor);const font=escapeXml(origFamily(wordFonts[i]||currentFont));const displayText=escapeXml(applyCase(row.text));const skew=wordSkew[i]?` transform="skewX(${wordSkew[i]})"`:'';svg+=`<text x="${row.xOffset+row.usableW/2}" y="${row.y+row.lineH*0.78}" text-anchor="middle" fill="${color}" font-family="${font}" font-weight="900" font-size="${row.lineH*1.1}" textLength="${row.usableW}" lengthAdjust="spacingAndGlyphs"${skew}>${displayText}</text>`;});
  svg+='</svg>';return svg;
}

function exportPNG(){
  const r=exportRes;const maxPx=8000*8000;
  if(canvasW*r*canvasH*r>maxPx){App.toast('Çıktı çok büyük ('+(canvasW*r)+'×'+(canvasH*r)+' px) — çözünürlüğü ya da tuvali küçült',3200);return;}
  const exp=document.createElement('canvas');exp.width=canvasW*r;exp.height=canvasH*r;
  const ectx=exp.getContext('2d');ectx.scale(r,r);
  renderScene(ectx,canvasW,canvasH,lineScales,true);
  const a=document.createElement('a');a.download=`kinetik-${canvasW*r}x${canvasH*r}.png`;a.href=exp.toDataURL('image/png');a.click();
}
function exportSVG(){
  const svg=buildSvgString();
  const blob=new Blob([svg],{type:'image/svg+xml'});
  const a=document.createElement('a');const svgUrl=URL.createObjectURL(blob);
  a.download=`kinetik-${canvasW}x${canvasH}.svg`;a.href=svgUrl;a.click();
  setTimeout(()=>URL.revokeObjectURL(svgUrl),5000);
}
function copySVG(){
  const svg=buildSvgString();
  navigator.clipboard.writeText(svg).then(()=>App.toast('SVG kopyalandı'),()=>App.toast('Kopyalanamadı'));
}
function recordLoop(btn){
  if(isRecording)return;
  if(!activePreset){App.toast('Önce bir hareket şablonu seç');return;}
  btn.classList.add('on');btn.textContent='Kaydediyor…';isRecording=true;
  const stream=canvas.captureStream(30);
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5000000});
  recordedChunks=[];
  recorder.ondataavailable=e=>{if(e.data.size>0)recordedChunks.push(e.data);};
  recorder.onstop=()=>{
    const blob=new Blob(recordedChunks,{type:'video/webm'});
    const a=document.createElement('a');const webmUrl=URL.createObjectURL(blob);
    a.download='kinetik-loop.webm';a.href=webmUrl;a.click();
    setTimeout(()=>URL.revokeObjectURL(webmUrl),5000);
    btn.classList.remove('on');btn.textContent='Döngüyü kaydet';isRecording=false;
  };
  recorder.start();
  const loopDuration=(3.5/motionSpeed)*1000;
  setTimeout(()=>recorder.stop(),loopDuration);
}
function toLayer(){
  if(!window.Editor||!Editor.addImage){App.toast('Katman eklenemedi');return;}
  const c=document.createElement('canvas');
  c.width=canvasW;c.height=canvasH;
  renderScene(c.getContext('2d'),canvasW,canvasH,lineScales,true);
  c._name='Kinetik';
  Editor.addImage(c);
  App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
}

/* ═══════════════════ ARAYÜZ ═══════════════════ */

function syncInputs(){for(let i=0;i<redraw.length;i++)redraw[i]();}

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
  inp.addEventListener('input',()=>{set(parseFloat(inp.value));if(!activePreset)draw();else drawGraph();});
  redraw.push(()=>{const v=get();if(String(v)!==inp.value){inp.value=v;upd();}});
  return inp;
}
function toggles(par,cls,opts,get,set){
  const box=el('div','toggles '+cls);
  const btns=[];
  opts.forEach(o=>{
    const b=el('button','toggle',o.t);b.type='button';
    if(o.title)b.title=o.title;
    b.addEventListener('click',()=>{set(o.v);});
    box.appendChild(b);btns.push({b,v:o.v});
  });
  par.appendChild(box);
  redraw.push(()=>{const cu=get();btns.forEach(x=>x.b.classList.toggle('on',x.v===cu));});
  return box;
}
function actions(par,list){
  const row=el('div','actions');
  list.forEach(o=>{
    const b=el('button',o.cls||null,o.t);b.type='button';
    b.addEventListener('click',()=>o.on(b));
    if(o.keep)o.keep(b);
    row.appendChild(b);
  });
  par.appendChild(row);
  return row;
}
function check(par,label,get,set){
  const l=el('label','chk');
  const i=document.createElement('input');i.type='checkbox';i.checked=!!get();
  l.append(i,document.createTextNode(' '+label));
  i.addEventListener('change',()=>{set(i.checked);});
  par.appendChild(l);
  redraw.push(()=>{i.checked=!!get();});
  return l;
}
function swatches(par,colors,getIdx,pick){
  const grid=el('div','ki-swatches');
  const cells=[];
  colors.forEach((c,i)=>{
    const s=el('button','ki-swatch');s.type='button';
    s.style.background=c;s.title=c;
    s.setAttribute('aria-label','Renk '+c);
    s.addEventListener('click',()=>pick(c,i));
    grid.appendChild(s);cells.push(s);
  });
  par.appendChild(grid);
  redraw.push(()=>{const a=getIdx();cells.forEach((s,i)=>s.classList.toggle('on',i===a));});
  return grid;
}

/* ---- sözcük çipleri ---- */
let chipsWrap=null,dragSrc=null;
function rebuildChips(){
  if(!chipsWrap)return;
  ensureArrays();
  chipsWrap.innerHTML='';
  words.forEach((w,i)=>{
    const chip=el('div','ki-chip');chip.draggable=true;

    const colorDot=document.createElement('input');
    colorDot.type='color';colorDot.className='ki-chip-col';
    colorDot.value=wordColors[i]||textColor;
    colorDot.title='Bu satırın rengi — sağ tık: genel renge dön';
    colorDot.addEventListener('input',e=>{wordColors[i]=e.target.value;if(!activePreset)draw();});
    colorDot.addEventListener('contextmenu',e=>{e.preventDefault();wordColors[i]=null;rebuildChips();if(!activePreset)draw();});

    const fontBadge=el('span','ki-chip-font',getFontName(wordFonts[i]));
    fontBadge.title='Tıkla: sıradaki yüz · sağ tık: genel yüze dön';
    fontBadge.addEventListener('click',e=>{e.stopPropagation();if(!wordFonts[i])wordFonts[i]=currentFont;wordFonts[i]=getNextFont(wordFonts[i]);fontBadge.textContent=getFontName(wordFonts[i]);if(!activePreset)draw();});
    fontBadge.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();wordFonts[i]=null;fontBadge.textContent='Genel';if(!activePreset)draw();});

    const span=el('span','ki-chip-text');span.contentEditable='true';span.spellcheck=false;span.textContent=w;
    span.addEventListener('input',()=>{words[i]=span.textContent.trim()||'';rebuildLines();if(!activePreset)draw();});
    span.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();span.blur();}});

    const x=el('span','ki-chip-x','×');
    x.title='Satırı sil';
    x.addEventListener('click',e=>{e.stopPropagation();words.splice(i,1);wordColors.splice(i,1);wordFonts.splice(i,1);wordSkew.splice(i,1);wordCondense.splice(i,1);wordAlign.splice(i,1);lineScales.splice(i,1);rebuildChips();rebuildLines();if(!activePreset)draw();});

    chip.append(colorDot,fontBadge,span,x);
    chip.addEventListener('dragstart',e=>{dragSrc=i;chip.classList.add('drag');e.dataTransfer.effectAllowed='move';});
    chip.addEventListener('dragend',()=>{chip.classList.remove('drag');chipsWrap.querySelectorAll('.ki-chip').forEach(c=>c.classList.remove('over'));});
    chip.addEventListener('dragover',e=>{e.preventDefault();chip.classList.add('over');});
    chip.addEventListener('dragleave',()=>chip.classList.remove('over'));
    chip.addEventListener('drop',e=>{e.preventDefault();chip.classList.remove('over');if(dragSrc===null||dragSrc===i)return;const splice=(arr,f,t)=>{const it=arr.splice(f,1)[0];arr.splice(t,0,it);};[words,wordColors,wordFonts,wordSkew,wordCondense,wordAlign,lineScales].forEach(a=>splice(a,dragSrc,i));rebuildChips();rebuildLines();if(!activePreset)draw();dragSrc=null;});
    chipsWrap.appendChild(chip);
  });
}

/* ---- yüz numuneleri ---- */
let fontPresetBox=null;
function rebuildFontPresets(){
  if(!fontPresetBox)return;
  fontPresetBox.innerHTML='';
  getAllFonts().forEach(f=>{
    const b=el('button','toggle',f.name);b.type='button';
    b.classList.toggle('on',f.css===currentFont);
    b.addEventListener('click',()=>{currentFont=f.css;rebuildFontPresets();if(!activePreset)draw();});
    fontPresetBox.appendChild(b);
  });
}

/* ---- satır payları + dönüşümler ---- */
let linesList=null,transformList=null;
function rebuildLines(){
  ensureArrays();
  const lines=getLines();
  while(lineScales.length<lines.length)lineScales.push(1);
  if(linesList){
    linesList.innerHTML='';
    lines.forEach((line,i)=>{
      const row=el('div','ki-row');
      row.appendChild(el('span','ki-rlabel',line));
      const sl=document.createElement('input');
      sl.type='range';sl.min='0.1';sl.max='1.8';sl.step='0.05';sl.value=lineScales[i];
      const out=el('span','ki-rpct');
      const pct=()=>{const tot=lineScales.reduce((a,s)=>a+(s||1),0);return Math.round((lineScales[i]||1)/tot*100)+'%';};
      out.textContent=pct();
      sl.addEventListener('input',()=>{
        lineScales[i]=parseFloat(sl.value);
        linesList.querySelectorAll('.ki-rpct').forEach((eo,j)=>{const tot=lineScales.reduce((a,s)=>a+(s||1),0);eo.textContent=Math.round((lineScales[j]||1)/tot*100)+'%';});
        if(!activePreset)draw();
      });
      row.append(sl,out);linesList.appendChild(row);
    });
  }
  if(transformList){
    transformList.innerHTML='';
    lines.forEach((line,i)=>{
      const row=el('div','ki-row');
      row.appendChild(el('span','ki-rlabel',line));
      const sk=document.createElement('input');
      sk.type='range';sk.min='-25';sk.max='25';sk.step='1';sk.value=wordSkew[i]||0;sk.title='Eğim';
      sk.addEventListener('input',()=>{wordSkew[i]=parseInt(sk.value);if(!activePreset)draw();});
      const cn=document.createElement('input');
      cn.type='range';cn.min='0.3';cn.max='1.5';cn.step='0.05';cn.value=wordCondense[i]||1;cn.title='Sıkıştırma';
      cn.addEventListener('input',()=>{wordCondense[i]=parseFloat(cn.value);if(!activePreset)draw();});
      const ab=el('div','ki-align');
      [['left','◀'],['center','▣'],['right','▶'],['fill','⬛']].forEach(([mode,icon])=>{
        const b=el('button','ki-abtn',icon);b.type='button';b.title=mode;
        b.classList.toggle('on',(wordAlign[i]||'fill')===mode);
        b.addEventListener('click',()=>{wordAlign[i]=mode;ab.querySelectorAll('.ki-abtn').forEach(o=>o.classList.remove('on'));b.classList.add('on');if(!activePreset)draw();});
        ab.appendChild(b);
      });
      row.append(sk,cn,ab);transformList.appendChild(row);
    });
  }
}

/* ---- ses ve kamera ---- */
async function toggleAudio(btn){
  if(audioActive){
    audioActive=false;btn.classList.remove('on');btn.textContent='Ses';
    if(audioSource){audioSource.disconnect();audioSource=null;}
    return;
  }
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
    analyser=audioCtx.createAnalyser();analyser.fftSize=256;
    audioData=new Uint8Array(analyser.frequencyBinCount);
    audioSource=audioCtx.createMediaStreamSource(stream);
    audioSource.connect(analyser);
    audioActive=true;btn.classList.add('on');btn.textContent='Ses — canlı';
    if(!animFrame){activePreset=activePreset||'wave';lastTimestamp=null;syncInputs();animFrame=requestAnimationFrame(animLoop);}
  }catch(err){App.toast('Mikrofon izni verilmedi');}
}
async function toggleWebcam(btn){
  if(webcamActive){
    webcamActive=false;btn.classList.remove('on');
    if(webcamStream){webcamStream.getTracks().forEach(t=>t.stop());webcamStream=null;}
    if(!activePreset&&!audioActive)draw();
    return;
  }
  try{
    webcamStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480}});
    webcamVideo.srcObject=webcamStream;
    webcamActive=true;btn.classList.add('on');
    if(!animFrame){activePreset=activePreset||'breathe';lastTimestamp=null;syncInputs();animFrame=requestAnimationFrame(animLoop);}
  }catch(err){App.toast('Kamera izni verilmedi');}
}

/* ═══════════════════ ALAN VE PANEL ═══════════════════ */

function buildPane(){
  const stage=$('stage');if(!stage)return;
  pane=el('div','ki-pane');pane.id='kiPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="ki-wrap">'+
      '<div class="ki-board" id="kiBoard">'+
        '<video id="kiVideo" autoplay playsinline muted></video>'+
        '<canvas id="kiCv" width="500" height="500" role="img" '+
          'aria-label="Kinetik yazı tuvali"></canvas>'+
        '<canvas class="ki-warp" id="kiWarp"></canvas>'+
      '</div>'+
      '<div class="ki-motion">'+
        '<span class="ki-mlabel">Hareket</span>'+
        '<div class="ki-presets" id="kiPresets"></div>'+
        '<div class="ki-macts" id="kiMacts"></div>'+
      '</div>'+
      '<div class="ki-spectrum"><div id="kiSpec"></div></div>'+
      '<div class="ki-graph"><canvas id="kiGraph"></canvas></div>'+
      '<p class="ki-hint">Izgara açıkken tuvalin üstüne tıklayıp sürükleyerek '+
        'bükebilirsin · <span id="kiRes">500 × 500</span></p>'+
      '<div class="ki-acts">'+
        '<button class="ki-big" id="kiPng" type="button">PNG indir</button>'+
        '<button class="ki-big" id="kiSvg" type="button">SVG indir</button>'+
        '<button class="ki-big" id="kiCopy" type="button">SVG kopyala</button>'+
        '<button class="ki-big" id="kiRec" type="button">Döngüyü kaydet</button>'+
        '<button class="ki-big" id="kiLayer" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);

  canvas=$('kiCv');ctx=canvas.getContext('2d');
  graphCanvas=$('kiGraph');gCtx=graphCanvas.getContext('2d');
  spectrumFill=$('kiSpec');
  warpOverlay=$('kiWarp');warpCtx=warpOverlay.getContext('2d');
  webcamVideo=$('kiVideo');canvasWrap=$('kiBoard');

  /* hareket şablonları */
  const pb=$('kiPresets');
  const pbtns=[];
  PRESET_NAMES.forEach(p=>{
    const b=el('button','ki-pbtn',p.t);b.type='button';
    b.addEventListener('click',()=>startPreset(p.v));
    pb.appendChild(b);pbtns.push({b,v:p.v});
  });
  redraw.push(()=>pbtns.forEach(x=>x.b.classList.toggle('on',x.v===activePreset)));

  const ma=$('kiMacts');
  let audioBtn=null,maskBtn=null,crazyBtn=null,stopBtn=null;
  const mk=(cls,text,on)=>{const b=el('button','ki-mbtn'+(cls?' '+cls:''),text);b.type='button';b.addEventListener('click',()=>on(b));ma.appendChild(b);return b;};
  audioBtn=mk('ki-audio','Ses',toggleAudio);
  maskBtn=mk('ki-mask','Kamera maskesi',toggleWebcam);
  crazyBtn=mk('ki-crazy','Çılgın',b=>{crazyMode=!crazyMode;b.classList.toggle('on',crazyMode);if(crazyMode)runCrazyStep();else clearTimeout(crazyTimer);});
  mk('','Karıştır',()=>shuffle());
  stopBtn=mk('ki-stop','Durdur',()=>stopAnim());
  redraw.push(()=>{
    stopBtn.style.display=(activePreset||animFrame)?'':'none';
    maskBtn.classList.toggle('on',webcamActive);
    audioBtn.classList.toggle('on',audioActive);
    if(webcamVideo)webcamVideo.style.display=webcamActive?'':'none';
    const r=$('kiRes');if(r)r.textContent=canvasW+' × '+canvasH;
  });

  $('kiPng').addEventListener('click',exportPNG);
  $('kiSvg').addEventListener('click',exportSVG);
  $('kiCopy').addEventListener('click',copySVG);
  $('kiRec').addEventListener('click',e=>recordLoop(e.currentTarget));
  $('kiLayer').addEventListener('click',toLayer);

  /* büküm sürükleme */
  let warpDragging=null;
  warpOverlay.addEventListener('mousedown',e=>{
    if(!warpEnabled)return;
    const rect=warpOverlay.getBoundingClientRect();
    const mx=(e.clientX-rect.left)/rect.width,my=(e.clientY-rect.top)/rect.height;
    const existing=warpPoints.findIndex(wp=>{const dx=wp.x-mx,dy=wp.y-my;return Math.sqrt(dx*dx+dy*dy)<0.04;});
    if(existing>=0){warpDragging=existing;}
    else{warpPoints.push({x:mx,y:my,dx:0,dy:0});warpDragging=warpPoints.length-1;}
    drawWarpOverlay();
  });
  warpOverlay.addEventListener('mousemove',e=>{
    if(warpDragging===null)return;
    const rect=warpOverlay.getBoundingClientRect();
    const mx=(e.clientX-rect.left)/rect.width,my=(e.clientY-rect.top)/rect.height;
    warpPoints[warpDragging].dx=mx-warpPoints[warpDragging].x;
    warpPoints[warpDragging].dy=my-warpPoints[warpDragging].y;
    drawWarpOverlay();
    if(!activePreset)draw();
  });
  warpOverlay.addEventListener('mouseup',()=>{warpDragging=null;});
  warpOverlay.addEventListener('mouseleave',()=>{warpDragging=null;});
}

function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel ki-panel');panel.id='kiPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 içerik ---- */
  const s1=block(panel,'Kinetik <small>sözcükler satır satır</small>');
  s1.appendChild(el('p','note','Her sözcük bir satır; satırlar tuvali yukarıdan '+
    'aşağıya paylaşıyor. Çipi sürükleyerek sıra değiştir, yazıya tıklayıp düzenle.'));
  chipsWrap=el('div','ki-chips');s1.appendChild(chipsWrap);
  actions(s1,[{t:'+ Satır ekle',on:()=>{words.push('YENİ');ensureArrays();rebuildChips();rebuildLines();if(!activePreset)draw();}}]);

  s1.appendChild(el('p','sub','Yazı tipi'));
  fontPresetBox=el('div','toggles t4 ki-fonts');s1.appendChild(fontPresetBox);
  const fi=document.createElement('input');
  fi.type='file';fi.accept='.ttf,.otf,.woff,.woff2';fi.multiple=true;fi.hidden=true;fi.id='kiFont';
  fi.addEventListener('change',e=>{const fs=[...e.target.files];e.target.value='';addFontFiles(fs);});
  s1.appendChild(fi);
  actions(s1,[{t:'Yazı tipi yükle ↑',on:()=>fi.click()}]);

  s1.appendChild(el('p','sub','Harf kipi'));
  toggles(s1,'t5',[{v:'upper',t:'ABC'},{v:'lower',t:'abc'},{v:'title',t:'Abc'},{v:'alt',t:'aBc'},{v:'none',t:'Olduğu gibi'}],
    ()=>textCase,v=>{textCase=v;syncInputs();if(!activePreset)draw();});

  /* ---- 02 çerçeve ---- */
  const s2=block(panel,'Çerçeve <small>oran ve boşluk</small>');
  toggles(s2,'t3',[
    {v:'500x500',t:'1:1'},{v:'500x625',t:'4:5'},{v:'500x889',t:'9:16'},
    {v:'700x467',t:'3:2'},{v:'700x394',t:'16:9'},{v:'889x500',t:'4:3'}
  ],()=>canvasW+'x'+canvasH,v=>{const[a,b]=v.split('x').map(Number);canvasW=a;canvasH=b;noiseCanvas=null;syncInputs();if(!activePreset)draw();});
  actions(s2,[{t:'⇄ Genişlik/yükseklik takas',on:()=>{const t=canvasW;canvasW=canvasH;canvasH=t;noiseCanvas=null;syncInputs();if(!activePreset)draw();}}]);
  slider(s2,'Genişlik','kiW',200,1200,10,()=>canvasW,v=>{canvasW=v;noiseCanvas=null;},v=>Math.round(v)+'px');
  slider(s2,'Yükseklik','kiH',200,1200,10,()=>canvasH,v=>{canvasH=v;noiseCanvas=null;},v=>Math.round(v)+'px');
  slider(s2,'Harf aralığı','kiLs',-0.05,0.25,0.005,()=>letterSpacing,v=>{letterSpacing=v;},v=>v.toFixed(3));
  slider(s2,'Satır boşluğu','kiRp',-20,40,1,()=>rowPadPx,v=>{rowPadPx=parseInt(v);},v=>Math.round(v)+'px');

  /* ---- 03 renk ---- */
  const s3=block(panel,'Renk <small>arka plan ve yazı</small>');
  s3.appendChild(el('p','sub','Arka plan'));
  swatches(s3,BG_PRESETS,()=>activeBgIdx,(c,i)=>{bgColor=c;activeBgIdx=i;noiseCanvas=null;syncInputs();if(!activePreset)draw();});
  const bgRow=el('div','colorrow');
  const bgIn=document.createElement('input');bgIn.type='color';bgIn.value=bgColor;
  bgIn.addEventListener('input',()=>{bgColor=bgIn.value;activeBgIdx=-1;noiseCanvas=null;syncInputs();if(!activePreset)draw();});
  bgRow.append(bgIn,el('span',null,'Arka plan rengi'));s3.appendChild(bgRow);
  redraw.push(()=>{if(bgIn.value!==bgColor)bgIn.value=bgColor;});

  s3.appendChild(el('p','sub','Yazı'));
  swatches(s3,TEXT_PRESETS,()=>activeTextIdx,(c,i)=>{textColor=c;activeTextIdx=i;syncInputs();if(!activePreset)draw();});
  const txRow=el('div','colorrow');
  const txIn=document.createElement('input');txIn.type='color';txIn.value=textColor;
  txIn.addEventListener('input',()=>{textColor=txIn.value;activeTextIdx=-1;syncInputs();if(!activePreset)draw();});
  txRow.append(txIn,el('span',null,'Yazı rengi'));s3.appendChild(txRow);
  redraw.push(()=>{if(txIn.value!==textColor)txIn.value=textColor;});

  actions(s3,[
    {t:'⟳ Rastgele',on:()=>randomColors()},
    {t:'↔ Takas',on:()=>{const t=bgColor;bgColor=textColor;textColor=t;activeBgIdx=-1;activeTextIdx=-1;noiseCanvas=null;syncInputs();if(!activePreset)draw();}}
  ]);

  /* ---- 04 satır payları ---- */
  const s4=block(panel,'Satır payları <small>hangi satır ne kadar yer kaplıyor</small>');
  linesList=el('div','ki-list');s4.appendChild(linesList);
  actions(s4,[{t:'Hepsini sıfırla',on:()=>{lineScales=lineScales.map(()=>1);rebuildLines();draw();}}]);

  /* ---- 05 dönüşümler ---- */
  const s5=block(panel,'Dönüşümler <small>eğim · sıkıştırma · hizalama</small>');
  s5.appendChild(el('p','note','Satır başına: eğim (−25…25°), yatay sıkıştırma '+
    've hizalama. <b>⬛</b> satırı kutuya gerer (varsayılan).'));
  transformList=el('div','ki-list');s5.appendChild(transformList);
  actions(s5,[{t:'Hepsini sıfırla',on:()=>{wordSkew=wordSkew.map(()=>0);wordCondense=wordCondense.map(()=>1);wordAlign=wordAlign.map(()=>'fill');rebuildLines();if(!activePreset)draw();}}]);

  /* ---- 06 dolgu ---- */
  const s6=block(panel,'Yazı dolgusu');
  toggles(s6,'t3',[{v:'solid',t:'Düz'},{v:'gradient',t:'Geçiş'},{v:'stripe',t:'Çizgili'}],
    ()=>fillMode,v=>{fillMode=v;syncInputs();if(!activePreset)draw();});
  const gradBox=el('div');s6.appendChild(gradBox);
  const g1=el('div','colorrow');
  const g1i=document.createElement('input');g1i.type='color';g1i.value=gradColor1;
  g1i.addEventListener('input',()=>{gradColor1=g1i.value;if(!activePreset)draw();});
  g1.append(g1i,el('span',null,'Geçiş başı'));gradBox.appendChild(g1);
  const g2=el('div','colorrow');
  const g2i=document.createElement('input');g2i.type='color';g2i.value=gradColor2;
  g2i.addEventListener('input',()=>{gradColor2=g2i.value;if(!activePreset)draw();});
  g2.append(g2i,el('span',null,'Geçiş sonu'));gradBox.appendChild(g2);
  slider(gradBox,'Geçiş açısı','kiGa',0,360,1,()=>gradAngle,v=>{gradAngle=parseInt(v);},v=>Math.round(v)+'°');
  const stripeBox=el('div');s6.appendChild(stripeBox);
  slider(stripeBox,'Çizgi kalınlığı','kiSw',2,30,1,()=>stripeWidth,v=>{stripeWidth=v;},v=>Math.round(v)+'px');
  slider(stripeBox,'Çizgi açısı','kiSa',0,180,5,()=>stripeAngle,v=>{stripeAngle=v;},v=>Math.round(v)+'°');
  redraw.push(()=>{
    gradBox.hidden=fillMode!=='gradient';
    stripeBox.hidden=fillMode!=='stripe';
    if(g1i.value!==gradColor1)g1i.value=gradColor1;
    if(g2i.value!==gradColor2)g2i.value=gradColor2;
  });

  /* ---- 07 arka plan deseni ---- */
  const s7=block(panel,'Arka plan deseni');
  toggles(s7,'t3',[{v:'none',t:'Yok'},{v:'grid',t:'Izgara'},{v:'dots',t:'Nokta'},
    {v:'noise',t:'Gürültü'},{v:'pixels',t:'Piksel'},{v:'lines',t:'Çizgi'}],
    ()=>bgPattern,v=>{bgPattern=v;syncInputs();if(!activePreset)draw();});
  slider(s7,'Desen opaklığı','kiPo',0,1,0.05,()=>patOpacity,v=>{patOpacity=v;},v=>v.toFixed(2));
  slider(s7,'Desen ölçeği','kiPs',0.5,4,0.1,()=>patScale,v=>{patScale=v;},v=>v.toFixed(1)+'×');

  /* ---- 08 kenar yazısı ---- */
  const s8=block(panel,'Kenar yazısı');
  check(s8,'Kenar bandını aç',()=>sidebarEnabled,v=>{sidebarEnabled=v;syncInputs();if(!activePreset)draw();});
  toggles(s8,'t2',[{v:'left',t:'Sol'},{v:'right',t:'Sağ'}],()=>sidebarPos,v=>{sidebarPos=v;syncInputs();if(!activePreset)draw();});
  const stc=el('div','ctl');
  const stl=el('label',null,'<span>Kenar yazısı</span>');stl.setAttribute('for','kiSide');
  const sti=document.createElement('input');sti.type='text';sti.id='kiSide';sti.className='num';sti.value=sidebarText;
  sti.addEventListener('input',()=>{sidebarText=sti.value;if(!activePreset)draw();});
  stc.append(stl,sti);s8.appendChild(stc);
  redraw.push(()=>{if(sti.value!==sidebarText)sti.value=sidebarText;});
  slider(s8,'Bant genişliği','kiSwd',20,80,2,()=>sidebarWidth,v=>{sidebarWidth=v;},v=>Math.round(v)+'px');

  /* ---- 09 efektler ---- */
  const s9=block(panel,'Efektler <small>yazı katmanına</small>');
  s9.appendChild(el('p','note','Efekt yalnız yazıya uygulanıyor, arka plana değil. '+
    'Aynı anda tek efekt; seçili olana bir daha basınca kapanır.'));
  toggles(s9,'t4',[{v:'shadow',t:'Gölge'},{v:'glow',t:'Hale'},{v:'outline',t:'Kontur'},
    {v:'double',t:'İkiz'},{v:'glitch',t:'Bozulma'},{v:'chromatic',t:'Renk kayması'},
    {v:'smear',t:'Sürgü'}],
    ()=>activeFx,v=>{activeFx=(activeFx===v)?null:v;syncInputs();if(!activePreset)draw();});
  slider(s9,'Efekt gücü','kiFx',0,1,0.05,()=>fxStrength,v=>{fxStrength=v;},v=>v.toFixed(2));

  /* ---- 10 stroboskop ---- */
  const s10=block(panel,'Stroboskop <small>vuruşta her şeyi değiştir</small>');
  s10.appendChild(el('p','note','Açıkken her vuruşta renk, satır payları, hizalama '+
    've desen rastgele yenilenir. Sahne süzgeçleri vuruştan bağımsız çalışır.'));
  check(s10,'MatchCut açık',()=>strobeEnabled,v=>{
    strobeEnabled=v;syncInputs();
    if(strobeEnabled&&!animFrame){lastTimestamp=null;animFrame=requestAnimationFrame(animLoop);}
  });
  slider(s10,'Tempo','kiBpm',40,240,5,()=>strobeBpm,v=>{strobeBpm=parseInt(v);},v=>Math.round(v)+' BPM');
  s10.appendChild(el('p','sub','Sahne süzgeçleri'));
  const scBox=el('div','toggles t3');
  const scBtns=[];
  [['shutter','Panjur'],['split','Yarık'],['bugEye','Böcek gözü']].forEach(([v,t])=>{
    const b=el('button','toggle',t);b.type='button';
    b.addEventListener('click',()=>{if(activeScenes.has(v))activeScenes.delete(v);else activeScenes.add(v);syncInputs();if(!activePreset)draw();});
    scBox.appendChild(b);scBtns.push({b,v});
  });
  s10.appendChild(scBox);
  redraw.push(()=>scBtns.forEach(x=>x.b.classList.toggle('on',activeScenes.has(x.v))));

  /* ---- 11 ızgara ve büküm ---- */
  const s11=block(panel,'Izgara ve büküm');
  s11.appendChild(el('p','note','Izgara açıkken tuvale tıkla, tutamağı sürükle. '+
    'Önizleme ızgarası ile çıktının bükümü <b>kasıtlı olarak farklı</b> — özgünde de öyle.'));
  check(s11,'Izgarayı aç',()=>warpEnabled,v=>{warpEnabled=v;warpOverlay.classList.toggle('on',warpEnabled);syncInputs();drawWarpOverlay();});
  actions(s11,[{t:'Bükümü sıfırla',on:()=>{warpPoints=[];drawWarpOverlay();if(!activePreset)draw();}}]);
  slider(s11,'Izgara opaklığı','kiWo',0,1,0.05,()=>warpOpacity,v=>{warpOpacity=v;drawWarpOverlay();},v=>v.toFixed(2));

  /* ---- 12 çıktı ---- */
  const s12=block(panel,'Çıktı <small>çözünürlük</small>');
  s12.appendChild(el('p','note','PNG tuvalin katı olarak çıkar. SVG sadeleştirilmiş '+
    'bir sürüm: satır başına tek yazı, harf aralığı/dolgu/efekt/desen girmez — '+
    'özgünün bilinçli kararı, aynen korundu.'));
  toggles(s12,'t4',[{v:1,t:'1×'},{v:3,t:'3×'},{v:5,t:'5×'},{v:10,t:'10×'}],
    ()=>exportRes,v=>{exportRes=v;syncInputs();});

  /* ---- 13 hareket ---- */
  const s13=block(panel,'Hareket <small>hız ve şiddet</small>');
  slider(s13,'Hız','kiSpd',0.1,3,0.05,()=>motionSpeed,v=>{motionSpeed=v;},v=>v.toFixed(2)+'×');
  slider(s13,'Şiddet','kiInt',0.1,2,0.05,()=>motionIntensity,v=>{motionIntensity=v;},v=>v.toFixed(2));
}

/* ═══════════════════ KABUK BAĞLANTISI ═══════════════════ */

function onKey(e){
  if(Shell.tool!=='kinetik')return;
  const t=e.target;
  if(t&&(/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable))return;
  if(e.code==='Space'){e.preventDefault();if(activePreset||animFrame)stopAnim();else startPreset('wave');}
  if(e.code==='KeyR'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();randomColors();}
  if(e.code==='KeyS'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();shuffle();}
}

function build(){
  if(built)return;
  built=true;
  buildPane();buildPanel();
  rebuildChips();rebuildFontPresets();rebuildLines();syncInputs();
  draw();
  /* yüzler inmeden ölçülen satır kayık çıkıyor — hazır olunca bir daha çiz */
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(!activePreset)draw();});
  document.addEventListener('keydown',onKey);
}

/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar */
function sync(tool){
  if(!built){
    if(tool!=='kinetik')return;
    build();
  }
  const on=tool==='kinetik';
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    syncInputs();
    if(!activePreset)draw();
  }else{
    /* alandan çıkınca canlı iş dursun: kare döngüsü, çılgın kipi, kamera */
    if(animFrame){cancelAnimationFrame(animFrame);animFrame=null;lastTimestamp=null;}
    if(crazyMode){crazyMode=false;clearTimeout(crazyTimer);}
    if(webcamActive&&webcamStream){webcamStream.getTracks().forEach(t=>t.stop());webcamStream=null;webcamActive=false;}
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
  }
}

window.Kinetik={sync,
  /* testler için: motor parçaları doğrudan çağrılabilsin.
     _set TAM durum yazar (halo dersi 2): test her turda hepsini vermeli. */
  _build:build,_draw:draw,_render:renderScene,_layout:computeLayout,_svg:buildSvgString,
  _cv:()=>canvas,_presets:motionPresets,_E:E,_fonts:ALL_FONTS,_case:applyCase,
  /* testin iki motoru aynı adımla sürmesi için: tek kare, sonra kuyruğu boşalt */
  _animLoop:ts=>{animLoop(ts);if(animFrame){cancelAnimationFrame(animFrame);animFrame=null;}},
  _preset:p=>{activePreset=p;},
  _strobe:(on,bpm,off)=>{strobeEnabled=on;if(bpm!=null)strobeBpm=bpm;if(off!=null)lastBeatOffset=off;},
  _lastTs:v=>{lastTimestamp=v;},
  _skews:()=>motionSkews.slice(),
  _randomColors:randomColors,_shuffle:shuffle,
  /* testin durumu geri okuması için — rastgele yollar (renk, karıştır, vuruş)
     ancak iki tarafın durumu karşılaştırılabilirse sınanabiliyor */
  _get:()=>({words:words.slice(),wordColors:wordColors.slice(),wordFonts:wordFonts.slice(),
    wordSkew:wordSkew.slice(),wordCondense:wordCondense.slice(),wordAlign:wordAlign.slice(),
    lineScales:lineScales.slice(),canvasW,canvasH,bgColor,textColor,letterSpacing,rowPadPx,
    currentFont,textCase,fillMode,gradColor1,gradColor2,gradAngle,stripeWidth,stripeAngle,
    bgPattern,patOpacity,patScale,sidebarEnabled,sidebarText,sidebarPos,sidebarWidth,
    activeFx,fxStrength,activeScenes:[...activeScenes].sort(),splitPhase,shutterPhase,
    motionSpeed,motionIntensity,animTime,exportRes,activePreset,
    activeBgIdx,activeTextIdx,lastBeatOffset}),
  _lum:hexLum,_contrast:contrast,_hsl:hslToHex,_fx:applyFx,_warp:applyWarp,
  _noise:{get:()=>noiseData,set:a=>{noiseData=a;}},
  _set:o=>{
    if('words'in o)words=o.words.slice();
    if('wordColors'in o)wordColors=o.wordColors.slice();
    if('wordFonts'in o)wordFonts=o.wordFonts.slice();
    if('wordSkew'in o)wordSkew=o.wordSkew.slice();
    if('wordCondense'in o)wordCondense=o.wordCondense.slice();
    if('wordAlign'in o)wordAlign=o.wordAlign.slice();
    if('lineScales'in o)lineScales=o.lineScales.slice();
    if('canvasW'in o)canvasW=o.canvasW;
    if('canvasH'in o)canvasH=o.canvasH;
    if('bgColor'in o)bgColor=o.bgColor;
    if('textColor'in o)textColor=o.textColor;
    if('letterSpacing'in o)letterSpacing=o.letterSpacing;
    if('rowPadPx'in o)rowPadPx=o.rowPadPx;
    if('currentFont'in o)currentFont=o.currentFont;
    if('textCase'in o)textCase=o.textCase;
    if('fillMode'in o)fillMode=o.fillMode;
    if('gradColor1'in o)gradColor1=o.gradColor1;
    if('gradColor2'in o)gradColor2=o.gradColor2;
    if('gradAngle'in o)gradAngle=o.gradAngle;
    if('stripeWidth'in o)stripeWidth=o.stripeWidth;
    if('stripeAngle'in o)stripeAngle=o.stripeAngle;
    if('bgPattern'in o)bgPattern=o.bgPattern;
    if('patOpacity'in o)patOpacity=o.patOpacity;
    if('patScale'in o)patScale=o.patScale;
    if('sidebarEnabled'in o)sidebarEnabled=o.sidebarEnabled;
    if('sidebarText'in o)sidebarText=o.sidebarText;
    if('sidebarPos'in o)sidebarPos=o.sidebarPos;
    if('sidebarWidth'in o)sidebarWidth=o.sidebarWidth;
    if('activeFx'in o)activeFx=o.activeFx;
    if('fxStrength'in o)fxStrength=o.fxStrength;
    if('activeScenes'in o)activeScenes=new Set(o.activeScenes);
    if('splitPhase'in o)splitPhase=o.splitPhase;
    if('shutterPhase'in o)shutterPhase=o.shutterPhase;
    if('warpPoints'in o)warpPoints=o.warpPoints.map(p=>({...p}));
    if('motionSpeed'in o)motionSpeed=o.motionSpeed;
    if('motionIntensity'in o)motionIntensity=o.motionIntensity;
    if('animTime'in o)animTime=o.animTime;
    if('exportRes'in o)exportRes=o.exportRes;
    noiseCanvas=null;
    if(built){rebuildChips();rebuildLines();syncInputs();}
  }};
})();
