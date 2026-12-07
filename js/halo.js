/* POSTER — hale: yazıyı eritip çevresine ısıl bir hale basar.

   Yazı önce görünmez bir 2B tuvale beyaz maske olarak çiziliyor. Maske WebGL'e
   geçiyor ve orada bir geri besleme zinciri dönüyor: bir fırça ısı alanına ısı
   enjekte ediyor, ısı alanı komşularına yayılıp çürüyor, "goo" alanı ısıyı
   geciktirerek takip ediyor (yükselme/oturma zarfı), goo maskeyi bulanıklaştırıp
   aşağı sarkıtıp eşikliyor — erime bu. Sonra erimiş maskenin üç ayrı yarıçapta
   bulanık kopyası bir palete eşlenip hale olarak basılıyor.

   Fırça üç yerden gelebiliyor: elle (işaretçi), otomatik (zamanın saf
   fonksiyonu olan bir gezinme) ya da sözcük taraması (harf/sözcük/satır
   kutularını sırayla ya da karışık ısıtan 1–4 "ses").

   Dışarıdan birebir taşınan bir araç (kaynak kullanıcının kendi deposu, marfo).
   Özgün kaynak `tools/marfo/halo/`, söküm ve doğrulama `tools/marfo/halo/ANALIZ.md`.

   Motor özgün kaynaktan harfi harfine aynı: altı shader'ın metni, render
   hedeflerinin boyutları, bulanıklaştırmanın geçiş sayısı, ısı ve goo adımları,
   yazı maskesi (satır dengeleme, punto oturtma, harf harf yazım), yoğunluk
   ızgarası, sözcük taramasının zaman çizgisi, karıştırıcının bantları ve GIF
   yazıcısı — aynı girdi aynı pikseli veriyor. Değişen yalnız kabuk: değerler
   DOM'dan değil `st`'den okunuyor, arayüz POSTER'ın sağ paneli ve Türkçe,
   çıktıya "katmana ekle" eklendi. Özgünün kenar çubuğu, akordeonu, teması ve
   "gelişmiş denetimleri gizle" anahtarı alınmadı — POSTER'ın kendi paneli var,
   40 denetim onun başlıkları altında duruyor. (Özgünde de gizli denetimler
   bağlı ve canlı kalıyordu, yani bu çıktıyı değiştirmiyor.)

   POSTER'ın `js/gif.js`'i BİLE BİLE kullanılmadı: onun nicemleyicisi 5 bitlik
   histogram üstünde medyan kesim + k-ortalama, halo'nunki ham örnekler üstünde
   k-ortalamasız medyan kesim. Aynı karelerden başka palet, başka bayt çıkar.
   Birebirlik istendiği için halo'nun yazıcısı olduğu gibi burada.

   Kendi çalışma alanı olan bir araç (bkz. js/stone.js, js/cut.js, js/tessera.js):
   POSTER'ın rayı ve katman paneli bu alanda susar, belgeye kendiliğinden dokunmaz.

   Yazı tipleri: özgün altı yüzü Google'dan çekiyordu, biz projeden sunuyoruz —
   css/halofonts.css (üretilen: tools/get-halofonts.py). Yüzler kendi ad alanında
   ('… Halo'): beşini POSTER'ın tipografi aracı zaten kendi adıyla tanıtıyor ve
   aynı ada ileride başka bir ağırlık eklenirse bu aracın çıktısı sessizce kayar.
   Yüz gelmezse yazı maskesi kayıyor, maske de bütün karenin girdisi.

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

/* ================================================================
   SABİTLER (özgünle birebir — src/state.js)
   ================================================================ */

/* Altı yüz. Anahtarlar özgünle aynı (motor `fontWeight`'te bu adlara bakıyor),
   aile adları kendi ad alanında. @font-face'ler: css/halofonts.css. */
const FONT_OPTIONS={
  'Archivo Black':'"Archivo Black Halo", sans-serif',
  Anton:'"Anton Halo", sans-serif',
  'League Spartan':'"League Spartan Halo", sans-serif',
  'Inter Black':'"Inter Halo", sans-serif',
  'Space Grotesk':'"Space Grotesk Halo", sans-serif',
  'Bebas Neue':'"Bebas Neue Halo", sans-serif'
};
/* yüzleri önceden yükletmek için: ağırlıklar özgünle birebir */
const FONT_LOAD_DESCRIPTORS={
  'Archivo Black':'400 100px "Archivo Black Halo"',
  Anton:'400 100px "Anton Halo"',
  'League Spartan':'900 100px "League Spartan Halo"',
  'Inter Black':'900 100px "Inter Halo"',
  'Space Grotesk':'700 100px "Space Grotesk Halo"',
  'Bebas Neue':'400 100px "Bebas Neue Halo"'
};
/* panelde gösterilecek adlar — anahtarlar değişmiyor, yalnız etiket Türkçe açıklamalı */
const FONT_LABELS={
  'Archivo Black':'Archivo Black (kalın grotesk)',
  Anton:'Anton (sıkı başlık)',
  'League Spartan':'League Spartan (geometrik)',
  'Inter Black':'Inter Black (nötr)',
  'Space Grotesk':'Space Grotesk (teknik)',
  'Bebas Neue':'Bebas Neue (ince uzun)'
};

/* dört duraklı ısıl rampa: uzak · dış · iç · sıcak */
const PALETTES={
  acid:['#22b7e8','#11a47d','#ffe929','#fff8d4'],
  magenta:['#f229c2','#ff315c','#ff5725','#ffd17b'],
  cyanPink:['#20c5ef','#16a4bf','#ff4aa5','#fff0f8']
};
const PALETTE_LABELS={acid:'Asit konturu',magenta:'Magenta ısı',cyanPink:'Camgöbeği pembe'};

const DEFAULTS=Object.freeze({
  text:'Good\nexperiences\ndon’t happen\nby accident.\nThey are\ndesigned.',
  font:'Archivo Black',
  customFont:'',
  fontScale:1.17,
  tracking:-0.08,
  leading:0.78,
  align:'center',
  uppercase:true,
  textColor:'#4a4a4a',
  mode:'auto',
  scanUnit:'word',
  scanOrder:'sequence',
  scanVoices:2,
  scanRhythm:0.5,
  paused:false,
  brushSize:0.13,
  brushEdgeBlur:0.97,
  heatStrength:1.5,
  heatSustain:0.05,
  trail:0.95,
  autoSpeed:0.53,
  wobble:0.59,
  contourWidth:0.59,
  glowRadius:0.81,
  gooAmount:0.88,
  gooSpread:0.65,
  gooViscosity:0.8,
  gooThreshold:0.62,
  gooDissolve:0.82,
  gooRise:0.05,
  gooDwell:0.2,
  densityBias:0.89,
  coreColorization:0,
  effectIntensity:1.13,
  paletteName:'acid',
  palette:PALETTES.acid,
  grain:0.14,
  grainSize:2,
  misregistration:0,
  backgroundColor:'#f4f2ec',
  paperTint:'#f4f2ec',
  aspect:1.7778,
  exportHeight:2400,
  duration:4
});

/* ---------------- durum ---------------- */
const st=JSON.parse(JSON.stringify(DEFAULTS));
function resetState(){
  const fresh=JSON.parse(JSON.stringify(DEFAULTS));
  Object.keys(st).forEach(k=>{delete st[k];});
  Object.assign(st,fresh);
}
function applyPalette(name){
  st.paletteName=name;
  st.palette=PALETTES[name].slice();
}

/* ================================================================
   MATEMATİK (özgünle birebir — src/math.js)
   ================================================================ */
const clamp=(value,minimum=0,maximum=1)=>Math.min(maximum,Math.max(minimum,value));
const smoothstep=(edge0,edge1,value)=>{
  const position=clamp((value-edge0)/(edge1-edge0||1e-6));
  return position*position*(3-2*position);
};
const triangleWave=phase=>1-Math.abs((phase%2+2)%2-1);
function hexToRgb(hex){
  const value=hex.replace('#','');
  return [0,2,4].map(index=>parseInt(value.slice(index,index+2),16)/255);
}
function paletteCss(colors){
  const stops=colors.map((color,index)=>color+' '+(index*100/(colors.length-1))+'%');
  return 'linear-gradient(90deg, '+stops.join(', ')+')';
}
/* otomatik gezinme: x üçgen dalgayla gidip geliyor, y sinüsle salınıyor.
   Saf zaman fonksiyonu — GIF'in ekranda göreneni tekrar etmesi buna bağlı. */
function autoBrushAt(time,bounds,speed,wobble){
  const cycle=time*speed*0.32;
  const x=bounds.left+triangleWave(cycle)*(bounds.right-bounds.left);
  const centerY=(bounds.top+bounds.bottom)*0.5;
  const rangeY=(bounds.bottom-bounds.top)*0.42*wobble;
  const y=centerY+Math.sin(time*speed*1.37)*rangeY;
  return {x:clamp(x),y:clamp(y)};
}

/* ================================================================
   YOĞUNLUK IZGARASI (özgünle birebir — src/density.js)
   ================================================================ */
const DEFAULT_COLUMNS=96;
function densityGridSize(width,height,columns=DEFAULT_COLUMNS){
  const gridColumns=Math.max(2,Math.min(columns,Math.round(width)));
  const gridRows=Math.max(2,Math.round(gridColumns*height/width));
  return {columns:gridColumns,rows:gridRows};
}
/* maske beyaz üstüne şeffaf çiziliyor, yani mürekkep örtüsünü tek başına alfa taşıyor */
function densityFromPixels(pixels,columns,rows){
  const values=new Float32Array(columns*rows);
  for(let index=0;index<values.length;index+=1){
    values[index]=pixels[index*4+3]/255;
  }
  return {values,columns,rows};
}

/* ================================================================
   YAZI MASKESİ (özgünle birebir — src/text-mask.js)
   ================================================================ */
const maskCanvas=document.createElement('canvas');
const mctx=maskCanvas.getContext('2d',{alpha:true});
const densityCanvas=document.createElement('canvas');
const dctx=densityCanvas.getContext('2d',{alpha:true,willReadFrequently:true});

/* Bitmiş maskeyi küçültmek mümkün olan en ucuz kutu süzgeci; sonuç aynı zamanda
   bir eğim haritası — parlak hücreler kalabalık mürekkep kümeleri. */
function buildDensity(width,height){
  const g=densityGridSize(width,height);
  densityCanvas.width=g.columns;
  densityCanvas.height=g.rows;
  dctx.clearRect(0,0,g.columns,g.rows);
  dctx.imageSmoothingEnabled=true;
  dctx.imageSmoothingQuality='high';
  dctx.drawImage(maskCanvas,0,0,g.columns,g.rows);
  const pixels=dctx.getImageData(0,0,g.columns,g.rows).data;
  return {canvas:densityCanvas,grid:densityFromPixels(pixels,g.columns,g.rows)};
}
function fontStack(){
  return st.customFont?'"'+st.customFont+'", sans-serif':FONT_OPTIONS[st.font];
}
function fontWeight(){
  if(st.customFont)return 400;
  if(st.font==='Space Grotesk')return 700;
  return ['Inter Black','League Spartan'].indexOf(st.font)>=0?900:400;
}
function measureTracked(text,tracking){
  const characters=[...text];
  const glyphWidth=characters.reduce((sum,character)=>sum+mctx.measureText(character).width,0);
  return glyphWidth+Math.max(0,characters.length-1)*tracking;
}
/* Satır sonu varsa olduğu gibi böl; yoksa sözcükleri uzunluk dengeleyerek
   2–5 satıra dağıt. Döngü birebir — "yaklaşık aynı" bir dengeleme bambaşka
   satırlar üretir, satırlar da bütün kareyi belirliyor. */
function balanceWords(source){
  if(source.indexOf('\n')>=0)return source.split('\n');
  const words=source.trim().split(/\s+/).filter(Boolean);
  if(words.length<4)return [source];
  const lineCount=Math.min(5,Math.max(2,Math.round(words.length/2.35)));
  const lines=[];
  let wordIndex=0;
  for(let lineIndex=0;lineIndex<lineCount;lineIndex+=1){
    const remainingLines=lineCount-lineIndex;
    const remainingWords=words.slice(wordIndex);
    const targetLength=remainingWords.join(' ').length/remainingLines;
    const line=[];
    while(wordIndex<words.length){
      const candidate=line.concat([words[wordIndex]]).join(' ');
      const wordsAfterCandidate=words.length-wordIndex-1;
      if(line.length&&candidate.length>targetLength&&wordsAfterCandidate>=remainingLines-1){
        const current=line.join(' ');
        if(Math.abs(current.length-targetLength)<=Math.abs(candidate.length-targetLength))break;
      }
      line.push(words[wordIndex]);
      wordIndex+=1;
      if(words.length-wordIndex===remainingLines-1)break;
    }
    lines.push(line.join(' '));
  }
  return lines;
}
function fitFontSize(lines,width,height){
  const availableWidth=width*0.82;
  const availableHeight=height*0.76;
  let size=height*0.3;
  for(let attempt=0;attempt<100;attempt+=1){
    mctx.font=fontWeight()+' '+size+'px '+fontStack();
    const tracking=size*st.tracking;
    const widest=Math.max(1,...lines.map(line=>measureTracked(line,tracking)));
    const blockHeight=lines.length*size*st.leading;
    if(widest<=availableWidth&&blockHeight<=availableHeight)break;
    size*=0.96;
  }
  return Math.max(8,size*st.fontScale);
}
function lineOrigin(align,width,margin,lineWidth){
  if(align==='left')return margin;
  if(align==='right')return width-margin-lineWidth;
  return (width-lineWidth)*0.5;
}
/* bir sözcüğün dikey uzanımı, yüzün kendi ölçülerinden */
function verticalExtent(word,baseline,size){
  const metrics=mctx.measureText(word);
  const ascent=metrics.actualBoundingBoxAscent||size*0.75;
  const descent=metrics.actualBoundingBoxDescent||size*0.22;
  return {top:baseline-ascent,bottom:baseline+descent};
}
/* Satırı drawTracked ile aynı biçimde yürüyor, böylece kutular maskeye
   gerçekten basılan harflerle hizalı kalıyor. */
function trackedBoxes(line,x,baseline,tracking,size){
  const words=[];
  const characters=[];
  let cursor=x;
  let start=null;
  let word='';
  const flush=right=>{
    if(start===null)return;
    words.push(Object.assign({left:start,right:right},verticalExtent(word,baseline,size)));
    start=null;
    word='';
  };
  for(const character of line){
    const advance=mctx.measureText(character).width;
    if(character===' '){
      flush(cursor-tracking);
    }else{
      if(start===null)start=cursor;
      word+=character;
      characters.push(Object.assign({left:cursor,right:cursor+advance},
        verticalExtent(character,baseline,size)));
    }
    cursor+=advance+tracking;
  }
  flush(cursor-tracking);
  return {words,characters};
}
function mergeBoxes(boxes){
  return boxes.reduce((merged,box)=>({
    left:Math.min(merged.left,box.left),
    right:Math.max(merged.right,box.right),
    top:Math.min(merged.top,box.top),
    bottom:Math.max(merged.bottom,box.bottom)
  }));
}
/* harf harf yazım: tarayıcının kerning'i böylece devre dışı kalıyor —
   fillText(satır) ile aynı sonucu VERMEZ */
function drawTracked(text,x,baseline,tracking){
  let cursor=x;
  for(const character of text){
    mctx.fillText(character,cursor,baseline);
    cursor+=mctx.measureText(character).width+tracking;
  }
}
function rasterizeText(width,height){
  maskCanvas.width=width;
  maskCanvas.height=height;
  mctx.clearRect(0,0,width,height);

  const source=st.uppercase?st.text.toLocaleUpperCase():st.text;
  const lines=balanceWords(source.replace(/\r/g,''));
  const size=fitFontSize(lines,width,height);
  const lineHeight=size*st.leading;
  const blockHeight=lines.length*lineHeight;
  const top=(height-blockHeight)*0.5;
  const margin=width*0.09;

  mctx.font=fontWeight()+' '+size+'px '+fontStack();
  mctx.fillStyle='#ffffff';
  mctx.textBaseline='alphabetic';
  const tracking=size*st.tracking;

  let left=width;
  let right=0;
  const characterBoxes=[];
  const wordBoxes=[];
  const lineBoxes=[];
  lines.forEach((line,index)=>{
    const lineWidth=measureTracked(line,tracking);
    const x=lineOrigin(st.align,width,margin,lineWidth);
    const baseline=top+index*lineHeight+size*0.79;
    drawTracked(line,x,baseline,tracking);
    const boxes=trackedBoxes(line,x,baseline,tracking,size);
    if(boxes.words.length){
      characterBoxes.push(...boxes.characters);
      wordBoxes.push(...boxes.words);
      lineBoxes.push(mergeBoxes(boxes.words));
    }
    if(line.length){
      left=Math.min(left,x);
      right=Math.max(right,x+lineWidth);
    }
  });

  const normalize=box=>({
    left:box.left/width,
    right:box.right/width,
    top:box.top/height,
    bottom:box.bottom/height
  });
  const targets={
    characters:characterBoxes.map(normalize),
    words:wordBoxes.map(normalize),
    lines:lineBoxes.map(normalize)
  };
  const hasText=right>left;
  const bounds=hasText?{
    left:clamp(left/width-0.06),
    right:clamp(right/width+0.06),
    top:clamp(top/height-0.05),
    bottom:clamp((top+blockHeight)/height+0.05)
  }:{left:0.15,right:0.85,top:0.3,bottom:0.7};

  return {canvas:maskCanvas,bounds,targets,fontSize:size,density:buildDensity(width,height)};
}
function loadCustomFont(file){
  if(!file)return Promise.reject(new Error('Yazı tipi dosyası seçilmedi.'));
  const family='HaloUpload_'+Date.now();
  return file.arrayBuffer().then(bytes=>{
    const face=new FontFace(family,bytes);
    return face.load();
  }).then(loaded=>{
    document.fonts.add(loaded);
    return family;
  });
}

/* ================================================================
   SÖZCÜK TARAMASI (özgünle birebir — src/word-scan.js)
   ================================================================ */
const HOLD_SECONDS=2.2;
const HOLD_SPEED_OFFSET=0.5;
const RADIUS_BASE=0.82;
const RADIUS_GAIN=1.4;
const ATTACK=0.18;
const RELEASE_START=0.62;
const MIN_DURATION=0.15;
const MAX_VOICES=4;
const UNIT_KEYS={character:'characters',word:'words',line:'lines'};

/* Deterministik hash: sıra zamanın saf fonksiyonu kalıyor, böylece GIF
   ekranda görüneni birebir tekrar ediyor. */
function scanHash(seed){
  const value=Math.sin(seed*127.1+311.7)*43758.5453123;
  return value-Math.floor(value);
}
const emptyScanTargets=()=>({characters:[],words:[],lines:[]});
const scanHoldSeconds=speed=>HOLD_SECONDS/(HOLD_SPEED_OFFSET+Math.max(speed,0));
function scanUnits(targets,unit){
  return targets[UNIT_KEYS[unit]||UNIT_KEYS.word]||[];
}
/* Bağımsız çekimler değil karıştırılmış bir deste: her birim turda bir kez
   geziliyor, tur sınırı da arka arkaya tekrar olmasın diye itiliyor. */
function shuffledOrder(count,round){
  const order=Array.from({length:count},(unused,index)=>index);
  for(let index=count-1;index>0;index-=1){
    const swap=Math.floor(scanHash(round*977+index)*(index+1));
    const held=order[index];
    order[index]=order[swap];
    order[swap]=held;
  }
  return order;
}
/* İlk iki girdiyi takaslamak yalnız 0 ve 1'e dokunuyor; üç ya da daha fazla
   birimde önceki turun son girdisi düzeltmesiz okunabilir. Üçün altında
   tekrarsız tek dizi katı sırayla değişimdir. */
function roundOrder(count,round,shuffle){
  if(!shuffle||count<3)return Array.from({length:count},(unused,index)=>index);
  const order=shuffledOrder(count,round);
  if(round===0)return order;
  const previous=shuffledOrder(count,round-1);
  if(order[0]!==previous[count-1])return order;
  return [order[1],order[0],...order.slice(2)];
}
/* Okuma ritmi: uzun birim bekler, kısa olan atlanır. Ortalama etrafında
   ölçeklemek, ritim ne olursa olsun ortalama tutma süresini sabit tutuyor. */
function unitDurations(units,hold,rhythm){
  const widths=units.map(unit=>Math.max(unit.right-unit.left,1e-6));
  const mean=widths.reduce((sum,width)=>sum+width,0)/widths.length;
  return widths.map(width=>hold*Math.max(1+rhythm*(width/mean-1),MIN_DURATION));
}
function buildScanTimeline(targets){
  const units=scanUnits(targets,st.scanUnit);
  const hold=scanHoldSeconds(st.autoSpeed);
  const durations=units.length?unitDurations(units,hold,st.scanRhythm):[];
  return {
    units,
    durations,
    total:durations.reduce((sum,duration)=>sum+duration,0),
    shuffle:st.scanOrder==='shuffle'
  };
}
/* Her tur aynı birim kümesini tuttuğu için turlar eşit sürüyor; adımı bulmak
   da bir turun içinde yürümeye iniyor. */
function scanAt(timeline,time){
  const units=timeline.units,durations=timeline.durations,total=timeline.total;
  if(!units.length||total<=0)return {box:null,index:-1,step:0,phase:0};
  const elapsed=Math.max(0,time);
  const round=Math.floor(elapsed/total);
  const order=roundOrder(units.length,round,timeline.shuffle);
  let offset=elapsed-round*total;
  for(let slot=0;slot<order.length;slot+=1){
    const index=order[slot];
    if(offset<durations[index]){
      return {box:units[index],index,step:round*order.length+slot,phase:offset/durations[index]};
    }
    offset-=durations[index];
  }
  const slot=order.length-1;
  return {box:units[order[slot]],index:order[slot],step:round*order.length+slot,phase:1};
}
/* Bir birimin tamamını, kendi yüksekliğine uyan yatay bir kapsülle ısıt. */
function capsuleBrush(box,active,step=0){
  const radius=(box.bottom-box.top)*0.5*(RADIUS_BASE+st.brushSize*RADIUS_GAIN);
  const y=(box.top+box.bottom)*0.5;
  /* yuvarlak uçlar zaten uçlara ulaşıyor, o yüzden yarıçap kadar içe çek —
     yükseklik biriminden tuvalin x eksenine çevirerek */
  const inset=radius/Math.max(st.aspect,1e-4);
  const left=box.left+inset;
  const right=box.right-inset;
  const middle=(box.left+box.right)*0.5;
  const spans=right>left;
  return {
    from:{x:clamp(spans?left:middle),y:clamp(y)},
    to:{x:clamp(spans?right:middle),y:clamp(y)},
    radius,
    active,
    step
  };
}
const bloom=phase=>Math.min(smoothstep(0,ATTACK,phase),1-smoothstep(RELEASE_START,1,phase));
const scanVoiceCount=()=>clamp(Math.round(st.scanVoices),1,MAX_VOICES);
/* Sesler aynı zaman çizgisinin bir turun eşit payıyla kaydırılmış hâlleri:
   başka birimlerin üstünde duruyorlar ve her biri kendi tutma süresi içinde
   açıp kapıyor. */
function scanBrushes(time,targets){
  if(st.scanOrder==='pick')return [];
  const timeline=buildScanTimeline(targets);
  if(!timeline.units.length)return [];
  const voices=scanVoiceCount();
  const spread=timeline.total/voices;
  return Array.from({length:voices},(unused,voice)=>{
    const sample=scanAt(timeline,time+voice*spread);
    return capsuleBrush(sample.box,bloom(sample.phase),sample.step);
  });
}

/* ================================================================
   MOTOR — WebGL (özgünle birebir, shader metinleri dahil — src/renderer.js)
   ================================================================ */

const VERTEX_SHADER=`
attribute vec2 aPosition;
varying vec2 vUv;
void main(){
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const COPY_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
void main(){
  float value = texture2D(uSource, vUv).a;
  gl_FragColor = vec4(value, value, value, value);
}`;

const BLUR_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform vec2 uDirection;
uniform float uRadius;
void main(){
  vec2 offset = uTexel * uDirection * max(uRadius, 0.01);
  float value = texture2D(uSource, vUv).a * 0.227027;
  value += texture2D(uSource, vUv + offset * 1.384615).a * 0.316216;
  value += texture2D(uSource, vUv - offset * 1.384615).a * 0.316216;
  value += texture2D(uSource, vUv + offset * 3.230769).a * 0.070270;
  value += texture2D(uSource, vUv - offset * 3.230769).a * 0.070270;
  gl_FragColor = vec4(value, value, value, value);
}`;

const HEAT_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uPrevious;
uniform vec2 uTexel;
uniform vec2 uFrom;
uniform vec2 uTo;
uniform float uAspect;
uniform float uDecay;
uniform float uDrain;
uniform float uSettle;
uniform float uRadius;
uniform float uEdgeBlur;
uniform float uStrength;
uniform float uActive;

float segmentDistance(vec2 point, vec2 start, vec2 end){
  vec2 delta = end - start;
  float lengthSquared = max(dot(delta, delta), 0.000001);
  float position = clamp(dot(point - start, delta) / lengthSquared, 0.0, 1.0);
  return length(point - (start + delta * position));
}

void main(){
  float previous = texture2D(uPrevious, vUv).r;
  float neighbours = texture2D(uPrevious, vUv + vec2(uTexel.x, 0.0)).r
                   + texture2D(uPrevious, vUv - vec2(uTexel.x, 0.0)).r
                   + texture2D(uPrevious, vUv + vec2(0.0, uTexel.y)).r
                   + texture2D(uPrevious, vUv - vec2(0.0, uTexel.y)).r;
  float settled = max(mix(previous, neighbours * 0.25, 0.035) * uDecay - uDrain, 0.0);
  previous = mix(previous, settled, uSettle);
  vec2 point = vec2(vUv.x * uAspect, vUv.y);
  vec2 start = vec2(uFrom.x * uAspect, uFrom.y);
  vec2 end = vec2(uTo.x * uAspect, uTo.y);
  float distanceToBrush = segmentDistance(point, start, end);
  float normalizedDistance = distanceToBrush / max(uRadius, 0.0001);
  float innerEdge = mix(0.94, 0.02, uEdgeBlur);
  float outerEdge = mix(1.0, 1.75, uEdgeBlur);
  float injection = 1.0 - smoothstep(innerEdge, outerEdge, normalizedDistance);
  injection *= uStrength * uActive;
  float heat = max(previous, clamp(injection, 0.0, 1.0));
  gl_FragColor = vec4(heat, heat, heat, 1.0);
}`;

const GOO_FIELD_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uPrevious;
uniform sampler2D uHeat;
uniform vec2 uTexel;
uniform float uDt;
uniform float uRise;
uniform float uFall;
uniform float uViscosity;
uniform float uSeed;

const float TENSION_LOW = 0.2;
const float TENSION_HIGH = 2.4;
const float GOO_FLOOR = 0.012;

float hash21(vec2 point){
  point = fract(point * vec2(123.34, 456.21));
  point += dot(point, point + 45.32);
  return fract(point.x * point.y);
}

void main(){
  float previous = texture2D(uPrevious, vUv).r;
  float neighbours = (texture2D(uPrevious, vUv + vec2(uTexel.x, 0.0)).r
                    + texture2D(uPrevious, vUv - vec2(uTexel.x, 0.0)).r
                    + texture2D(uPrevious, vUv + vec2(0.0, uTexel.y)).r
                    + texture2D(uPrevious, vUv - vec2(0.0, uTexel.y)).r) * 0.25;
  float tension = clamp(uDt * mix(TENSION_LOW, TENSION_HIGH, uViscosity), 0.0, 0.5);
  float current = mix(previous, neighbours, tension);

  float target = texture2D(uHeat, vUv).r;
  float risen = min(target, current + uDt * uRise);
  float settled = max(target, current - uDt * uFall);
  current = target > current ? risen : settled;
  current += (hash21(gl_FragCoord.xy + uSeed) - 0.5) / 255.0;
  current *= step(GOO_FLOOR, max(current, target));
  gl_FragColor = vec4(clamp(current, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

const GOO_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uMask;
uniform sampler2D uNear;
uniform sampler2D uFar;
uniform sampler2D uGoo;
uniform sampler2D uDensity;
uniform vec2 uTexel;
uniform float uAmount;
uniform float uSharpness;
uniform float uThreshold;
uniform float uDissolve;
uniform float uDensityBias;

const float SAG = 2.5;
const float DENSITY_FULL = 0.55;

void main(){
  float density = smoothstep(0.0, DENSITY_FULL, texture2D(uDensity, vUv).a);
  float weight = mix(1.0, density, uDensityBias);
  float strength = clamp(texture2D(uGoo, vUv).r * uAmount * weight, 0.0, 1.0);
  vec2 sag = vec2(0.0, uTexel.y * SAG * strength);
  float crisp = texture2D(uMask, vUv).a;
  float near = texture2D(uNear, vUv + sag).a;
  float far = texture2D(uFar, vUv + sag * 2.0).a;
  float level = strength * 2.0;
  float blurred = level < 1.0 ? mix(crisp, near, level) : mix(near, far, level - 1.0);
  float sharpness = mix(1.0, uSharpness, strength);
  float threshold = uThreshold * strength;
  float fade = 1.0 - uDissolve * strength;
  float shape = clamp((blurred * fade - threshold) * sharpness, 0.0, 1.0);
  gl_FragColor = vec4(fade, 0.0, 0.0, shape);
}`;

const COMPOSITE_SHADER=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uMask;
uniform sampler2D uSmall;
uniform sampler2D uMedium;
uniform sampler2D uLarge;
uniform sampler2D uHeat;
uniform sampler2D uGoo;
uniform vec3 uBackground;
uniform vec3 uPaperTint;
uniform vec3 uTextColor;
uniform vec3 uColor0;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform vec2 uMaskTexel;
uniform float uCoreColor;
uniform float uIntensity;
uniform float uMisregistration;
uniform float uGrain;
uniform float uGrainSize;
uniform float uFrame;

float hash21(vec2 point){
  point = fract(point * vec2(123.34, 456.21));
  point += dot(point, point + 45.32);
  return fract(point.x * point.y);
}

vec3 palette(float value){
  value = clamp(value, 0.0, 1.0);
  if(value < 0.333333) return mix(uColor0, uColor1, value * 3.0);
  if(value < 0.666667) return mix(uColor1, uColor2, (value - 0.333333) * 3.0);
  return mix(uColor2, uColor3, (value - 0.666667) * 3.0);
}

vec3 overlay(vec3 base, vec3 blend){
  return mix(2.0 * base * blend, 1.0 - 2.0 * (1.0 - base) * (1.0 - blend), step(0.5, base));
}

void main(){
  vec4 inkSample = texture2D(uMask, vUv);
  float mask = inkSample.a;
  float materialFade = inkSample.r;
  float smallField = texture2D(uSmall, vUv).a;
  float mediumField = texture2D(uMedium, vUv).a;
  float largeField = texture2D(uLarge, vUv).a;
  float goo = texture2D(uGoo, vUv).r;
  float heat = max(texture2D(uHeat, vUv).r, goo);
  float heatGate = smoothstep(0.025, 0.35, heat);

  float profile = max(smallField, max(mediumField * 0.88, largeField * 0.58));
  float palettePosition = clamp(pow(profile, 0.72) * uIntensity, 0.0, 1.0);
  float haloCoverage = smoothstep(0.01, 0.30, profile) * heatGate * materialFade;

  float paperNoise = hash21(floor(gl_FragCoord.xy / 17.0));
  vec3 colour = mix(uBackground, uPaperTint, 0.08 + paperNoise * 0.04);
  colour = mix(colour, palette(palettePosition), clamp(haloCoverage * uIntensity, 0.0, 1.0));

  vec2 shift = vec2(uMaskTexel.x * uMisregistration, 0.0);
  float redFringe = max(texture2D(uMask, vUv + shift).a - mask, 0.0);
  float cyanFringe = max(texture2D(uMask, vUv - shift).a - mask, 0.0);
  colour = mix(colour, uColor2, redFringe * (0.25 + 0.75 * heatGate));
  colour = mix(colour, uColor0, cyanFringe * (0.25 + 0.75 * heatGate));

  vec3 heatedInk = palette(max(0.76, palettePosition));
  vec3 ink = mix(uTextColor, heatedInk, heatGate * uCoreColor);
  colour = mix(colour, ink, mask);

  float fine = hash21(floor(gl_FragCoord.xy / max(uGrainSize, 1.0)) + uFrame * 0.173);
  colour = mix(colour, overlay(colour, vec3(fine)), uGrain);
  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
}`;

const FIELD_DRAIN=0.09;
const MIN_ENVELOPE=0.05;
const IDLE_POINT={x:-1,y:-1};
const GOO_SHARPNESS=14;
const GOO_NEAR_RADIUS=[1.0,3.0];
const GOO_FAR_RADIUS=[2.0,7.0];
const blurRadius=(pair,spread)=>pair[0]+pair[1]*spread;

function compileShader(gl,type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    throw new Error(gl.getShaderInfoLog(shader)||'Shader derlenemedi.');
  }
  return shader;
}
function createProgram(gl,fragmentSource){
  const program=gl.createProgram();
  gl.attachShader(program,compileShader(gl,gl.VERTEX_SHADER,VERTEX_SHADER));
  gl.attachShader(program,compileShader(gl,gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    throw new Error(gl.getProgramInfoLog(program)||'Shader bağlanamadı.');
  }
  program.uniforms=new Map();
  return program;
}
function createTexture(gl){
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}
function createRenderTarget(gl){
  return {texture:createTexture(gl),framebuffer:gl.createFramebuffer(),width:0,height:0};
}
function resizeRenderTarget(gl,target,width,height){
  if(target.width===width&&target.height===height)return;
  target.width=width;
  target.height=height;
  gl.bindTexture(gl.TEXTURE_2D,target.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.texture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
    throw new Error('Tam bir WebGL çerçeve tamponu kurulamadı.');
  }
}

function ThermalRenderer(canvas){
  this.canvas=canvas;
  this.gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
  if(!this.gl)throw new Error('WebGL yok.');
  const gl=this.gl;
  this.copyProgram=createProgram(gl,COPY_SHADER);
  this.blurProgram=createProgram(gl,BLUR_SHADER);
  this.heatProgram=createProgram(gl,HEAT_SHADER);
  this.gooFieldProgram=createProgram(gl,GOO_FIELD_SHADER);
  this.gooProgram=createProgram(gl,GOO_SHADER);
  this.compositeProgram=createProgram(gl,COMPOSITE_SHADER);
  this.maskTexture=createTexture(gl);
  this.densityTexture=createTexture(gl);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,
    new Uint8Array([255,255,255,255]));
  this.gooMask=createRenderTarget(gl);
  this.gooNear=[createRenderTarget(gl),createRenderTarget(gl)];
  this.gooFar=[createRenderTarget(gl),createRenderTarget(gl)];
  this.small=[createRenderTarget(gl),createRenderTarget(gl)];
  this.medium=[createRenderTarget(gl),createRenderTarget(gl)];
  this.large=[createRenderTarget(gl),createRenderTarget(gl)];
  this.heat=[createRenderTarget(gl),createRenderTarget(gl)];
  this.goo=[createRenderTarget(gl),createRenderTarget(gl)];
  this.heatIndex=0;
  this.gooIndex=0;
  this.maskReady=false;
  this.maskRevision=0;
  this.dynamicRevision=0;
  this.fieldSignature='';
  this.gooSignature='';
  this.frame=0;
  this.setupQuad();
}
ThermalRenderer.prototype.setupQuad=function(){
  const gl=this.gl;
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,
    new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  this.quadBuffer=buffer;
};
ThermalRenderer.prototype.uniform=function(program,name){
  if(!program.uniforms.has(name))program.uniforms.set(name,this.gl.getUniformLocation(program,name));
  return program.uniforms.get(name);
};
ThermalRenderer.prototype.use=function(program){
  const gl=this.gl;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.quadBuffer);
  const location=gl.getAttribLocation(program,'aPosition');
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);
};
ThermalRenderer.prototype.draw=function(program,target){
  const gl=this.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER,(target&&target.framebuffer)||null);
  gl.viewport(0,0,(target&&target.width)||this.width,(target&&target.height)||this.height);
  this.use(program);
  gl.drawArrays(gl.TRIANGLES,0,6);
};
ThermalRenderer.prototype.bindTexture=function(program,name,texture,unit){
  const gl=this.gl;
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.uniform1i(this.uniform(program,name),unit);
};
ThermalRenderer.prototype.resize=function(width,height){
  this.width=width;
  this.height=height;
  this.canvas.width=width;
  this.canvas.height=height;
  resizeRenderTarget(this.gl,this.gooMask,width,height);
  const sizes=[
    [this.gooNear,Math.ceil(width/2),Math.ceil(height/2)],
    [this.gooFar,Math.ceil(width/4),Math.ceil(height/4)],
    [this.small,Math.ceil(width/2),Math.ceil(height/2)],
    [this.medium,Math.ceil(width/4),Math.ceil(height/4)],
    [this.large,Math.ceil(width/8),Math.ceil(height/8)]
  ];
  sizes.forEach(entry=>entry[0].forEach(target=>
    resizeRenderTarget(this.gl,target,Math.max(2,entry[1]),Math.max(2,entry[2]))));
  this.resizeHeat(width/height);
  this.fieldSignature='';
  this.gooSignature='';
};
/* Isı ve goo alanları ekran çözünürlüğünden bağımsız: sabit 768 yükseklik.
   Böylece çıktı boyutu değişince ısı deseni değişmiyor. */
ThermalRenderer.prototype.resizeHeat=function(aspect){
  const height=768;
  const width=Math.max(2,Math.round(height*aspect));
  if(this.heat[0].width===width&&this.heat[0].height===height)return;
  this.heat.forEach(target=>resizeRenderTarget(this.gl,target,width,height));
  this.goo.forEach(target=>resizeRenderTarget(this.gl,target,width,height));
  this.clearDynamics();
};
ThermalRenderer.prototype.uploadMask=function(sourceCanvas,options){
  const preserveDynamics=!!(options&&options.preserveDynamics);
  const gl=this.gl;
  gl.bindTexture(gl.TEXTURE_2D,this.maskTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sourceCanvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  this.maskReady=true;
  this.maskRevision+=1;
  this.fieldSignature='';
  this.gooSignature='';
  if(!preserveDynamics)this.resetGoo();
};
ThermalRenderer.prototype.uploadDensity=function(sourceCanvas){
  const gl=this.gl;
  gl.bindTexture(gl.TEXTURE_2D,this.densityTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sourceCanvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  this.fieldSignature='';
};
ThermalRenderer.prototype.clearTarget=function(target){
  const gl=this.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
  gl.viewport(0,0,target.width,target.height);
  gl.clearColor(0,0,0,0);
  gl.clear(gl.COLOR_BUFFER_BIT);
};
ThermalRenderer.prototype.clearHeat=function(){
  this.clearDynamics();
};
ThermalRenderer.prototype.clearDynamics=function(){
  this.heat.forEach(target=>this.clearTarget(target));
  this.heatIndex=0;
  this.resetGoo();
  this.dynamicRevision+=1;
  this.fieldSignature='';
};
ThermalRenderer.prototype.resetGoo=function(){
  this.gooIndex=0;
  this.goo.forEach(target=>{if(target.width)this.clearTarget(target);});
};
ThermalRenderer.prototype.copyTo=function(source,target){
  this.use(this.copyProgram);
  this.bindTexture(this.copyProgram,'uSource',source,0);
  this.draw(this.copyProgram,target);
};
/* Geçiş sayısı ve geçiş yarıçapı birebir: bir geçiş fazla ya da eksik
   görünür fark yapıyor. */
ThermalRenderer.prototype.blurPair=function(pair,radius){
  const gl=this.gl;
  const passes=Math.max(1,Math.ceil(Math.pow(radius/2,2)));
  const passRadius=radius/Math.sqrt(passes);
  for(let pass=0;pass<passes;pass+=1){
    this.use(this.blurProgram);
    this.bindTexture(this.blurProgram,'uSource',pair[0].texture,0);
    gl.uniform2f(this.uniform(this.blurProgram,'uTexel'),1/pair[0].width,1/pair[0].height);
    gl.uniform2f(this.uniform(this.blurProgram,'uDirection'),1,0);
    gl.uniform1f(this.uniform(this.blurProgram,'uRadius'),passRadius);
    this.draw(this.blurProgram,pair[1]);
    this.bindTexture(this.blurProgram,'uSource',pair[1].texture,0);
    gl.uniform2f(this.uniform(this.blurProgram,'uDirection'),0,1);
    this.draw(this.blurProgram,pair[0]);
  }
};
ThermalRenderer.prototype.rebuildGooBlurs=function(state){
  const signature=this.maskRevision+':'+this.width+':'+state.gooSpread;
  if(signature===this.gooSignature)return;
  this.copyTo(this.maskTexture,this.gooNear[0]);
  this.blurPair(this.gooNear,blurRadius(GOO_NEAR_RADIUS,state.gooSpread));
  this.copyTo(this.maskTexture,this.gooFar[0]);
  this.blurPair(this.gooFar,blurRadius(GOO_FAR_RADIUS,state.gooSpread));
  this.gooSignature=signature;
};
ThermalRenderer.prototype.rebuildFields=function(state){
  const goo=state.gooAmount+':'+state.gooSpread+':'+state.gooThreshold+':'+
    state.gooDissolve+':'+state.densityBias;
  const signature=this.maskRevision+':'+this.dynamicRevision+':'+this.width+':'+goo+':'+
    state.contourWidth+':'+state.glowRadius;
  if(signature===this.fieldSignature)return;
  this.copyTo(this.gooMask.texture,this.small[0]);
  this.blurPair(this.small,0.7+state.contourWidth*4.5);
  this.copyTo(this.gooMask.texture,this.medium[0]);
  this.blurPair(this.medium,1.4+state.contourWidth*6.5);
  this.copyTo(this.gooMask.texture,this.large[0]);
  this.blurPair(this.large,2.0+state.glowRadius*10.0);
  this.fieldSignature=signature;
};
/* Kaç fırça olursa olsun kabul ediyor. Alan karede TAM BİR KEZ oturmalı,
   o yüzden yalnız ilk geçiş çürütüyor; gerisi sadece ısısını ekliyor. */
ThermalRenderer.prototype.stepHeat=function(deltaTime,brushes,state){
  const gl=this.gl;
  const idle={from:IDLE_POINT,to:IDLE_POINT,active:0,radius:state.brushSize};
  const passes=brushes.length?brushes:[idle];
  const halfLife=0.08+state.trail*1.8;
  const decay=Math.pow(0.5,deltaTime/halfLife);
  passes.forEach((brush,pass)=>{
    const source=this.heat[this.heatIndex];
    const target=this.heat[1-this.heatIndex];
    this.use(this.heatProgram);
    this.bindTexture(this.heatProgram,'uPrevious',source.texture,0);
    gl.uniform2f(this.uniform(this.heatProgram,'uTexel'),1/source.width,1/source.height);
    gl.uniform2f(this.uniform(this.heatProgram,'uFrom'),brush.from.x,1-brush.from.y);
    gl.uniform2f(this.uniform(this.heatProgram,'uTo'),brush.to.x,1-brush.to.y);
    gl.uniform1f(this.uniform(this.heatProgram,'uAspect'),this.width/this.height);
    gl.uniform1f(this.uniform(this.heatProgram,'uDecay'),decay);
    gl.uniform1f(this.uniform(this.heatProgram,'uDrain'),deltaTime*FIELD_DRAIN);
    gl.uniform1f(this.uniform(this.heatProgram,'uSettle'),pass===0?1:0);
    gl.uniform1f(this.uniform(this.heatProgram,'uRadius'),
      brush.radius!=null?brush.radius:state.brushSize);
    gl.uniform1f(this.uniform(this.heatProgram,'uEdgeBlur'),state.brushEdgeBlur);
    gl.uniform1f(this.uniform(this.heatProgram,'uStrength'),state.heatStrength);
    gl.uniform1f(this.uniform(this.heatProgram,'uActive'),clamp(Number(brush.active)));
    this.draw(this.heatProgram,target);
    this.heatIndex=1-this.heatIndex;
  });
};
ThermalRenderer.prototype.stepGoo=function(deltaTime,state){
  if(!this.goo[0].width)return;
  const gl=this.gl;
  const source=this.goo[this.gooIndex];
  const target=this.goo[1-this.gooIndex];
  const program=this.gooFieldProgram;
  this.use(program);
  this.bindTexture(program,'uPrevious',source.texture,0);
  this.bindTexture(program,'uHeat',this.heat[this.heatIndex].texture,1);
  gl.uniform2f(this.uniform(program,'uTexel'),1/source.width,1/source.height);
  const step=Math.min(deltaTime,1/30);
  gl.uniform1f(this.uniform(program,'uDt'),step);
  gl.uniform1f(this.uniform(program,'uRise'),1/Math.max(state.gooRise,MIN_ENVELOPE));
  gl.uniform1f(this.uniform(program,'uFall'),1/Math.max(state.gooDwell,MIN_ENVELOPE));
  gl.uniform1f(this.uniform(program,'uSeed'),this.frame%1024);
  gl.uniform1f(this.uniform(program,'uViscosity'),state.gooViscosity);
  this.draw(program,target);
  this.gooIndex=1-this.gooIndex;
  this.dynamicRevision+=1;
};
ThermalRenderer.prototype.renderGooMask=function(state){
  const gl=this.gl;
  const program=this.gooProgram;
  this.use(program);
  this.bindTexture(program,'uMask',this.maskTexture,0);
  this.bindTexture(program,'uNear',this.gooNear[0].texture,1);
  this.bindTexture(program,'uFar',this.gooFar[0].texture,2);
  this.bindTexture(program,'uGoo',this.goo[this.gooIndex].texture,3);
  this.bindTexture(program,'uDensity',this.densityTexture,4);
  gl.uniform2f(this.uniform(program,'uTexel'),1/this.width,1/this.height);
  gl.uniform1f(this.uniform(program,'uAmount'),state.gooAmount);
  gl.uniform1f(this.uniform(program,'uDensityBias'),state.densityBias);
  gl.uniform1f(this.uniform(program,'uSharpness'),GOO_SHARPNESS);
  gl.uniform1f(this.uniform(program,'uThreshold'),state.gooThreshold);
  gl.uniform1f(this.uniform(program,'uDissolve'),state.gooDissolve);
  this.draw(program,this.gooMask);
};
ThermalRenderer.prototype.render=function(state){
  this.rebuildGooBlurs(state);
  this.renderGooMask(state);
  this.rebuildFields(state);
  const gl=this.gl;
  const program=this.compositeProgram;
  this.use(program);
  this.bindTexture(program,'uMask',this.gooMask.texture,0);
  this.bindTexture(program,'uSmall',this.small[0].texture,1);
  this.bindTexture(program,'uMedium',this.medium[0].texture,2);
  this.bindTexture(program,'uLarge',this.large[0].texture,3);
  this.bindTexture(program,'uHeat',this.heat[this.heatIndex].texture,4);
  this.bindTexture(program,'uGoo',this.goo[this.gooIndex].texture,5);
  this.setColor(program,'uBackground',state.backgroundColor);
  this.setColor(program,'uPaperTint',state.paperTint);
  this.setColor(program,'uTextColor',state.textColor);
  state.palette.forEach((color,index)=>this.setColor(program,'uColor'+index,color));
  gl.uniform2f(this.uniform(program,'uMaskTexel'),1/this.width,1/this.height);
  gl.uniform1f(this.uniform(program,'uCoreColor'),state.coreColorization);
  gl.uniform1f(this.uniform(program,'uIntensity'),state.effectIntensity);
  gl.uniform1f(this.uniform(program,'uMisregistration'),state.misregistration*this.width);
  gl.uniform1f(this.uniform(program,'uGrain'),state.grain);
  gl.uniform1f(this.uniform(program,'uGrainSize'),state.grainSize);
  gl.uniform1f(this.uniform(program,'uFrame'),this.frame%2048);
  this.draw(program);
  this.frame+=1;
};
ThermalRenderer.prototype.setColor=function(program,name,hex){
  this.gl.uniform3fv(this.uniform(program,name),hexToRgb(hex));
};
ThermalRenderer.prototype.readTarget=function(target){
  const gl=this.gl;
  const pixels=new Uint8Array(target.width*target.height*4);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
  gl.readPixels(0,0,target.width,target.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  return {pixels,width:target.width,height:target.height};
};
ThermalRenderer.prototype.writeTarget=function(target,snapshot){
  if(snapshot.width!==target.width||snapshot.height!==target.height)return false;
  const gl=this.gl;
  gl.bindTexture(gl.TEXTURE_2D,target.texture);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,target.width,target.height,
    gl.RGBA,gl.UNSIGNED_BYTE,snapshot.pixels);
  return true;
};
ThermalRenderer.prototype.snapshotDynamics=function(){
  return {
    heat:this.readTarget(this.heat[this.heatIndex]),
    goo:this.readTarget(this.goo[this.gooIndex])
  };
};
ThermalRenderer.prototype.restoreDynamics=function(snapshot){
  const heatRestored=this.heat.every(target=>this.writeTarget(target,snapshot.heat));
  const gooRestored=this.goo.every(target=>this.writeTarget(target,snapshot.goo));
  if(heatRestored)this.heatIndex=0;
  if(gooRestored)this.gooIndex=0;
  this.dynamicRevision+=1;
  this.fieldSignature='';
};

/* ================================================================
   ETKİLEŞİM (özgünle birebir — src/interaction.js)
   ================================================================ */
const IDLE_RESUME_MS=1500;

function HeatInteraction(canvas,cursorRing){
  this.canvas=canvas;
  this.cursorRing=cursorRing;
  this.bounds={left:0.12,right:0.88,top:0.28,bottom:0.72};
  this.pointer={x:0.5,y:0.5};
  this.previous=Object.assign({},this.pointer);
  this.pointerActive=false;
  this.pointerSeen=false;
  this.releasedAt=0;
  this.manualUntil=0;
  this.autoStart=performance.now();
  this.scanTargets=emptyScanTargets();
  this.picked=new Set();
  this.pendingPick=null;
  this.attachEvents();
}
HeatInteraction.prototype.attachEvents=function(){
  this.canvas.addEventListener('pointerdown',event=>{
    if(this.canvas.setPointerCapture)this.canvas.setPointerCapture(event.pointerId);
    this.pointerActive=true;
    this.readPointer(event);
    this.pendingPick=Object.assign({},this.pointer);
  });
  this.canvas.addEventListener('pointermove',event=>{
    const canHover=event.pointerType==='mouse';
    if(canHover||event.buttons>0||this.pointerActive){
      this.pointerActive=true;
      this.readPointer(event);
    }
  });
  this.canvas.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse'){
      this.pointerActive=true;
      this.readPointer(event);
    }
  });
  this.canvas.addEventListener('pointerleave',event=>{
    if(event.pointerType==='mouse')this.pointerActive=false;
  });
  this.canvas.addEventListener('pointerup',event=>{
    if(event.pointerType!=='mouse')this.pointerActive=false;
  });
  this.canvas.addEventListener('pointercancel',()=>{this.pointerActive=false;});
};
HeatInteraction.prototype.readPointer=function(event){
  const rect=this.canvas.getBoundingClientRect();
  this.pointer={
    x:clamp((event.clientX-rect.left)/rect.width),
    y:clamp((event.clientY-rect.top)/rect.height)
  };
  this.pointerSeen=true;
  this.manualUntil=performance.now()+IDLE_RESUME_MS;
  if(this.cursorRing){
    this.cursorRing.style.left=(event.clientX-rect.left)+'px';
    this.cursorRing.style.top=(event.clientY-rect.top)+'px';
  }
};
HeatInteraction.prototype.setBounds=function(bounds){this.bounds=bounds;};
HeatInteraction.prototype.setLayout=function(targets){
  this.scanTargets=targets;
  this.clearPicks();
};
HeatInteraction.prototype.clearPicks=function(){
  this.picked=new Set();
  this.pendingPick=null;
};
/* Bir birime basmak onu açıp kapıyor; boşluğa basmak seçimi olduğu gibi bırakıyor. */
HeatInteraction.prototype.resolvePick=function(state){
  const point=this.pendingPick;
  this.pendingPick=null;
  if(!point)return;
  const units=scanUnits(this.scanTargets,state.scanUnit);
  const hit=units.findIndex(box=>
    point.x>=box.left&&point.x<=box.right&&point.y>=box.top&&point.y<=box.bottom);
  if(hit<0)return;
  const picked=new Set(this.picked);
  if(picked.has(hit))picked.delete(hit);else picked.add(hit);
  this.picked=picked;
};
HeatInteraction.prototype.pickedBrushes=function(state){
  const units=scanUnits(this.scanTargets,state.scanUnit);
  return [...this.picked]
    .filter(index=>index<units.length)
    .map(index=>capsuleBrush(units[index],1,index));
};
HeatInteraction.prototype.resetClock=function(){
  this.autoStart=performance.now();
  this.previous={x:this.bounds.left,y:(this.bounds.top+this.bounds.bottom)*0.5};
  this.releasedAt=0;
};
HeatInteraction.prototype.updateCursorSize=function(state){
  if(!this.cursorRing)return;
  const diameter=this.canvas.getBoundingClientRect().height*state.brushSize*2;
  this.cursorRing.style.width=diameter+'px';
  this.cursorRing.style.height=diameter+'px';
};
/* Bu karede enjekte edilecek bütün kapsülleri döndürüyor. */
HeatInteraction.prototype.next=function(now,state){
  /* Tıkla-seç kipinde işaretçi boyamıyor seçiyor, o yüzden öteki otomatik
     kiplerde olduğu gibi yönetimi devralmıyor. */
  if(state.mode==='words'&&state.scanOrder==='pick'){
    this.resolvePick(state);
    return this.pickedBrushes(state);
  }
  this.pendingPick=null;
  const pointerOverridesAuto=this.pointerActive&&now<this.manualUntil;
  const automatic=state.mode!=='manual'&&!pointerOverridesAuto;
  return automatic
    ?this.automaticBrush((now-this.autoStart)/1000,state)
    :[this.pointerBrush(now,state)];
};
HeatInteraction.prototype.automaticBrush=function(seconds,state){
  if(state.mode==='words')return scanBrushes(seconds,this.scanTargets);
  const to=autoBrushAt(seconds,this.bounds,state.autoSpeed,state.wobble);
  const from=this.previous;
  this.previous=to;
  return [{from,to,active:1,radius:state.brushSize}];
};
/* İşaretçi kalktıktan sonra ısı bir süre daha goo'yu beslemeye devam ediyor,
   böylece kısa bir geçiş bile yarım kalmak yerine tam bir damlaya dönüşüyor. */
HeatInteraction.prototype.pointerBrush=function(now,state){
  if(this.pointerActive)this.releasedAt=0;
  else if(this.pointerSeen&&!this.releasedAt)this.releasedAt=now;
  const sustain=Math.max(state.heatSustain,0)*1000;
  const releasedFor=this.releasedAt?now-this.releasedAt:Infinity;
  const active=this.pointerActive?1:clamp(1-releasedFor/Math.max(sustain,0.0001));
  const to=this.pointer;
  const from=this.pointerActive?this.previous:to;
  this.previous=to;
  return {from,to,active,radius:state.brushSize};
};

/* ================================================================
   KARIŞTIR (özgünle birebir — src/randomize.js)
   ================================================================
   Yalnız görünümü karıştırıyor. Bölüm 01'in tamamı dokunulmaz: yazı, yüz,
   punto, harf/satır aralığı, hizalama, büyük harf ve mürekkep. Dizgi,
   posterin kullanıcının gerçekten yazdığı kısmı; onu da atmak her karıştırmada
   başka bir iş teslim etmek olurdu. Yazı yerinde kalıyor, çevresindeki ısı
   değişiyor. Biçim, çıktı yüksekliği, süre ve kip de aynı gerekçeyle duruyor.

   Bantlar kaydırıcıların izin verdiğinden dar: kaydırıcılar uca ulaşmalı ki
   araç zorlanabilsin, ama uçları gezen bir karıştırıcı çoğunlukla kullanılmaz
   kare üretir — üretince de basılmaya değmez olur. */
const RANGES={
  brushSize:[0.05,0.2],
  brushEdgeBlur:[0.35,1],
  heatStrength:[0.7,1.5],
  heatSustain:[0,1.2],
  trail:[0.55,0.95],
  autoSpeed:[0.3,1.2],
  wobble:[0.15,0.85],
  /* Eşik bandın ortasında kalıyor: tabanına yakın harfler okunmadan dağılıyor,
     tepesine yakın hiçbir şey erimiyor. */
  gooAmount:[0.45,1],
  gooSpread:[0.3,0.9],
  gooViscosity:[0.4,1],
  gooThreshold:[0.4,0.58],
  gooDissolve:[0.15,0.95],
  gooRise:[0.05,1.6],
  gooDwell:[0.3,3],
  contourWidth:[0.25,0.9],
  glowRadius:[0.4,1],
  densityBias:[0.3,1],
  coreColorization:[0,0.45],
  effectIntensity:[0.75,1.45],
  grain:[0.04,0.34],
  grainSize:[1,4],
  misregistration:[0,0.0022]
};
/* Basamaklar kaydırıcılarla eşleşiyor: karıştırılan değer denetimin
   gösterebileceği bir konuma düşsün, yoksa okunan sayıya elle dönülemez. */
const STEPS={
  brushSize:0.0025,brushEdgeBlur:0.01,heatStrength:0.01,
  heatSustain:0.05,trail:0.01,autoSpeed:0.01,wobble:0.01,
  gooAmount:0.01,gooSpread:0.01,gooViscosity:0.01,gooThreshold:0.005,
  gooDissolve:0.01,gooRise:0.05,gooDwell:0.1,
  contourWidth:0.01,glowRadius:0.01,densityBias:0.01,
  coreColorization:0.01,effectIntensity:0.01,
  grain:0.01,grainSize:0.1,misregistration:0.0001
};
/* Keyfi renk değil kağıt zemini: iş bir sayfaya basılmış mürekkep, arkadaki
   rastgele bir ton paleti taşımak yerine onunla kavga ediyor. */
const GROUNDS=['#f4f2ec','#efeae1','#f6f4f0','#eae7e0','#f2eeea','#e8e8e6'];
const quantize=(value,step)=>Math.round(value/step)*step;
function pickFrom(list,random){
  return list[Math.min(list.length-1,Math.floor(random()*list.length))];
}
function hslToHex(hue,saturation,lightness){
  const h=((hue%360)+360)%360/360;
  const s=Math.min(1,Math.max(0,saturation));
  const l=Math.min(1,Math.max(0,lightness));
  const chroma=(1-Math.abs(2*l-1))*s;
  const secondary=chroma*(1-Math.abs(((h*6)%2)-1));
  const match=l-chroma/2;
  const sector=Math.floor(h*6)%6;
  const table=[
    [chroma,secondary,0],[secondary,chroma,0],[0,chroma,secondary],
    [0,secondary,chroma],[secondary,0,chroma],[chroma,0,secondary]
  ][sector];
  return '#'+table
    .map(channel=>Math.round((channel+match)*255).toString(16).padStart(2,'0'))
    .join('');
}
/* Dört duraklı ısıl rampa: uzak, dış, iç, sıcak. Hazır paletlerin hepsi
   çarkın kabaca üçte birini tarıyor ve doygun bir renk yerine soluk bir tonda
   bitiyor; halenin en sıcak yerinin "daha fazla boya" değil IŞIK gibi
   okunmasını sağlayan bu. Bağımsız seçilen rastgele tonlar bunu kaybediyor,
   o yüzden tarama ve son ton gömülü. */
function randomPalette(random){
  random=random||Math.random;
  const base=random()*360;
  const direction=random()<0.5?-1:1;
  const sweep=(95+random()*60)*direction;
  return [
    hslToHex(base,0.72+random()*0.2,0.5+random()*0.08),
    hslToHex(base+sweep*0.32,0.74+random()*0.2,0.46+random()*0.1),
    hslToHex(base+sweep*0.72,0.85+random()*0.15,0.55+random()*0.08),
    hslToHex(base+sweep,0.6+random()*0.3,0.88+random()*0.07)
  ];
}
function randomizeLook(random){
  random=random||Math.random;
  Object.keys(RANGES).forEach(key=>{
    const band=RANGES[key];
    const raw=band[0]+random()*(band[1]-band[0]);
    const step=STEPS[key];
    st[key]=step?Number(quantize(raw,step).toFixed(6)):raw;
  });
  st.palette=randomPalette(random);
  st.paletteName='custom';
  /* Zemin değişiyor, mürekkep değişmiyor: kağıt işlemin parçası, mürekkep
     rengi ise dizginin — bu işlev dizgiye dokunmuyor. */
  st.backgroundColor=pickFrom(GROUNDS,random);
  st.paperTint=st.backgroundColor;
  return st;
}

/* ================================================================
   GIF YAZICISI (özgünle birebir — src/gif.js)
   ================================================================
   POSTER'ın js/gif.js'i bile bile kullanılmadı: nicemleyicisi başka, aynı
   karelerden başka palet ve başka bayt üretir. Gerekçe ANALIZ.md'de. */
function makeColorBox(samples,indices){
  const low=[255,255,255];
  const high=[0,0,0];
  const sum=[0,0,0];
  indices.forEach(index=>{
    for(let channel=0;channel<3;channel+=1){
      const value=samples[index*3+channel];
      low[channel]=Math.min(low[channel],value);
      high[channel]=Math.max(high[channel],value);
      sum[channel]+=value;
    }
  });
  const extent=high.map((value,channel)=>value-low[channel]);
  const weighted=[extent[0]*0.299,extent[1]*0.587,extent[2]*0.114];
  const axis=weighted.indexOf(Math.max(...weighted));
  const count=Math.max(indices.length,1);
  return {
    indices,
    axis,
    score:weighted[axis]*Math.cbrt(indices.length),
    mean:sum.map(value=>Math.round(value/count))
  };
}
function buildGifPalette(samples,maximumColors=256){
  const indices=Array.from({length:samples.length/3},(unused,index)=>index);
  const boxes=[makeColorBox(samples,indices)];
  while(boxes.length<maximumColors){
    let candidate=-1;
    let score=0;
    boxes.forEach((box,index)=>{
      if(box.indices.length>1&&box.score>score){
        candidate=index;
        score=box.score;
      }
    });
    if(candidate<0)break;
    const box=boxes[candidate];
    box.indices.sort((left,right)=>
      samples[left*3+box.axis]-samples[right*3+box.axis]);
    const middle=box.indices.length>>1;
    boxes.splice(candidate,1,
      makeColorBox(samples,box.indices.slice(0,middle)),
      makeColorBox(samples,box.indices.slice(middle)));
  }
  return boxes.map(box=>box.mean);
}
function createPaletteMapper(palette){
  const cache=new Int16Array(32768).fill(-1);
  return (red,green,blue)=>{
    const key=((red>>3)<<10)|((green>>3)<<5)|(blue>>3);
    if(cache[key]>=0)return cache[key];
    let bestIndex=0;
    let bestDistance=Infinity;
    palette.forEach((colour,index)=>{
      const dr=red-colour[0];
      const dg=green-colour[1];
      const db=blue-colour[2];
      const distance=dr*dr*0.299+dg*dg*0.587+db*db*0.114;
      if(distance<bestDistance){
        bestDistance=distance;
        bestIndex=index;
      }
    });
    cache[key]=bestIndex;
    return bestIndex;
  };
}
function lzwEncode(pixels,minimumCodeSize){
  const clearCode=1<<minimumCodeSize;
  const endCode=clearCode+1;
  let codeSize=minimumCodeSize+1;
  let nextCode=endCode+1;
  let dictionary=new Map();
  const bytes=[];
  let accumulator=0;
  let bitCount=0;
  const writeCode=code=>{
    accumulator|=code<<bitCount;
    bitCount+=codeSize;
    while(bitCount>=8){
      bytes.push(accumulator&255);
      accumulator>>>=8;
      bitCount-=8;
    }
  };
  writeCode(clearCode);
  let prefix=pixels[0]||0;
  for(let index=1;index<pixels.length;index+=1){
    const colour=pixels[index];
    const key=(prefix<<8)|colour;
    const found=dictionary.get(key);
    if(found!==undefined){
      prefix=found;
      continue;
    }
    writeCode(prefix);
    if(nextCode<4096){
      dictionary.set(key,nextCode);
      if(nextCode===(1<<codeSize)&&codeSize<12)codeSize+=1;
      nextCode+=1;
    }else{
      writeCode(clearCode);
      dictionary=new Map();
      nextCode=endCode+1;
      codeSize=minimumCodeSize+1;
    }
    prefix=colour;
  }
  writeCode(prefix);
  writeCode(endCode);
  if(bitCount>0)bytes.push(accumulator&255);
  return bytes;
}
function encodeGif(frames,width,height,palette,delayCentiseconds){
  const output=[];
  const writeString=value=>[...value].forEach(character=>output.push(character.charCodeAt(0)));
  const writeShort=value=>output.push(value&255,(value>>8)&255);
  const bits=Math.max(2,Math.ceil(Math.log2(Math.max(palette.length,2))));
  const entries=1<<bits;
  writeString('GIF89a');
  writeShort(width);
  writeShort(height);
  output.push(0x80|0x70|(bits-1),0,0);
  for(let index=0;index<entries;index+=1){
    const colour=palette[index]||[0,0,0];
    output.push(...colour);
  }
  output.push(0x21,0xff,11);
  writeString('NETSCAPE2.0');
  output.push(3,1,0,0,0);
  frames.forEach(frame=>{
    output.push(0x21,0xf9,4,0x04,delayCentiseconds&255,delayCentiseconds>>8,0,0);
    output.push(0x2c);
    writeShort(0);writeShort(0);writeShort(width);writeShort(height);
    output.push(0,bits);
    const data=lzwEncode(frame,bits);
    for(let index=0;index<data.length;index+=255){
      const chunk=data.slice(index,index+255);
      output.push(chunk.length,...chunk);
    }
    output.push(0);
  });
  output.push(0x3b);
  return new Uint8Array(output);
}
function sampleFrame(imageData,stride,target){
  for(let index=0;index<imageData.length;index+=stride*4){
    target.push(imageData[index],imageData[index+1],imageData[index+2]);
  }
}
function indexFrame(imageData,mapper){
  const indexed=new Uint8Array(imageData.length/4);
  for(let pixel=0,channel=0;pixel<indexed.length;pixel+=1,channel+=4){
    indexed[pixel]=mapper(imageData[channel],imageData[channel+1],imageData[channel+2]);
  }
  return indexed;
}

/* ================================================================
   POSTER KABUĞU
   ================================================================ */
let cv=null,ring=null,board=null;
let renderer=null,interaction=null;
let panel=null,modeOut=null,sizeOut=null,statusOut=null;
let built=false,ok=false,busy=false;
let renderRequested=true,previousTime=0,rafId=0;
const redraw=[];                       /* panel birimlerini tazeleyen parçalar */

const requestRender=()=>{renderRequested=true;};

function refreshMask(preserveDynamics){
  if(!renderer||!renderer.width||!renderer.height)return;
  const result=rasterizeText(renderer.width,renderer.height);
  renderer.uploadMask(result.canvas,{preserveDynamics:!!preserveDynamics});
  renderer.uploadDensity(result.density.canvas);
  interaction.setBounds(result.bounds);
  interaction.setLayout(result.targets);
  requestRender();
}
function resizeArtwork(width,height,options){
  renderer.resize(width,height);
  refreshMask(options&&options.preserveDynamics);
  updateSizeHud();
}
/* önizleme boyu özgünle aynı: 1200 yükseklik, genişlik en-boy oranından */
function setPreviewSize(){
  const height=1200;
  resizeArtwork(Math.round(height*st.aspect),height);
  renderer.clearHeat();
  interaction.resetClock();
}
function updateSizeHud(){
  if(sizeOut&&renderer)sizeOut.textContent=renderer.width+' × '+renderer.height;
}
const MODE_LABELS={manual:'ELLE',auto:'OTOMATİK TARAMA',words:'SÖZCÜK TARAMASI'};
function updateModeHud(){
  if(modeOut)modeOut.textContent=st.paused?'DURAKLATILDI':(MODE_LABELS[st.mode]||MODE_LABELS.manual);
}
function setStatus(message){
  if(statusOut)statusOut.textContent=message||'';
}

/* ---------------- çizim döngüsü ---------------- */
function loop(now){
  rafId=requestAnimationFrame(loop);
  const deltaTime=Math.min(0.05,(now-previousTime)/1000);
  previousTime=now;
  if(!st.paused){
    const brushes=interaction.next(now,st);
    renderer.stepHeat(deltaTime,brushes,st);
    renderer.stepGoo(deltaTime,st);
    renderer.render(st);
    renderRequested=false;
  }else if(renderRequested){
    renderer.render(st);
    renderRequested=false;
  }
  interaction.updateCursorSize(st);
}
function startLoop(){
  if(rafId)return;
  previousTime=performance.now();
  rafId=requestAnimationFrame(loop);
}
function stopLoop(){
  if(!rafId)return;
  cancelAnimationFrame(rafId);
  rafId=0;
}

/* ---------------- dışa aktarma ---------------- */
const nextTick=(()=>{
  const channel=new MessageChannel();
  const queue=[];
  channel.port1.onmessage=()=>{const f=queue.shift();if(f)f();};
  return ()=>new Promise(resolve=>{
    queue.push(resolve);
    channel.port2.postMessage(0);
  });
})();
function canvasBlob(canvas,type){
  return new Promise((resolve,reject)=>canvas.toBlob(
    blob=>blob?resolve(blob):reject(new Error('Tarayıcı bu tuvali kodlayamadı.')),
    type
  ));
}
/* Geçici olarak çıktı boyutuna büyütüp işi yap, sonra geri dön.
   preserveDynamics şart: yoksa boyut değiştirirken erime sıfırlanıyor. */
function withOutputSize(width,height,operation){
  const previous={width:renderer.width,height:renderer.height};
  resizeArtwork(width,height,{preserveDynamics:true});
  return Promise.resolve().then(operation).then(
    v=>{resizeArtwork(previous.width,previous.height,{preserveDynamics:true});return v;},
    e=>{resizeArtwork(previous.width,previous.height,{preserveDynamics:true});throw e;}
  );
}
function exportPNG(){
  if(busy)return Promise.resolve();
  busy=true;setStatus('PNG çiziliyor…');
  const height=Number(st.exportHeight);
  const width=Math.round(height*st.aspect);
  return withOutputSize(width,height,()=>{
    renderer.render(st);
    return canvasBlob(renderer.canvas,'image/png').then(blob=>{
      App.download(App.stamp('hale')+'.png',blob);
    });
  }).then(()=>{
    setStatus('PNG kaydedildi');App.toast('PNG indiriliyor');
  },e=>{
    setStatus(e.message);App.toast('PNG çıkmadı: '+e.message);
  }).then(()=>{busy=false;});
}
function exportWebM(){
  if(busy)return Promise.resolve();
  if(!window.MediaRecorder){
    App.toast('Bu tarayıcı WebM kaydı yapamıyor');return Promise.resolve();
  }
  const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']
    .find(type=>MediaRecorder.isTypeSupported(type));
  if(!mime){App.toast('Desteklenen WebM kodeki bulunamadı');return Promise.resolve();}
  busy=true;
  const height=Number(st.exportHeight);
  const width=Math.round(height*st.aspect);
  const duration=Number(st.duration);
  return withOutputSize(width,height,()=>new Promise((resolve,reject)=>{
    const stream=renderer.canvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:12000000});
    const chunks=[];
    const started=performance.now();
    const progress=setInterval(()=>{
      const elapsed=Math.min(duration,(performance.now()-started)/1000);
      setStatus('WebM kaydediliyor… '+elapsed.toFixed(1)+' / '+duration+' sn');
    },150);
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onerror=event=>reject(event.error||new Error('WebM kaydı başarısız.'));
    recorder.onstop=()=>{
      clearInterval(progress);
      App.download(App.stamp('hale')+'.webm',new Blob(chunks,{type:mime}));
      resolve();
    };
    recorder.start();
    setTimeout(()=>recorder.stop(),duration*1000);
  })).then(()=>{
    setStatus('WebM kaydedildi');App.toast('WebM indiriliyor');
  },e=>{
    setStatus(e.message);App.toast('WebM çıkmadı: '+e.message);
  }).then(()=>{busy=false;});
}
/* Fırçayı ZAMANDAN örnekleyen kapı: GIF'in iki geçişi de aynı kareleri
   üretsin diye. İşaretçinin o anki yeri kullanılmıyor. */
function brushSampler(){
  const bounds=interaction.bounds,scanTargets=interaction.scanTargets;
  if(st.mode==='words'){
    /* seçimler sabit bir küme, yani durağan kare olarak çiziliyor */
    if(st.scanOrder==='pick'){
      const picked=interaction.pickedBrushes(st);
      return ()=>picked;
    }
    return time=>scanBrushes(time,scanTargets);
  }
  return time=>{
    const point=autoBrushAt(time,bounds,st.autoSpeed,st.wobble);
    return [{from:point,to:point,radius:st.brushSize,active:1,step:0,trail:true}];
  };
}
function renderGifPass(frameCount,deltaTime,consumeFrame,startProgress,endProgress){
  const scratch=document.createElement('canvas');
  scratch.width=renderer.width;
  scratch.height=renderer.height;
  const context=scratch.getContext('2d',{willReadFrequently:true});
  renderer.clearDynamics();
  const sampleBrush=brushSampler();
  let previous=null;
  let frame=0;
  const stepOne=()=>{
    if(frame>=frameCount)return Promise.resolve();
    const time=frame*deltaTime;
    const current=sampleBrush(time);
    renderer.stepHeat(deltaTime,current.map((brush,voice)=>{
      const before=previous&&previous[voice];
      const continuous=brush.trail&&before&&before.step===brush.step;
      return {
        from:continuous?before.to:brush.from,
        to:brush.to,
        active:brush.active,
        radius:brush.radius
      };
    }),st);
    renderer.stepGoo(deltaTime,st);
    renderer.render(st);
    context.drawImage(renderer.canvas,0,0);
    consumeFrame(context.getImageData(0,0,scratch.width,scratch.height).data);
    previous=current;
    const progress=startProgress+(endProgress-startProgress)*(frame+1)/frameCount;
    setStatus('GIF çiziliyor… '+Math.round(progress)+'%');
    frame+=1;
    return nextTick().then(stepOne);
  };
  return stepOne();
}
function exportGIF(){
  if(busy)return Promise.resolve();
  busy=true;
  const duration=Number(st.duration);
  const width=duration>6?540:720;
  const height=Math.round(width/st.aspect);
  const fps=12;
  const frameCount=duration*fps;
  const deltaTime=1/fps;
  const dynamicsSnapshot=renderer.snapshotDynamics();
  const wasPaused=st.paused;
  st.paused=true;
  return withOutputSize(width,height,()=>{
    const samples=[];
    const stride=Math.max(1,Math.floor(width*height*frameCount/24000));
    return renderGifPass(frameCount,deltaTime,imageData=>{
      sampleFrame(imageData,stride,samples);
    },0,42).then(()=>{
      setStatus('GIF paleti kuruluyor…');
      const palette=buildGifPalette(new Uint8Array(samples),256);
      const mapper=createPaletteMapper(palette);
      const frames=[];
      return renderGifPass(frameCount,deltaTime,imageData=>{
        frames.push(indexFrame(imageData,mapper));
      },42,92).then(()=>{
        setStatus('GIF kodlanıyor… 96%');
        const gif=encodeGif(frames,width,height,palette,Math.round(100/fps));
        App.download(App.stamp('hale')+'.gif',new Blob([gif],{type:'image/gif'}));
      });
    });
  }).then(()=>{
    setStatus('GIF kaydedildi');App.toast('GIF indiriliyor');
  },e=>{
    setStatus(e.message);App.toast('GIF çıkmadı: '+e.message);
  }).then(()=>{
    renderer.restoreDynamics(dynamicsSnapshot);
    st.paused=wasPaused;
    busy=false;
    syncInputs();
  });
}
/* POSTER'a özgü: o anki kareyi belgeye katman olarak bırak */
function toLayer(){
  if(!window.Editor||!Editor.addImage){App.toast('Katman eklenemedi');return;}
  renderer.render(st);
  const c=document.createElement('canvas');
  c.width=renderer.canvas.width;c.height=renderer.canvas.height;
  c.getContext('2d').drawImage(renderer.canvas,0,0);
  c._name='Hale';
  Editor.addImage(c);
  App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
}

/* ---------------- panel birimleri ---------------- */
function syncInputs(){
  for(let i=0;i<redraw.length;i++)redraw[i]();
}
/* kaydırıcı: POSTER'ın .ctl/.range birimi + App.bindRange çıktısı.
   mask=true olanlar maskeyi yeniden çizdiriyor (dizgiyi değiştiren üçü). */
function slider(par,label,id,min,max,step,key,fmt,mask){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const rg=el('div','range');
  const inp=document.createElement('input');
  inp.type='range';inp.id=id;inp.min=min;inp.max=max;if(step)inp.step=step;
  inp.value=st[key];
  rg.append(inp,document.createElement('output'));
  c.appendChild(rg);par.appendChild(c);
  const upd=App.bindRange(inp,fmt);
  inp.addEventListener('input',()=>{
    st[key]=Number(inp.value);
    interaction.updateCursorSize(st);
    if(mask)refreshMask();else requestRender();
  });
  redraw.push(()=>{
    const v=st[key];
    if(String(v)!==inp.value){inp.value=v;upd();}
  });
  return inp;
}
function dropdown(par,label,id,opts,get,set){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const sel=document.createElement('select');sel.id=id;
  opts.forEach(o=>{
    const op=document.createElement('option');op.value=o.v;op.textContent=o.t;sel.appendChild(op);
  });
  sel.value=get();
  c.appendChild(sel);par.appendChild(c);
  sel.addEventListener('change',()=>{set(sel.value);syncInputs();});
  redraw.push(()=>{if(sel.value!==get())sel.value=get();});
  return sel;
}
function picker(par,label,key){
  const row=el('div','colorrow');
  const inp=document.createElement('input');
  inp.type='color';inp.value=st[key];
  const span=el('span',null,label);
  row.append(inp,span);par.appendChild(row);
  inp.addEventListener('input',()=>{st[key]=inp.value;requestRender();});
  redraw.push(()=>{if(inp.value!==st[key])inp.value=st[key];});
  return row;
}
/* yüzde: özgünün formatSlider'ı ile aynı — 10'un altında ve kesirliyse bir basamak */
function pct(value){
  const percentage=value*100;
  return (percentage<10&&percentage%1?percentage.toFixed(1):Math.round(percentage))+'%';
}
const dec=value=>value.toFixed(2);
const cnt=value=>String(Math.round(value));
const fine=value=>value.toFixed(4);

/* ---------------- çalışma alanı ---------------- */
function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','ha-pane');pane.id='haPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="ha-wrap">'+
      '<div class="ha-board" id="haBoard">'+
        '<canvas id="haCv" role="img" '+
          'aria-label="Eriyen yazı ve ısıl hale"></canvas>'+
        '<div class="ha-ring" id="haRing" aria-hidden="true"></div>'+
      '</div>'+
      '<p class="ha-hint">İşin üstünde gezin — değdiğin yer eriyor. '+
        '<span id="haMode">OTOMATİK TARAMA</span> · <span id="haSize">—</span></p>'+
      '<div class="ha-acts">'+
        '<button class="ha-big" id="haPng" type="button">PNG indir</button>'+
        '<button class="ha-big" id="haWebm" type="button">WebM indir</button>'+
        '<button class="ha-big" id="haGif" type="button">GIF indir</button>'+
        '<button class="ha-big" id="haLayer" type="button">Katmana ekle</button>'+
      '</div>'+
      '<p class="ha-hint" id="haStatus" aria-live="polite"></p>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('haCv');ring=$('haRing');board=$('haBoard');
  modeOut=$('haMode');sizeOut=$('haSize');statusOut=$('haStatus');
  $('haPng').addEventListener('click',exportPNG);
  $('haWebm').addEventListener('click',exportWebM);
  $('haGif').addEventListener('click',exportGIF);
  $('haLayer').addEventListener('click',toLayer);
}

function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel ha-panel');panel.id='haPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 yazı ---- */
  const s1=block(panel,'Yazı');
  const ta=document.createElement('textarea');
  ta.className='ha-text';ta.rows=6;ta.spellcheck=false;ta.value=st.text;
  ta.setAttribute('aria-label','Yazı içeriği');
  ta.addEventListener('input',()=>{st.text=ta.value;refreshMask();});
  redraw.push(()=>{if(ta.value!==st.text)ta.value=st.text;});
  s1.appendChild(ta);
  dropdown(s1,'Yazı tipi','haFont',
    Object.keys(FONT_OPTIONS).map(k=>({v:k,t:FONT_LABELS[k]||k})),
    ()=>st.font,v=>{
      st.font=v;st.customFont='';
      loadBuiltInFont(v).then(()=>refreshMask(),()=>refreshMask());
    });
  slider(s1,'Boyut','haSize2',0.5,1.3,0.01,'fontScale',pct,true);
  slider(s1,'Harf aralığı','haTrack',-0.08,0.1,0.001,'tracking',dec,true);
  slider(s1,'Satır aralığı','haLead',0.65,1.3,0.01,'leading',dec,true);
  dropdown(s1,'Hizalama','haAlign',
    [{v:'left',t:'Sol'},{v:'center',t:'Orta'},{v:'right',t:'Sağ'}],
    ()=>st.align,v=>{st.align=v;refreshMask();});
  dropdown(s1,'Harf','haCase',
    [{v:'true',t:'Büyük harf'},{v:'false',t:'Olduğu gibi'}],
    ()=>String(st.uppercase),v=>{st.uppercase=v==='true';refreshMask();});
  picker(s1,'Mürekkep','textColor');
  /* yazı tipi yükleme — özgünde olduğu gibi 400 ağırlıkla kullanılıyor */
  const fontRow=el('div','actions');
  const fontBtn=el('button','wide','Yazı tipi yükle');fontBtn.type='button';
  const fontIn=document.createElement('input');
  fontIn.type='file';fontIn.accept='.ttf,.otf,.woff,.woff2,font/*';fontIn.hidden=true;
  fontBtn.addEventListener('click',()=>fontIn.click());
  const fontNote=el('p','note','Gömülü yazı tipi');
  fontIn.addEventListener('change',()=>{
    const file=fontIn.files&&fontIn.files[0];
    if(!file)return;
    fontNote.textContent='Yazı tipi yükleniyor…';
    loadCustomFont(file).then(family=>{
      st.customFont=family;
      fontNote.textContent=file.name;
      refreshMask();
    },e=>{
      st.customFont='';
      fontNote.textContent='Yazı tipi açılamadı: '+e.message;
      refreshMask();
    });
  });
  fontRow.append(fontBtn,fontIn);
  s1.append(fontRow,fontNote);
  redraw.push(()=>{if(!st.customFont&&!/yükleniyor|açılamadı/.test(fontNote.textContent))
    fontNote.textContent='Gömülü yazı tipi';});

  /* ---- 02 kip ---- */
  const s2=block(panel,'Kip');
  const modes=el('div','ha-modes');
  [['manual','Elle'],['auto','Otomatik'],['words','Sözcük']].forEach(m=>{
    const b=el('button','ha-mode',m[1]);b.type='button';b.dataset.mode=m[0];
    b.addEventListener('click',()=>{
      st.mode=m[0];
      interaction.resetClock();
      syncInputs();requestRender();
    });
    modes.appendChild(b);
  });
  s2.appendChild(modes);
  redraw.push(()=>{
    modes.querySelectorAll('.ha-mode').forEach(b=>
      b.classList.toggle('on',b.dataset.mode===st.mode));
    updateModeHud();
  });
  const pauseBtn=el('button','wide','Duraklat');pauseBtn.type='button';
  pauseBtn.addEventListener('click',()=>{
    st.paused=!st.paused;
    syncInputs();requestRender();
  });
  s2.appendChild(pauseBtn);
  redraw.push(()=>{
    pauseBtn.textContent=st.paused?'Oynat':'Duraklat';
    pauseBtn.classList.toggle('accent',st.paused);
  });
  s2.appendChild(el('p','note','Elle: işaretçiyle boya. Otomatik: kendi gezinir. '+
    'Sözcük: harf, sözcük ya da satırları sırayla ısıtır.'));

  /* ---- 03 sözcük taraması ---- */
  const s3=block(panel,'Sözcük taraması');
  dropdown(s3,'Tarama birimi','haUnit',
    [{v:'character',t:'Harf'},{v:'word',t:'Sözcük'},{v:'line',t:'Satır'}],
    ()=>st.scanUnit,v=>{
      st.scanUnit=v;
      interaction.clearPicks();interaction.resetClock();requestRender();
    });
  dropdown(s3,'Tarama sırası','haOrder',
    [{v:'sequence',t:'Sırayla'},{v:'shuffle',t:'Karışık'},{v:'pick',t:'Tıkla seç'}],
    ()=>st.scanOrder,v=>{
      st.scanOrder=v;
      interaction.resetClock();requestRender();
    });
  slider(s3,'Eşzamanlı ses','haVoices',1,4,1,'scanVoices',cnt);
  slider(s3,'Okuma ritmi','haRhythm',0,1,0.01,'scanRhythm',pct);
  s3.appendChild(el('p','note','"Sözcük" kipinde kullanılır. "Tıkla seç" sırasında '+
    'zaman durur: bastığın birim ısınır, bir daha basınca bırakır.'));

  /* ---- 04 ısı fırçası ---- */
  const s4=block(panel,'Isı fırçası');
  slider(s4,'Fırça boyu','haBrush',0.005,0.25,0.0025,'brushSize',pct);
  slider(s4,'Fırça kenarı','haEdge',0,1,0.01,'brushEdgeBlur',pct);
  slider(s4,'Isı gücü','haHeat',0.2,1.5,0.01,'heatStrength',dec);
  slider(s4,'Isı sürmesi','haSustain',0,3,0.05,'heatSustain',dec);
  slider(s4,'İz uzunluğu','haTrail',0,0.95,0.01,'trail',pct);
  slider(s4,'Erime yükselişi','haRise',0.05,4,0.05,'gooRise',dec);
  slider(s4,'Erime oturması','haDwell',0.2,8,0.1,'gooDwell',dec);
  slider(s4,'Otomatik hız','haSpeed',0.2,2.5,0.01,'autoSpeed',dec);
  slider(s4,'Dikey salınım','haWobble',0,1,0.01,'wobble',pct);
  const clearBtn=el('button','wide','Isı izini temizle');clearBtn.type='button';
  clearBtn.addEventListener('click',()=>{
    renderer.clearHeat();
    interaction.clearPicks();interaction.resetClock();requestRender();
  });
  s4.appendChild(clearBtn);
  s4.appendChild(el('p','note','"Isı sürmesi" işaretçi kalktıktan sonra da beslemeyi '+
    'sürdürür. "Yükseliş" ve "oturma" harflerin ne kadar yavaş şişip tekrar '+
    'keskinleştiğini belirler.'));

  /* ---- 05 etki ---- */
  const s5=block(panel,'Etki');
  const pg=el('div','ha-presets');s5.appendChild(pg);
  Object.keys(PALETTES).forEach(name=>{
    const b=el('button','ha-preset');b.type='button';b.dataset.palette=name;
    b.title=PALETTE_LABELS[name]+' paletini uygula';
    b.innerHTML='<span class="ha-pname">'+PALETTE_LABELS[name]+'</span>'+
      '<span class="ha-pcols">'+
      PALETTES[name].map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>';
    b.addEventListener('click',()=>{
      applyPalette(name);syncInputs();requestRender();
      App.toast('Palet: '+PALETTE_LABELS[name]);
    });
    pg.appendChild(b);
  });
  const bar=el('div','ha-bar');s5.appendChild(bar);
  /* dört rol rengi: uzak · dış · iç · sıcak */
  ['Uzak','Dış','İç','Sıcak'].forEach((name,index)=>{
    const row=el('div','colorrow');
    const inp=document.createElement('input');
    inp.type='color';inp.value=st.palette[index];
    row.append(inp,el('span',null,name));
    s5.appendChild(row);
    inp.addEventListener('input',()=>{
      st.palette[index]=inp.value;
      st.paletteName='custom';
      syncInputs();requestRender();
    });
    redraw.push(()=>{if(inp.value!==st.palette[index])inp.value=st.palette[index];});
  });
  redraw.push(()=>{
    bar.style.background=paletteCss(st.palette);
    pg.querySelectorAll('.ha-preset').forEach(b=>
      b.classList.toggle('on',b.dataset.palette===st.paletteName));
  });
  slider(s5,'Kontur kalınlığı','haContour',0,1,0.01,'contourWidth',pct);
  slider(s5,'Parıltı yarıçapı','haGlow',0,1,0.01,'glowRadius',pct);
  slider(s5,'Erime miktarı','haAmount',0,1,0.01,'gooAmount',pct);
  slider(s5,'Erime yayılması','haSpread',0,1,0.01,'gooSpread',pct);
  slider(s5,'Akışkanlık','haVisc',0,1,0.01,'gooViscosity',pct);
  slider(s5,'Erime eşiği','haThresh',0.3,0.62,0.005,'gooThreshold',dec);
  slider(s5,'Dağılma','haDissolve',0,1,0.01,'gooDissolve',pct);
  slider(s5,'Yoğunluk eğilimi','haBias',0,1,0.01,'densityBias',pct);
  slider(s5,'Çekirdek renklenmesi','haCore',0,1,0.01,'coreColorization',pct);
  slider(s5,'Etki şiddeti','haInt',0.4,1.8,0.01,'effectIntensity',dec);

  /* ---- 06 doku ---- */
  const s6=block(panel,'Doku');
  picker(s6,'Zemin','backgroundColor');
  picker(s6,'Kağıt tonu','paperTint');
  slider(s6,'Baskı taneciği','haGrain',0,0.6,0.01,'grain',pct);
  slider(s6,'Tanecik boyu','haGrainSz',1,8,0.1,'grainSize',dec);
  slider(s6,'Renk kaçığı','haMisreg',0,0.006,0.0001,'misregistration',fine);

  /* ---- 07 tuval ve çıkış ---- */
  const s7=block(panel,'Tuval ve çıkış');
  dropdown(s7,'Biçim','haAspect',
    [{v:'0.8',t:'4 : 5 dikey'},{v:'1',t:'1 : 1 kare'},
     {v:'0.5625',t:'9 : 16 hikâye'},{v:'1.7778',t:'16 : 9 yatay'}],
    ()=>String(st.aspect),v=>{st.aspect=Number(v);setPreviewSize();});
  dropdown(s7,'Yükseklik','haOutH',
    [{v:'1200',t:'1200 px'},{v:'2400',t:'2400 px'},{v:'3200',t:'3200 px'}],
    ()=>String(st.exportHeight),v=>{st.exportHeight=Number(v);});
  dropdown(s7,'Hareket süresi','haDur',
    [{v:'4',t:'4 saniye'},{v:'6',t:'6 saniye'},{v:'10',t:'10 saniye'}],
    ()=>String(st.duration),v=>{st.duration=Number(v);});
  const a7=el('div','actions');
  const b1=el('button','wide accent','PNG indir ↓');b1.type='button';
  b1.addEventListener('click',exportPNG);
  const b2=el('button','wide','WebM indir ↓');b2.type='button';
  b2.addEventListener('click',exportWebM);
  a7.append(b1,b2);s7.appendChild(a7);
  const b3=el('button','wide','GIF indir ↓');b3.type='button';
  b3.addEventListener('click',exportGIF);
  s7.appendChild(b3);
  const lay=el('button','wide','Katmana ekle');lay.type='button';
  lay.addEventListener('click',toLayer);s7.appendChild(lay);
  s7.appendChild(el('p','note','PNG o anki kareyi kaydeder. WebM canlı kayıt alır. '+
    'GIF temiz bir döngü çizer — ekranda görünenin aynısını tekrar eder.'));

  /* ---- 08 bütünü değiştir ---- */
  const s8=block(panel,'Bütünü değiştir');
  const a8=el('div','actions');
  const sh=el('button','wide','Karıştır');sh.type='button';
  sh.addEventListener('click',()=>{
    randomizeLook();
    syncInputs();
    /* Karıştır'ın dokunduğu her şey bir render değişkeni: harflerin
       geometrisini değiştirmiyor, yani maske ve yoğunluk hâlâ geçerli,
       yalnız kare yeniden çizilecek. Isı alanı çalışmaya devam ediyor —
       iş değişimin içinden geçiyor, kesilip yeniden başlamıyor. */
    interaction.updateCursorSize(st);
    requestRender();
    setStatus('');
  });
  const rs=el('button','wide','Sıfırla');rs.type='button';
  rs.addEventListener('click',()=>{
    resetState();
    syncInputs();
    renderer.clearHeat();
    interaction.resetClock();
    setPreviewSize();
    setStatus('');
    App.toast('Hale sıfırlandı');
  });
  a8.append(sh,rs);s8.appendChild(a8);
  s8.appendChild(el('p','note','Karıştır yalnız görünümü değiştirir — yazı, yazı tipi '+
    've dizgi olduğu gibi kalır.'));
}

/* ---------------- kurulum ---------------- */
function loadBuiltInFont(name){
  if(!document.fonts||!FONT_LOAD_DESCRIPTORS[name])return Promise.resolve();
  return document.fonts.load(FONT_LOAD_DESCRIPTORS[name]);
}
function loadBuiltInFonts(){
  if(!document.fonts)return Promise.resolve();
  return Promise.all(Object.keys(FONT_LOAD_DESCRIPTORS).map(loadBuiltInFont));
}
function build(){
  if(built)return;
  built=true;
  buildPane();
  if(!cv)return;
  try{
    renderer=new ThermalRenderer(cv);
  }catch(e){
    /* WebGL yoksa alan açılıyor ama boş kalıyor — panel kurulmuyor */
    const b=$('haBoard');
    if(b)b.innerHTML='<p class="ha-fail">Bu tarayıcı WebGL başlatamıyor. '+
      'Chrome, Edge, Firefox ya da Safari\'nin güncel bir sürümünü dene.</p>';
    console.error(e);
    return;
  }
  ok=true;
  interaction=new HeatInteraction(cv,ring);
  buildPanel();
  syncInputs();
  /* yüzler inmeden ölçülen yazı kayık çıkıyor — hazır olunca maskeyi bir daha kur */
  setPreviewSize();
  loadBuiltInFonts().then(()=>refreshMask(),()=>refreshMask());
}
/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar.
   Çıkarken döngü duruyor — arkada WebGL döndürmenin anlamı yok. */
function sync(tool){
  if(!built){
    if(tool!=='halo')return;
    build();
  }
  const on=tool==='halo';
  const pane=$('haPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    if(ok){
      interaction.resetClock();
      requestRender();
      startLoop();
    }
  }else{
    stopLoop();
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
  }
}

window.Halo={sync,
  get state(){return st;},
  /* testler için: motor parçaları doğrudan çağrılabilsin.
     _step zaman girdisini DIŞARIDAN alıyor — headless Chrome'da
     requestAnimationFrame sanal zamanla akmıyor (tessera'nın dersi),
     o yüzden karşılaştırma döngüden ayrı sürülüyor. */
  _build:build,
  _ok:()=>ok,
  _renderer:()=>renderer,
  _interaction:()=>interaction,
  _cv:()=>cv,
  _mask:(w,h)=>rasterizeText(w,h),
  _maskCv:()=>maskCanvas,
  _densityCv:()=>densityCanvas,
  _resize:(w,h)=>resizeArtwork(w,h),
  _refreshMask:p=>refreshMask(p),
  _render:()=>renderer.render(st),
  _set:o=>{Object.assign(st,o);syncInputs();},
  _setMask:o=>{Object.assign(st,o);refreshMask();syncInputs();},
  _clear:()=>{renderer.clearDynamics();},
  /* sabit dt ile n adım: iki taraf aynı sayıda adım atınca aynı kareyi vermeli */
  _step:(dt,time,targets)=>{
    const brushes=st.mode==='words'
      ?scanBrushes(time,targets||interaction.scanTargets)
      :(st.mode==='manual'?[]:[{
          from:autoBrushAt(Math.max(0,time-dt),interaction.bounds,st.autoSpeed,st.wobble),
          to:autoBrushAt(time,interaction.bounds,st.autoSpeed,st.wobble),
          active:1,radius:st.brushSize
        }]);
    renderer.stepHeat(dt,brushes,st);
    renderer.stepGoo(dt,st);
    renderer.render(st);
  },
  _pixels:()=>{
    const gl=renderer.gl;
    const px=new Uint8Array(renderer.width*renderer.height*4);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.readPixels(0,0,renderer.width,renderer.height,gl.RGBA,gl.UNSIGNED_BYTE,px);
    return px;
  },
  _scan:{buildScanTimeline,scanAt,roundOrder,scanBrushes,capsuleBrush,unitsOf:scanUnits},
  _rand:{randomizeLook,randomPalette,hslToHex},
  _gif:{buildGifPalette,createPaletteMapper,encodeGif,sampleFrame,indexFrame,lzwEncode},
  _frame:()=>renderer.frame,
  _palettes:PALETTES,_fonts:FONT_OPTIONS,_defaults:DEFAULTS};
})();
