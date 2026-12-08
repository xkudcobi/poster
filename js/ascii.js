/* POSTER — ASCII stüdyo: görseli, GIF'i ya da videoyu karakterlere çevirir.

   Motor dışarıdan alındı (sahibinin izniyle, 2026-12-08; izin ve söküm kaydı
   depo içindeki taşıma notlarında). Motor MIT lisanslı ve tarayıcıda çalışan
   bir ESM paketi: `js/vendor/ascii-engine/` altında birebir duruyor ve araç
   açılınca ilk kez yükleniyor (2 MB'ı ana sayfada ödemiyoruz).

   Motorun içindeki üçüncü taraf parçaların lisansları
   `js/vendor/ascii-engine/licenses/` altında — onlar birlikte taşınmak
   zorunda, bkz. o klasördeki README.

   Bizim yazdığımız yalnız kabuk: POSTER'ın sağ paneli, Türkçe arayüz,
   PNG/JPG/GIF/MP4/WebM indirme, düz metin ve "katmana ekle".

   Kendi çalışma alanı olan bir araç (bkz. js/cut.js, js/kinetik.js):
   POSTER'ın rayı ve katman paneli bu alanda susar, belgeye kendiliğinden
   dokunmaz.

   Dışarıya yalnız window.Ascii çıkıyor. */
(function(){
const $=id=>document.getElementById(id);
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}

/* ---------------- motor: ilk açılışta yüklenir ---------------- */
let S=null,loading=null,C=null,cloading=null;
function engine(){
  if(S)return Promise.resolve(S);
  if(!loading){
    const url=new URL('js/vendor/ascii-engine/studio.js',document.baseURI).href;
    loading=import(url).then(m=>{S=m;return m;},e=>{loading=null;throw e;});
  }
  return loading;
}
/* metne çevirme motorun /core girişinde: ayrı dosya, ilk gerekince gelir */
function core(){
  if(C)return Promise.resolve(C);
  if(!cloading){
    const url=new URL('js/vendor/ascii-engine/core.js',document.baseURI).href;
    cloading=import(url).then(m=>{C=m;return m;},e=>{cloading=null;throw e;});
  }
  return cloading;
}

/* ---------------- kataloglar (motorun kendi kimlikleri) ----------------
   Etiketler Türkçe, kimlikler motorun: biçem/algoritma adları aynen geçer. */
const STYLES=[
  {g:'Karakter ve desen',o:[
    ['ascii','ASCII'],['blocks','Blok'],['braille','Braille'],['dots','Nokta'],
    ['lines','Çizgi'],['cross','Çapraz tarama'],['diagonal','Eğik çizgi'],
    ['diamond','Baklava'],['mixed','Karışık'],['pixel','Piksel'],
    ['mosaic','Mozaik'],['lego','Lego'],['voxel','Voksel'],['disco','Disko'],
    ['dither','Tarama (dither)'],['hex','Altıgen'],['led','LED'],['cmyk','CMYK']]},
  {g:'Baskı',o:[
    ['stipple','Noktalama'],['engraving','Gravür'],['crosshatch','Çapraz hat'],
    ['woodblock','Ağaç baskı'],['risograph','Riso'],['pointillism','Puantilizm']]},
  {g:'Çizgi işi',o:[
    ['topography','Eşyükselti'],['flow','Akış alanı'],['truchet','Truchet'],
    ['schematic','Şema'],['sketch','Karakalem'],['neon','Neon'],
    ['neongrid','Neon ızgara'],['lattice','Kafes'],['isometric','İzometrik']]},
  {g:'Renk ve ekran',o:[
    ['thermal','Termal'],['cyanotype','Siyanotip'],['duotone','İki mürekkep'],
    ['warhol','Pop art'],['lofi','Lo-fi'],['comic','Çizgi roman'],
    ['posterize','Posterize'],['mezzotint','Mezzotint'],['pixelsort','Piksel dizme'],
    ['anaglyph','Anaglif'],['glitch','Bozulma'],['keycap','Tuş kapağı']]}
];
const CHARSETS=[
  ['standard','Klasik ASCII'],['asciify','İmza rampası'],['minimal','En az'],
  ['detailed','Ayrıntılı'],['letters','Harfler'],['technical','Teknik'],
  ['blocks','Ton blokları'],['braille','Braille'],['fish','Balık'],
  ['kanji','Kanji'],['bars','Çubuk'],['quadrants','Çeyrek'],
  ['katakana','Katakana'],['matrix','Matrix'],['dots','Nokta'],
  ['geometric','Geometrik'],['math','Matematik'],['stars','Yıldız'],
  ['circuit','Devre'],['numbers','Sayı'],['binary','İkilik'],
  ['bourke','70 kademe'],['terminal','Terminal']
];
const RATIOS=[['original','Özgün'],['16:9','16:9'],['9:16','9:16'],['1:1','1:1'],
  ['4:3','4:3'],['3:4','3:4'],['21:9','21:9']];
const BACKDROPS=[['solid','Düz renk'],['transparent','Saydam'],['source','Kaynak'],
  ['blurred','Bulanık kaynak'],['gradient','Geçiş']];
const COLORMODES=[{v:'accent',t:'Tek mürekkep'},{v:'source',t:'Kaynak rengi'},{v:'gray',t:'Gri'}];
const DITHERS=[['none','Yok'],['bayer2','Bayer 2'],['bayer4','Bayer 4'],['bayer8','Bayer 8'],
  ['bayer16','Bayer 16'],['floyd-steinberg','Floyd–Steinberg'],['atkinson','Atkinson'],
  ['stucki','Stucki'],['sierra','Sierra'],['sierra-lite','Sierra lite'],['burkes','Burkes'],
  ['jarvis','Jarvis'],['halftone','Yarım ton'],['lines','Çizgi'],['noise','Gürültü'],
  ['vertical-lines','Dikey çizgi'],['diagonal-lines','Eğik çizgi'],['radial','Işınsal'],
  ['blue-noise','Mavi gürültü']];
const PALETTES=[['original','Özgün'],['mono','Tek renk'],['gray4','Gri 4'],['gray8','Gri 8'],
  ['rgb8','RGB 8'],['asciify','Altın'],['cyberpunk','Cyberpunk'],['pastel','Pastel'],
  ['gameboy','Game Boy'],['cga','CGA'],['pico8','PICO-8'],['c64','C64'],['amber','Kehribar'],
  ['ice','Buz'],['risograph','Riso'],['sepia','Sepya'],['nord','Nord'],['dusk','Alacakaranlık']];
const MOTIONS=[['none','Kapalı'],['relight','Işığı gezdir'],['sheen','Parlama'],
  ['glow','Işık hâlesi'],['shimmer','Pırıltı'],['parallax','Paralaks'],['push','Yavaş yaklaşma'],
  ['focus','Odak kayması'],['mist','Pus'],['current','Akış'],['develop','Banyo']];
const HOVERS=[['none','Kapalı'],['trail','İz'],['water','Su'],['contour','Eşyükselti'],
  ['dissolve','Dağılma'],['silk','İpek'],['vortex','Girdap'],['magnetic','Mıknatıs'],
  ['scatter','Serpme'],['ripple','Halka'],['bleed','Mürekkep'],['smudge','Yayma'],
  ['loupe','Mercek'],['reveal','Açığa çıkar'],['repel','İtme'],['lens','Mercek izi'],
  ['elastic','Esneme'],['etch','Kabartma'],['tilt','Eğim'],['haze','Isı dalgası']];
/* motorun kendi figlet yüzleri (31): kimlikler motorun, adlar olduğu gibi */
const FONTS=['Standard','Slant','Small','Big','Banner','Block','Bubble','Digital',
  'Doom','Lean','Mini','Script','Shadow','Speed','Starwars','Stop','Straight',
  'Thin','ThreeD','Univers','Wavy','AnsiShadow','Colossal','Banner3','Isometric1',
  'Ghost','Graffiti','Larry3D','Ogre','Bloody','Cyberlarge'].map(f=>[f,f]);
/* hazır görünümler: üretilen katalog (js/asciilooks.js, 82 kayıt).
   Öbek adları Türkçe, kimlikler kataloğun. */
const LOOKGROUPS=[['Projects','İş için'],['Composed','Kurgulu'],['Finished','Bitirilmiş'],
  ['Characters','Karakter'],['Dither','Tarama'],['Print','Baskı'],['Tiles','Karo'],
  ['Lines','Çizgi'],['Colour','Renk'],['Screen','Ekran']];
function lookOpts(){
  const all=window.AsciiLooks||[];
  const out=[[ '','—' ]];
  LOOKGROUPS.forEach(g=>{
    const list=all.filter(l=>l.cat===g[0]).map(l=>[l.id,l.label]);
    if(list.length)out.push({g:g[1],o:list});
  });
  /* kataloğun öbeği listede yoksa gene de göster */
  const known=LOOKGROUPS.map(g=>g[0]);
  const rest=all.filter(l=>known.indexOf(l.cat)<0).map(l=>[l.id,l.label]);
  if(rest.length)out.push({g:'Diğer',o:rest});
  return out;
}
const lookBy=id=>(window.AsciiLooks||[]).find(l=>l.id===id)||null;

/* ---------------- durum ---------------- */
let settings=null;                  /* motorun tam ayar nesnesi */
let inst=null;                      /* mountStudio örneği */
let source=null;                    /* File | string (örnek sahne: blob url) */
let srcName='';                     /* panelde gösterilen ad */
let isMotion=false;                 /* video ya da GIF mi: animasyon çıktıları açılır */
let media={w:1200,h:800};           /* kaynağın kendi ölçüsü */
let raw=null;                       /* kaynağın ham bir karesi: metne çevirmek için */
let lastAscii='';                   /* yazıdan üretildiyse figlet metninin kendisi */
let fontName='Standard';            /* seçili figlet yüzü */
let curLook='';                     /* seçili hazır görünümün kimliği */
let lookNote=null,hoverNote=null;                  /* görünümün özetini gösteren satır */
/* Üstünde gezinme (hover) motorun en pahalı parçası: imleç kıpırdadıkça
   yeniden çiziyor. Varsayılanı KAPALI; düğmeyle açılır, kapatınca son
   seçilen etki hatırlanır. Hazır görünümler kendi etkisini getirse de
   bu düğme son sözü söyler (bkz. hoverApply). */
let hoverOn=false;
let hoverPick='trail';
let cv=null,panel=null,built=false,busy=false;
/* Canlı katman (js/asciigl.js): ASCII çizimine dokunmaz, arkasına ya da
   üstüne biner. Ayarları motorun ayar nesnesinde DEĞİL burada duruyor —
   motor dışarıdan gelen bir paket, bilmediği alanları yutabilir. */
let glCv=null,glInst=null,glSet=null,glNote=null;
const redraw=[];                    /* seçili durumu yeniden boyayan parçalar */
const sync2=()=>redraw.forEach(f=>f());

/* ---------------- panel yardımcıları (POSTER geleneği) ---------------- */
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}
function toggles(par,label,cls,opts,get,set){
  const c=el('div','ctl');
  if(label)c.appendChild(el('label',null,'<span>'+label+'</span>'));
  const g=el('div','toggles '+cls);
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
/* açılır liste: düz dizi ya da {g,o} öbekleri */
function pick(par,label,id,opts,get,set){
  const c=el('div','ctl');
  const lb=el('label',null,'<span>'+label+'</span>');lb.setAttribute('for',id);
  c.appendChild(lb);
  const sel=document.createElement('select');sel.id=id;
  const add=(host,pair)=>{
    const o=document.createElement('option');o.value=pair[0];o.textContent=pair[1];
    host.appendChild(o);
  };
  opts.forEach(o=>{
    if(o&&o.g){
      const gr=document.createElement('optgroup');gr.label=o.g;
      o.o.forEach(p=>add(gr,p));sel.appendChild(gr);
    }else add(sel,o);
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
  const mark=()=>App.setRange(r,get());
  redraw.push(mark);
  return r;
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
    b.addEventListener('click',it.fn);
    if(it.id)b.id=it.id;
    a.appendChild(b);
  });
  par.appendChild(a);
  return a;
}

/* ---------------- ayar değişikliği ---------------- */
/* Motorun kendi birleştiricisi: iç içe öbekler birleşir, diziler yer değiştirir. */
function put(patch){
  if(!S||!settings)return;
  settings=S.updateStudioSettings(settings,patch);
  if(inst)inst.update(settings);
  sync2();
}
const get=path=>{
  let v=settings;
  for(const k of path.split('.')){if(v==null)return undefined;v=v[k];}
  return v;
};
/* tek yoldan yama kur: 'effects.grain' → {effects:{grain:v}} */
function set(path,v){
  const keys=path.split('.'),patch={};
  let cur=patch;
  keys.forEach((k,i)=>{if(i===keys.length-1)cur[k]=v;else cur=cur[k]={};});
  put(patch);
}

/* ---------------- kaynak ve bağlama ---------------- */
/* Kaynağın kendi ölçüsünü öğren: oran "özgün" olduğunda tuvali buna göre kurarız. */
function probe(src){
  return new Promise(res=>{
    const url=typeof src==='string'?src:URL.createObjectURL(src);
    const kind=typeof src==='string'?(/\.(mp4|webm|mov)$/i.test(src)?'video':'image')
      :(/^video\//.test(src.type)?'video':'image');
    const done=(w,h,motion,node)=>{
      /* ham kare: "metni kopyala" ve ölçü için. Video ise ilk karesi. */
      raw=null;
      if(node&&w&&h){
        try{
          const c=document.createElement('canvas');
          c.width=w;c.height=h;
          c.getContext('2d').drawImage(node,0,0,w,h);
          raw=c;
        }catch(e){}
      }
      if(typeof src!=='string')URL.revokeObjectURL(url);
      res({w:w||1200,h:h||800,motion:!!motion});
    };
    if(kind==='video'){
      const v=document.createElement('video');
      v.preload='metadata';v.muted=true;
      v.onloadedmetadata=()=>{
        /* ilk kareyi bekle: metadata'da tuval henüz boş */
        v.onseeked=()=>done(v.videoWidth,v.videoHeight,true,v);
        try{v.currentTime=0.04;}catch(e){done(v.videoWidth,v.videoHeight,true,null);}
      };
      v.onerror=()=>done(1200,800,true);
      v.src=url;
    }else{
      const gif=typeof src==='string'?/\.gif$/i.test(src):/gif/i.test(src.type||'');
      const i=new Image();
      i.onload=()=>done(i.naturalWidth,i.naturalHeight,gif,i);
      i.onerror=()=>done(1200,800,gif);
      i.src=url;
    }
  });
}
/* Tuvalin arka ölçüsünü MOTOR kuruyor: ona kaynağın mantıksal kutusunu
   veriyoruz, o `studioDimensions` ile oranı ve döndürmeyi kendisi uyguluyor
   ve `canvas.width`'i kendisi yazıyor. Burada kutuyu elle yazmak lazım değil —
   yazsak motor bir sonraki karede üstüne yazar ve önizleme bir adım geride
   kalır (ölçüldü: oran değişimi bir değişiklik gecikmeli görünüyordu). */
function box(){
  const max=1100,s=Math.min(1,max/Math.max(media.w,media.h));
  return [Math.max(16,Math.round(media.w*s)),Math.max(16,Math.round(media.h*s))];
}
/* motor bağlanmadan önce tuval boş kalmasın diye bir başlangıç ölçüsü */
function fit(){
  const b=box();
  if(!inst){cv.width=b[0];cv.height=b[1];}
  return b;
}
async function mount(){
  if(!source)return;
  const m=await engine();
  if(!settings)settings=m.normalizeStudioSettings({});
  if(inst){inst.destroy();inst=null;}
  fit();
  try{
    const b=box();
    inst=await m.mountStudio(cv,source,{
      settings,
      width:b[0],height:b[1],
      maxDimension:1280,
      maxCells:30000,
      onError:e=>App.toast('ASCII: '+(e&&e.message||'çizilemedi'))
    });
  }catch(e){
    App.toast('ASCII: kaynak açılamadı');
    return;
  }
  hint();
}
async function useSource(src,name){
  source=src;srcName=name||'';
  if(!/^Yazı: /.test(srcName))lastAscii='';
  const p=await probe(src);
  media={w:p.w,h:p.h};isMotion=p.motion;
  await mount();
  const em=$('asEmpty');
  if(em)em.hidden=!!source;   /* "bir kaynak seç" perdesi kaynak gelince kalkar */
  sync2();
}
function hint(){
  const h=$('asHint');if(!h)return;
  const bits=[];
  if(srcName)bits.push(srcName);
  bits.push(cv.width+'×'+cv.height);
  if(isMotion)bits.push('hareketli kaynak — GIF · MP4 · WebM açık');
  else bits.push('üstünde gezin: etkileşim canlı, çıktıya girmez');
  h.textContent=bits.join(' · ');
}

/* örnek sahne: ağa gitmeden, POSTER'ın kendi üretilmiş sahnesi */
function sampleSource(){
  return App.synthScene().then(c=>new Promise(res=>{
    c.toBlob(b=>res(new File([b],'ornek.png',{type:'image/png'})),'image/png');
  }));
}

/* ---------------- canlı katman ----------------
   Katman ASCII tuvalinin tam üstünde duran ikinci bir tuval. Kapalıyken
   rAF sayacı DURUYOR (ASCII stüdyonun gezinme dersi: açık kalan bir sayaç
   makineyi boşuna yorar) ve tuval temizleniyor. */
function glReady(){
  if(!window.AsciiGL||!glCv)return false;
  if(!glSet)glSet=AsciiGL.defaults();
  if(!glInst){
    glInst=AsciiGL.mount(glCv,()=>glSet,{pointerTarget:$('asStack')||glCv});
  }
  return true;
}
/* Katmanı duruma göre çalıştır/durdur, kutuyu ASCII tuvaline eşitle. */
function glApply(){
  const board=$('asBoard');
  if(!glReady()){if(board)board.classList.remove('gl-on','gl-above');return;}
  const on=!!glSet.glOn;
  if(board){
    board.classList.toggle('gl-on',on);
    board.classList.toggle('gl-above',on&&glSet.glPos==='above');
  }
  glCv.style.opacity=on?String(Math.max(0,Math.min(1,glSet.glOpacity))):'0';
  if(on){glInst.reseed();glInst.start();}
  else{glInst.stop();glInst.clear();}
  glHint();
}
/* Panelin uyarı satırı: "arkada" seçiliyken ASCII'nin arka planı opaksa
   katman hiç görünmez — bunu söylemek gerekiyor, yoksa ayar bozuk sanılıyor. */
function glHint(){
  if(!glNote)return;
  if(!glSet||!glSet.glOn){
    glNote.textContent='Kapalı: katman çizilmiyor, makine boşuna çalışmıyor.';
    glNote.classList.remove('warn');
    return;
  }
  const behind=glSet.glPos!=='above';
  const backdrop=get('backdrop.mode');
  if(behind&&backdrop!=='transparent'){
    glNote.textContent='Katman ASCII\'nin ARKASINDA ama Tuval → Arka plan '+
      '"'+(backdrop||'düz renk')+'": opak arka plan katmanı tamamen kapatır. '+
      'Aşağıdaki düğmeyle saydama çek ya da "Üstte"yi seç.';
    glNote.classList.add('warn');
  }else{
    glNote.textContent=behind
      ?'Katman ASCII\'nin arkasında: saydam yerlerden görünüyor.'
      :'Katman ASCII\'nin üstünde: karakterlerin üzerine biniyor.';
    glNote.classList.remove('warn');
  }
}
/* Çıktıya birleştir: katman çıktı ölçüsünde yeniden çizilir (büyütülmez).
   fmt 'jpeg' ise saydamlık olamaz, arka plan rengiyle doldurulur. */
function glCompose(srcCanvasOrImg,w,h,fmt){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const x=c.getContext('2d');
  if(fmt==='jpeg'){
    x.fillStyle=get('backdrop.color')||'#000000';
    x.fillRect(0,0,w,h);
  }
  const layer=AsciiGL.snapshot(w,h,glInst?glInst.elapsed:0,glSet,
    glInst?glInst.pointer:null);
  const above=glSet.glPos==='above';
  const a=Math.max(0,Math.min(1,glSet.glOpacity));
  if(!above){x.globalAlpha=a;x.drawImage(layer,0,0,w,h);x.globalAlpha=1;}
  x.drawImage(srcCanvasOrImg,0,0,w,h);
  if(above){x.globalAlpha=a;x.drawImage(layer,0,0,w,h);x.globalAlpha=1;}
  return c;
}
/* Motorun verdiği blob'u katmanla birleştirip yeni blob döndür. */
function glBlob(blob,fmt){
  if(!glSet||!glSet.glOn||!window.AsciiGL)return Promise.resolve(blob);
  return new Promise(res=>{
    const url=URL.createObjectURL(blob);
    const img=new Image();
    img.onload=()=>{
      let out=null;
      try{out=glCompose(img,img.naturalWidth,img.naturalHeight,fmt);}catch(e){}
      URL.revokeObjectURL(url);
      if(!out){res(blob);return;}
      out.toBlob(b=>res(b||blob),fmt==='jpeg'?'image/jpeg':'image/png',
        fmt==='jpeg'?.92:undefined);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);res(blob);};
    img.src=url;
  });
}

/* ---------------- çıktı ---------------- */
/* Hareketsiz çıktıyı motorun kendi çıkarıcısı veriyor: önizlemenin karakter
   yoğunluğu referenceWidth ile korunur, 2× istenince harfler keskinleşir. */
async function render(fmt,scale,opts){
  if(!source){App.toast('Önce bir kaynak seç');return null;}
  if(busy){App.toast('Bir çıktı sürüyor');return null;}
  busy=true;
  const m=await engine();
  let mm=null;
  try{
    mm=await m.loadStudioMedia(source);
    const ref=cv.width/(inst&&inst.pixelRatio||1);
    /* MP4 çift kenar istiyor; PNG/JPG'de çifte yuvarlamak önizlemeyi bir
       piksel kaydırıp çıktıyı önizlemeden ayırıyordu (ölçüldü: ortalama kanal
       farkı 25 → 0'a yakın). O yüzden yuvarlama yalnız videoda. */
    /* Önizleme = çıktı: motor yavaş makinede önizlemenin hücre bütçesini
       kendiliğinden kısıyor (uyarlanır önizleme). 1× çıktı önizlemenin
       kendisi olsun diye aynı bütçeyi veriyoruz; görünümün baskı ölçüsü gibi
       büyük çıktılar kendi bütçesini `opts` ile üstüne yazıyor. */
    const even=fmt==='mp4'||fmt==='webm';
    const w0=cv.width*(scale||1),h0=cv.height*(scale||1);
    const o=Object.assign({
      format:fmt,
      width:even?Math.round(w0/2)*2:Math.round(w0),
      height:even?Math.round(h0/2)*2:Math.round(h0),
      referenceWidth:ref,
      time:inst?inst.time:0,
      motionTime:inst?inst.motionTime:0,
      maxCells:(inst&&inst.maxCells)||30000
    },opts||{});
    return await m.exportStudio({
      frame:async(t,signal)=>{await mm.seek(t,signal);return mm.frame(t);}
    },settings,o);
  }catch(e){
    App.toast('Çıktı alınamadı: '+(e&&e.message||'bilinmeyen'));
    return null;
  }finally{
    if(mm)mm.destroy();
    busy=false;
  }
}
async function save(fmt,ext,scale,opts){
  App.toast('Çıktı hazırlanıyor…');
  const b=await render(fmt,scale,opts);
  if(!b)return;
  /* Canlı katman yalnız hareketsiz çıktılara birleşiyor: GIF/MP4/WebM'i
     motorun kendi çıkarıcısı kare kare üretiyor, araya girecek yerimiz yok. */
  let out=b;
  if(glSet&&glSet.glOn){
    if(fmt==='png'||fmt==='jpeg')out=await glBlob(b,fmt);
    else App.toast('Canlı katman video çıktısına girmiyor (PNG · JPG · katman)');
  }
  App.download(App.stamp('poster-ascii')+'.'+ext,out);
}
/* katmana ekle: önizlemenin kendisi — ekranda gördüğün kare belgeye girer */
function toLayer(){
  if(!source){App.toast('Önce bir kaynak seç');return;}
  let c=document.createElement('canvas');
  c.width=cv.width;c.height=cv.height;
  c.getContext('2d').drawImage(cv,0,0);
  /* katman açıksa gördüğün kare o: ASCII + canlı katman birlikte girer */
  if(glSet&&glSet.glOn&&window.AsciiGL){
    try{c=glCompose(c,cv.width,cv.height,'png');}catch(e){}
  }
  c._name='ASCII';
  if(window.Editor&&Editor.addImage){
    Editor.addImage(c);
    Editor.commit&&Editor.commit();
    App.toast('Katmana eklendi');
  }
}

/* ---------------- çalışma alanı ---------------- */
function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','as-pane');pane.id='asPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="as-wrap">'+
      '<div class="as-board" id="asBoard">'+
        '<div class="as-stack" id="asStack">'+
          '<canvas id="asCv" width="1100" height="733" role="img" '+
            'aria-label="Karakterlere çevrilmiş görsel"></canvas>'+
          /* canlı katman: ASCII tuvalinin tam üstüne oturur, arkada ya da
             üstte görünür (z-index'i .as-board.gl-above veriyor) */
          '<canvas id="asGl" class="as-gl" aria-hidden="true"></canvas>'+
        '</div>'+
        '<div class="as-empty" id="asEmpty">'+
          '<strong>Bir görsel, GIF ya da video seç</strong>'+
          '<span>Buraya da bırakabilirsin · dosya cihazından çıkmaz</span>'+
        '</div>'+
      '</div>'+
      '<p class="as-hint" id="asHint">Görsel · GIF · video → karakter</p>'+
      '<div class="as-acts">'+
        '<button class="as-big" id="asPick2" type="button">Kaynak seç ↑</button>'+
        '<button class="as-big" id="asPng2" type="button">PNG indir</button>'+
        '<button class="as-big" id="asLayer2" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('asCv');
  glCv=$('asGl');

  const board=$('asBoard');
  board.addEventListener('dragover',e=>{e.preventDefault();board.classList.add('drag');});
  board.addEventListener('dragleave',()=>board.classList.remove('drag'));
  board.addEventListener('drop',e=>{
    e.preventDefault();board.classList.remove('drag');
    const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
    if(f)useSource(f,f.name);
  });
  $('asPick2').addEventListener('click',()=>$('asFile').click());
  $('asPng2').addEventListener('click',()=>save('png','png',2));
  $('asLayer2').addEventListener('click',toLayer);
}

/* ---------------- panel ---------------- */
function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel as-panel');panel.id='asPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 kaynak ---- */
  const s1=block(panel,'ASCII stüdyo <small>görsel · GIF · video</small>');
  s1.appendChild(el('p','note','Kaynağı seç, biçemi tut, panelden ince ayar yap. '+
    'Dosya tarayıcıdan dışarı çıkmaz.'));
  const fi=document.createElement('input');
  fi.type='file';fi.id='asFile';fi.hidden=true;
  fi.accept='image/*,video/*,.gif';
  fi.addEventListener('change',e=>{
    const f=e.target.files&&e.target.files[0];
    e.target.value='';
    if(f)useSource(f,f.name);
  });
  s1.appendChild(fi);
  buttons(s1,[
    {t:'Kaynak seç ↑',fn:()=>fi.click()},
    {t:'Örnek sahne',fn:()=>sampleSource().then(f=>useSource(f,'Örnek sahne'))},
    {t:'Seçili katmandan',fn:fromLayer}
  ]);

  /* yazıdan başla: motorun figlet yüzleri */
  const tw=el('div','ctl');
  const tl=el('label',null,'<span>Yazıdan üret</span>');tl.setAttribute('for','asText');
  tw.appendChild(tl);
  const ti=document.createElement('input');
  ti.type='text';ti.id='asText';ti.placeholder='POSTER';
  tw.appendChild(ti);s1.appendChild(tw);
  pick(s1,'Yazı tipi','asFont',FONTS,()=>fontName,v=>{fontName=v;});
  buttons(s1,[{t:'Yazıyı çevir',fn:fromText}]);

  /* ---- 02 biçem ---- */
  const s2=block(panel,'Biçem <small>45 çizim yolu</small>');
  pick(s2,'Biçem','asStyle',STYLES,()=>get('style'),v=>set('style',v));
  pick(s2,'Hazır görünüm','asLook',lookOpts(),()=>curLook,v=>{curLook=v;if(v)applyLook(v);});
  lookNote=el('p','note','82 hazır görünüm: birini seç, üstünde çalış.');
  s2.appendChild(lookNote);
  buttons(s2,[
    {t:'Başka görünüm dene',fn:restyle},
    {t:'Önerilen boyutta PNG',id:'asLookOut',fn:lookExport}
  ]);

  /* ---- 03 karakterler ---- */
  const s3=block(panel,'Karakterler');
  pick(s3,'Karakter kümesi','asChars',CHARSETS,
    ()=>{
      const c=get('charset')||'';
      const hit=CHARSETS.find(p=>S&&S.STUDIO_CHARACTER_SETS[p[0]]&&
        S.STUDIO_CHARACTER_SETS[p[0]].chars===c);
      return hit?hit[0]:'standard';
    },
    v=>{if(S)set('charset',S.STUDIO_CHARACTER_SETS[v].chars);});
  const own=el('div','ctl');
  const ol=el('label',null,'<span>Kendi karakterlerin</span>');ol.setAttribute('for','asOwn');
  own.appendChild(ol);
  const oi=document.createElement('input');
  oi.type='text';oi.id='asOwn';oi.placeholder='seyrekten yoğuna, ör. .:-=+*#';
  oi.addEventListener('change',()=>{if(oi.value.trim())set('charset',oi.value);});
  own.appendChild(oi);s3.appendChild(own);
  range(s3,'Hücre boyutu','asCell',2,24,1,()=>get('cellSize'),v=>set('cellSize',v));
  toggles(s3,'Renk','t3',COLORMODES,()=>get('colorMode'),v=>set('colorMode',v));
  colorRow(s3,'mürekkep rengi',()=>get('ink'),v=>set('ink',v));

  /* ---- 04 tuval ---- */
  const s4=block(panel,'Tuval');
  pick(s4,'Oran','asRatio',RATIOS,()=>get('aspectRatio'),v=>{
    set('aspectRatio',v);resize();
  });
  range(s4,'Yakınlaşma','asZoom',1,5,.01,()=>get('crop.zoom'),v=>set('crop.zoom',v),v=>v.toFixed(2)+'×');
  buttons(s4,[{t:'90° döndür',fn:()=>{
    set('crop.rotation',((get('crop.rotation')||0)+90)%360);resize();
  }},{t:'Kadrajı ortala',fn:()=>put({crop:{x:.5,y:.5}})}]);
  pick(s4,'Arka plan','asBack',BACKDROPS,()=>get('backdrop.mode'),v=>set('backdrop.mode',v));
  colorRow(s4,'arka plan rengi',()=>get('backdrop.color'),v=>set('backdrop.color',v));
  colorRow(s4,'geçişin ikinci rengi',()=>get('backdrop.color2'),v=>set('backdrop.color2',v));
  range(s4,'Bulanıklık','asBlur',0,40,1,()=>get('backdrop.blur'),v=>set('backdrop.blur',v));
  range(s4,'Arka plan opaklığı','asOpa',0,1,.01,()=>get('backdrop.opacity'),
    v=>set('backdrop.opacity',v),v=>Math.round(v*100)+'%');

  /* ---- 05 renk ---- */
  const s5=block(panel,'Renk');
  range(s5,'Parlaklık','asBri',-1,1,.01,()=>get('color.brightness'),
    v=>set('color.brightness',v),v=>v.toFixed(2));
  range(s5,'Karşıtlık','asCon',0,3,.01,()=>get('color.contrast'),
    v=>set('color.contrast',v),v=>v.toFixed(2));
  range(s5,'Doygunluk','asSat',0,3,.01,()=>get('color.saturation'),
    v=>set('color.saturation',v),v=>v.toFixed(2));
  range(s5,'Gri','asGray',0,1,.01,()=>get('color.grayscale'),
    v=>set('color.grayscale',v),v=>Math.round(v*100)+'%');
  range(s5,'Gamma','asGam',.3,3,.01,()=>get('color.gamma'),
    v=>set('color.gamma',v),v=>v.toFixed(2));
  range(s5,'Gölgeler','asSh',-1,1,.01,()=>get('color.shadows'),
    v=>set('color.shadows',v),v=>v.toFixed(2));
  range(s5,'Parlak yerler','asHi',-1,1,.01,()=>get('color.highlights'),
    v=>set('color.highlights',v),v=>v.toFixed(2));

  /* ---- 06 tarama ---- */
  const s6=block(panel,'Tarama <small>dither</small>');
  pick(s6,'Algoritma','asDith',DITHERS,()=>get('dither.algorithm'),
    v=>set('dither.algorithm',v));
  pick(s6,'Palet','asPal',PALETTES,()=>get('dither.palette'),v=>set('dither.palette',v));
  range(s6,'Miktar','asDAmt',0,1,.01,()=>get('dither.amount'),
    v=>set('dither.amount',v),v=>Math.round(v*100)+'%');
  range(s6,'Ölçek','asDSc',1,8,1,()=>get('dither.scale'),v=>set('dither.scale',v));
  range(s6,'Eşik','asDTh',0,1,.01,()=>get('dither.threshold'),
    v=>set('dither.threshold',v),v=>v.toFixed(2));

  /* ---- 07 efektler ---- */
  const s7=block(panel,'Efektler');
  const FX=[['effects.characterBloom','Karakter parlaması','asFx1'],
    ['effects.bloom','Genel parlama','asFx2'],
    ['effects.grain','Tanecik','asFx3'],
    ['effects.dust','Toz','asFx4'],
    ['effects.scanlines','Tarama çizgisi','asFx5'],
    ['effects.crt','CRT','asFx6'],
    ['effects.prism','Prizma','asFx7'],
    ['effects.vignette','Vinyet','asFx8'],
    ['effects.glitch','Bozulma','asFx9'],
    ['effects.pixelate','Pikselleştir','asFx10'],
    ['effects.halftone','Yarım ton','asFx11'],
    ['effects.blur','Bulanıklık','asFx12']];
  FX.forEach(f=>range(s7,f[1],f[2],0,1,.01,()=>get(f[0]),v=>set(f[0],v),
    v=>Math.round(v*100)+'%'));

  /* ---- 08 hareket ---- */
  const s8=block(panel,'Hareket');
  s8.appendChild(el('p','note','Hareketsiz görsele kendi hareketini verir; '+
    'üstünde gezinme (hover) canlı etkileşimdir, çıktıya girmez.'));
  pick(s8,'Kip','asMot',MOTIONS,()=>get('motion.type'),v=>set('motion.type',v));
  range(s8,'Hız','asMotS',.1,3,.05,()=>get('motion.speed'),
    v=>set('motion.speed',v),v=>v.toFixed(2)+'×');
  /* üstünde gezinme: tek düğmeyle aç-kapa — açıkken makineyi yoruyor */
  const hw=el('div','toggles t1');
  const hb=el('button','toggle','Üstünde gezinme');hb.type='button';hb.id='asHovOn';
  hb.setAttribute('aria-pressed','false');
  hb.addEventListener('click',()=>{hoverOn=!hoverOn;hoverApply();});
  hw.appendChild(hb);s8.appendChild(hw);
  hoverNote=el('p','note','Kapalı: imleç tuvalde bir şey çizmiyor, makine '+
    'boşuna çalışmıyor. Açarsan imlecin çevresi canlanır — çıktıya girmez.');
  s8.appendChild(hoverNote);
  const hovSel=pick(s8,'Gezinme etkisi','asHov',HOVERS,
    ()=>hoverOn?hoverPick:'none',
    v=>{
      if(v==='none'){hoverOn=false;}
      else{hoverPick=v;hoverOn=true;}
      hoverApply();
    });
  const hs=range(s8,'Gezinme gücü','asHovS',0,1,.01,()=>get('hover.strength'),
    v=>set('hover.strength',v),v=>Math.round(v*100)+'%');
  const hr=range(s8,'Gezinme çapı','asHovR',.05,.6,.01,()=>get('hover.radius'),
    v=>set('hover.radius',v),v=>Math.round(v*100)+'%');
  redraw.push(()=>{
    hb.classList.toggle('on',hoverOn);
    hb.setAttribute('aria-pressed',hoverOn?'true':'false');
    hb.textContent='Üstünde gezinme: '+(hoverOn?'açık':'kapalı');
    hovSel.disabled=false;
    hs.disabled=hr.disabled=!hoverOn;
    hs.parentElement.parentElement.classList.toggle('off',!hoverOn);
    hr.parentElement.parentElement.classList.toggle('off',!hoverOn);
  });

  /* ---- 09 canlı katman ---- */
  const sg=block(panel,'Canlı katman <small>9 sahne</small>');
  sg.appendChild(el('p','note','ASCII çiziminin arkasına ya da üstüne binen '+
    'canlı bir sahne. Çizimi değiştirmiyor; PNG · JPG ve "katmana ekle"ye '+
    'birleşiyor, video çıktısına girmiyor.'));
  const gw=el('div','toggles t1');
  const gb=el('button','toggle','Canlı katman');gb.type='button';gb.id='asGlOn';
  gb.setAttribute('aria-pressed','false');
  gb.addEventListener('click',()=>{
    if(!glSet)glSet=AsciiGL.defaults();
    glSet.glOn=!glSet.glOn;glApply();sync2();
  });
  gw.appendChild(gb);sg.appendChild(gw);
  glNote=el('p','note','Kapalı: katman çizilmiyor, makine boşuna çalışmıyor.');
  sg.appendChild(glNote);
  const gType=pick(sg,'Sahne','asGlType',(window.AsciiGL?AsciiGL.TYPES:[['lightning-rails','Işık rayları']]),
    ()=>glSet?glSet.glType:'lightning-rails',
    v=>{glSet.glType=v;glSet.glOn=true;glApply();sync2();});
  toggles(sg,'Konum','t2',[{v:'behind',t:'Arkada'},{v:'above',t:'Üstte'}],
    ()=>glSet?glSet.glPos:'behind',
    v=>{glSet.glPos=v;glApply();});
  const gRanges=[
    range(sg,'Opaklık','asGlOp',0,1,.01,()=>glSet?glSet.glOpacity:1,
      v=>{glSet.glOpacity=v;glApply();},v=>Math.round(v*100)+'%'),
    range(sg,'Yoğunluk','asGlIn',0,1,.01,()=>glSet?glSet.glIntensity:.45,
      v=>{glSet.glIntensity=v;if(glInst)glInst.update();},v=>Math.round(v*100)+'%'),
    range(sg,'Yayılım','asGlSp',.1,.55,.01,()=>glSet?glSet.glSpread:.25,
      v=>{glSet.glSpread=v;if(glInst)glInst.update();},v=>v.toFixed(2)),
    range(sg,'Nabız hızı','asGlPu',.2,4,.05,()=>glSet?glSet.glPulse:1,
      v=>{glSet.glPulse=v;if(glInst)glInst.update();},v=>v.toFixed(2)+'×'),
    range(sg,'Fare etkisi','asGlMo',0,2,.05,()=>glSet?glSet.glMouse:1,
      v=>{glSet.glMouse=v;if(glInst)glInst.update();},v=>v.toFixed(2)+'×'),
    range(sg,'Tanecik','asGlGr',0,.12,.005,()=>glSet?glSet.glGrain:.02,
      v=>{glSet.glGrain=v;if(glInst)glInst.update();},v=>Math.round(v/.12*100)+'%')
  ];
  colorRow(sg,'katman rengi',()=>glSet?glSet.glColor:'#99bbff',
    v=>{glSet.glColor=v;if(glInst)glInst.update();});
  buttons(sg,[
    {t:'Arka planı saydam yap',fn:()=>{set('backdrop.mode','transparent');glHint();}},
    {t:'Sahneyi yenile',fn:()=>{if(glInst){glInst.reseed();glInst.update();}}}
  ]);
  redraw.push(()=>{
    const on=!!(glSet&&glSet.glOn);
    gb.classList.toggle('on',on);
    gb.setAttribute('aria-pressed',on?'true':'false');
    gb.textContent='Canlı katman: '+(on?'açık':'kapalı');
    gType.disabled=false;
    gRanges.forEach(r=>{
      r.disabled=!on;
      r.parentElement.parentElement.classList.toggle('off',!on);
    });
    glHint();
  });

  /* ---- 10 çıkış ---- */
  const s9=block(panel,'Çıkış');
  buttons(s9,[
    {t:'PNG 1×',fn:()=>save('png','png',1)},
    {t:'PNG 2×',fn:()=>save('png','png',2)},
    {t:'JPG',fn:()=>save('jpeg','jpg',2)}
  ]);
  buttons(s9,[
    {t:'GIF',id:'asGif',fn:()=>save('gif','gif',1,{duration:4,fps:16})},
    {t:'MP4',id:'asMp4',fn:()=>save('mp4','mp4',1,{duration:6,fps:24})},
    {t:'WebM',id:'asWebm',fn:()=>save('webm','webm',1,{duration:6,fps:24})}
  ]);
  const add=el('button','wide accent','Katmana ekle →');add.type='button';
  add.addEventListener('click',toLayer);
  s9.appendChild(add);
  buttons(s9,[
    {t:'Metni kopyala',fn:copyText},
    {t:'Metni indir',fn:()=>textOut().then(t=>{
      if(t)App.download(App.stamp('poster-ascii')+'.txt',new Blob([t],{type:'text/plain'}));
    })}
  ]);
  buttons(s9,[
    {t:'Ayarları kopyala',fn:copySettings},
    {t:'Ayarları yükle',fn:pasteSettings},
    {t:'Baştan',cls:'danger',fn:reset}
  ]);
  redraw.push(()=>{
    const lo=$('asLookOut');
    if(lo)lo.disabled=!lookBy(curLook);
    ['asGif','asMp4','asWebm'].forEach(id=>{
      const b=$(id);if(b)b.disabled=!isMotion;
    });
  });
}

/* ---------------- panel işleri ---------------- */
function resize(){
  const b=fit();
  if(inst&&inst.resize)inst.resize(b[0],b[1],inst.pixelRatio||1);
  if(glInst)glInst.resize();   /* katman ASCII tuvalinin kutusunu izliyor */
  /* motor tuvali bir sonraki karede yazıyor: ipucu o kareden sonra okunur */
  requestAnimationFrame(()=>requestAnimationFrame(hint));
}
/* Hazır görünüm uygula. Motorun kendi 12 preseti studioLook'tan gelir,
   kataloğun diğer 70'i tam ayar nesnesiyle. Görünümün kendi oranı ve
   döndürmesi korunur (kadrajı o kuruyor), yakınlaşma ve odak kullanıcının
   kaldığı yerde kalır. */
function applyLook(id){
  const L=lookBy(id);
  engine().then(m=>{
    let next;
    if(L&&L.preset){
      next=m.studioLook(L.preset);
      /* iki kayıt presetin üstüne yama koyuyor (katalogda `...studioLook(x)`) */
      if(L.s)next=m.updateStudioSettings(next,L.s);
    }
    else if(L&&L.s)next=m.normalizeStudioSettings(L.s);
    else next=m.studioLook(id);
    next.crop=Object.assign({},next.crop,{x:settings.crop.x,y:settings.crop.y,
      zoom:settings.crop.zoom});
    settings=m.normalizeStudioSettings(next);
    if(next.hover&&next.hover.effect&&next.hover.effect!=='none')hoverPick=next.hover.effect;
    settings.hover.effect=hoverOn?hoverPick:'none';
    if(inst)inst.update(settings);
    resize();sync2();
    if(lookNote)lookNote.textContent=L?((L.use?L.use+' ':'')+(L.note||'')):'';
    const b=$('asLookOut');
    if(b)b.disabled=!L;
  });
}
/* görünümün kendi önerdiği çıktı ölçüsü (katalogdan): 3840×2160, 2480×3307… */
function lookExport(){
  const L=lookBy(curLook);
  if(!L){App.toast('Önce bir hazır görünüm seç');return;}
  let w,h,ref;
  if(L.out){w=L.out[0];h=L.out[1];ref=L.out[2];}
  else{
    /* Kataloğun 18 kaydı kendi baskı ölçüsünü söylüyor; söylemeyenlerde
       görünümün kendi oranından 2400 px uzun kenar türetiyoruz,
       referans genişlik önizlemenin kendisi (karakter yoğunluğu korunur). */
    const r=(settings&&settings.aspectRatio)||'original';
    let aw=cv.width,ah=cv.height;
    if(r!=='original'){const p=r.split(':');aw=parseFloat(p[0]);ah=parseFloat(p[1]);}
    const k=2400/Math.max(aw,ah);
    w=Math.round(aw*k);h=Math.round(ah*k);
    ref=cv.width/((inst&&inst.pixelRatio)||1);
  }
  App.toast('Çıktı hazırlanıyor: '+w+'×'+h);
  render('png',1,{width:w,height:h,referenceWidth:ref,maxCells:262144}).then(b=>{
    if(!b)return;
    glBlob(b,'png').then(out=>App.download(App.stamp('poster-ascii-'+L.id)+'.png',out));
  });
}
function restyle(){
  curLook='';
  engine().then(m=>{
    if(!settings)settings=m.normalizeStudioSettings({});
    settings=m.restyleStudio(settings);
    settings.hover.effect=hoverOn?hoverPick:'none';
    if(inst)inst.update(settings);
    resize();sync2();
  });
}
/* seçili katmanı kaynak yap: POSTER'ın belgesinden ASCII'ye köprü */
function fromLayer(){
  const L=window.Editor&&Editor.selected&&Editor.selected();
  const img=L&&window.Doc&&Doc.imageSource?Doc.imageSource(L):null;
  if(!img){App.toast('Önce bir görsel katmanı seç');return;}
  const c=document.createElement('canvas');
  c.width=img.naturalWidth||img.width;c.height=img.naturalHeight||img.height;
  c.getContext('2d').drawImage(img,0,0);
  c.toBlob(b=>useSource(new File([b],'katman.png',{type:'image/png'}),'Seçili katman'),'image/png');
}
/* gezinme durumunu motora yaz: kapalıysa 'none', açıksa son seçilen etki.
   Hazır görünüm kendi etkisini getirdiğinde de bu çağrılır — kullanıcının
   kapattığı bir şey görünüm yüzünden geri açılmasın. */
function hoverApply(){
  put({hover:{effect:hoverOn?hoverPick:'none'}});
}

/* yazıdan kaynak: figlet harfleri bir tuvale basılır, sonra o tuval çevrilir */
async function fromText(){
  const inp=$('asText');
  const t=(inp&&inp.value||'').trim();
  if(!t){App.toast('Önce bir yazı gir');return;}
  try{
    const m=await engine();
    const r=await m.createStudioText(t,fontName,get('ink')||'#e6e3da',
      get('backdrop.color')||'#080808');
    lastAscii=r.ascii||'';
    const blob=await new Promise(res=>r.canvas.toBlob(b=>res(b),'image/png'));
    await useSource(new File([blob],'yazi.png',{type:'image/png'}),'Yazı: '+t.slice(0,18));
  }catch(e){App.toast('Yazı üretilemedi: '+(e&&e.message||'bilinmeyen'));}
}
/* düz metin çıktısı: yazıdan geldiyse figlet metni, görselden geldiyse
   motorun kendi metin karesi (satır dizileri) */
async function textOut(){
  if(lastAscii)return lastAscii;
  if(!raw){App.toast('Önce bir kaynak seç');return '';}
  try{
    const c=await core();
    const o=Object.assign({},c.DEFAULT_OPTIONS,{
      fontSize:Math.max(3,get('cellSize')||6),
      charset:get('charset')||c.DEFAULT_OPTIONS.charset,
      colorMode:'grayscale'
    });
    const f=c.imageToAsciiTextFrame(raw,o,raw.width,raw.height);
    return (f.rows||[]).join('\n');
  }catch(e){
    App.toast('Metin çıkarılamadı: '+(e&&e.message||'bilinmeyen'));
    return '';
  }
}
async function copyText(){
  const t=await textOut();
  if(!t)return;
  if(navigator.clipboard)navigator.clipboard.writeText(t).then(
    ()=>App.toast('Metin kopyalandı ('+t.split('\n').length+' satır)'),
    ()=>App.toast('Kopyalanamadı'));
  else App.toast('Kopyalanamadı');
}
function copySettings(){
  engine().then(m=>{
    const txt=m.serializeStudioSettings(settings);
    const s=typeof txt==='string'?txt:JSON.stringify(txt);
    if(navigator.clipboard)navigator.clipboard.writeText(s).then(
      ()=>App.toast('Ayarlar kopyalandı'),()=>App.toast('Kopyalanamadı'));
    else App.toast('Kopyalanamadı');
  });
}
function pasteSettings(){
  const s=prompt('Ayar metnini yapıştır:');
  if(!s)return;
  engine().then(m=>{
    try{
      settings=m.normalizeStudioSettings(m.parseStudioSettings(s));
      settings.hover.effect=hoverOn?hoverPick:'none';
      if(inst)inst.update(settings);
      resize();sync2();App.toast('Ayarlar yüklendi');
    }catch(e){App.toast('Ayar metni okunamadı');}
  });
}
function reset(){
  engine().then(m=>{
    settings=m.normalizeStudioSettings({hover:{effect:hoverOn?hoverPick:'none'}});
    if(inst)inst.update(settings);
    resize();sync2();
  });
}

/* ---------------- araca girip çıkma ---------------- */
function build(){
  if(built)return;
  built=true;
  if(window.AsciiGL&&!glSet)glSet=AsciiGL.defaults();
  buildPane();buildPanel();
  glApply();
  engine().then(m=>{
    settings=m.normalizeStudioSettings({hover:{effect:'none'}});
    sync2();
    /* alan hiç boş durmasın: POSTER'ın kendi üretilmiş sahnesi yüklenir
       (bkz. js/cut.js'in numunesi). Kullanıcı kaynak seçince yerini verir. */
    return sampleSource().then(f=>useSource(f,'Örnek sahne'));
  },()=>App.toast('ASCII motoru yüklenemedi'));
}
function sync(tool){
  if(!built){
    if(tool!=='ascii')return;
    build();
  }
  const on=tool==='ascii';
  const pane=$('asPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    const em=$('asEmpty');if(em)em.hidden=!!source;
    if(inst&&inst.pause)inst.pause(false);
    if(glSet&&glSet.glOn&&glInst)glInst.start();
    hint();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
    if(inst&&inst.pause)inst.pause(true);   /* alandan çıkınca çizmeyi bırak */
    if(glInst)glInst.stop();                /* katmanın sayacı da dursun */
  }
}

window.Ascii={sync,
  get settings(){return settings;},
  /* canlı katman: testler açıp kapatabilsin, ayarı okuyabilsin */
  _gl:()=>({set:glSet,inst:glInst,cv:glCv}),
  _glPut:p=>{if(!glSet)glSet=AsciiGL.defaults();Object.assign(glSet,p||{});glApply();sync2();},
  /* testler için: motor ve iç parçalar doğrudan çağrılabilsin */
  _engine:engine,_build:build,_use:useSource,_put:put,_cv:()=>cv,
  _inst:()=>inst,_render:render,_fit:fit,_text:textOut,_fromText:fromText,_hover:()=>({on:hoverOn,pick:hoverPick}),_catalogs:{STYLES,CHARSETS,DITHERS,MOTIONS,HOVERS}};
})();
