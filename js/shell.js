/* POSTER — kabuk: ana sayfa ve araç çalışma alanları.
   Tek ekranda her şey yerine: ana sayfada aracı seç, o aracın alanına gir.
   Altta tek ve ortak bir belge durur — araç değiştirince katmanların yerinde kalır.
   "Tuval modu" eski tam panelin kendisi; her şeyi birden görmek isteyince oraya geçilir. */
(function(){
const $=id=>document.getElementById(id);

/* panel birimleri — her araç hangilerini göstereceğini sayar.
   bos: hiçbir katman seçili değilken · kat: bir katman seçiliyken */
const TOOLS=[
  {k:'canvas',n:'Tuval modu',d:'Her şey tek ekranda — eski tam panel',
   ic:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16M3 10h12"/>',
   rail:'*', bos:'*', kat:'*'},

  {k:'poster',n:'Poster düzeni',d:'Boyut, palet, şablon, katman ekleme',
   ic:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M7 8h10M7 12h7M7 16h4"/>',
   rail:['select','text','shape','image','hand'], any:true,
   bos:['size','outputs','palette','template','add','docfx','project'], kat:['arrange']},

  {k:'type',n:'Tipografi',d:'Yazı tipi, punto, aralık, tek tek harfler',
   ic:'<path d="M5 6h14M12 6v13M9 19h6"/>',
   rail:['select','text','hand'], bos:['addtext'], kat:['text','letter','motion','arrange']},

  {k:'split',n:'Split Type',d:'Harfleri ızgara hücrelerine geren dizgi',
   ic:'<rect x="3" y="4" width="8" height="7"/><rect x="13" y="4" width="8" height="7"/><rect x="3" y="13" width="8" height="7"/><rect x="13" y="13" width="8" height="7"/>',
   rail:['select','hand'], bos:['addsplit'], kat:['split','arrange']},

  {k:'ink',n:'Mürekkep stüdyosu',d:'Yayılma, yıpratma, 11 efekt, 28 hazır görünüm',
   ic:'<path d="M12 3s6 6.5 6 10.5A6 6 0 0 1 6 13.5C6 9.5 12 3 12 3z"/>',
   rail:['select','hand'], bos:['inkempty'], kat:['ink']},

  {k:'image',n:'Görsel',d:'Yükle, kırp, arka planı kaldır, renklendir',
   ic:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="m3 17 5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.6"/>',
   rail:['select','image','hand'], act:['rBg','rCas'],
   bos:['addimage'], kat:['image','arrange']},

  {k:'shape',n:'Şekil',d:'Hazır şekiller, köşe, kontur, dolgu',
   ic:'<rect x="3" y="11" width="9" height="9"/><circle cx="16" cy="8" r="5"/>',
   rail:['select','shape','hand'], bos:['shapes'], kat:['shape','arrange']},

  {k:'pen',n:'Kalem',d:'Altın kıvrımlı eğri motoru — çiz, katmana çevir',
   ic:'<path d="M4 20c4-1 5-6 9-9s6-2 7-5"/><path d="M4 20l2-5"/>',
   rail:['pen','hand'], bos:[], kat:[]},

  {k:'motion',n:'Hareket',d:'Kusursuz döngü — WebM video çıktısı',
   ic:'<path d="M7 4l13 8-13 8z"/>',
   rail:['select','hand'], any:true, bos:['motionempty'], kat:['motion','arrange']},

  /* taş işi kendi çalışma alanını kuruyor (sabit 1600×1000 tuval, kendi paneli):
     POSTER'ın rayı ve katman paneli bu alanda susuyor — bkz. js/stone.js */
  {k:'stone',n:'Taş işi',d:'Boncuk ve düğmeyle yazı — gerçek taş fotoğraflarıyla',
   ic:'<path d="M12 3l3.2 4.2L21 9l-4 4 .8 6-5.8-2.8L6.2 19 7 13l-4-4 5.8-1.8z"/>',
   rail:[], bos:[], kat:[]},

  /* dışarıdan taşınan iki araç: ikisi de kendi çalışma alanını kuruyor, POSTER'ın rayı
     ve katman paneli bu alanlarda susuyor — bkz. js/cut.js, js/border.js */
  {k:'cut',n:'Kes çıkar',d:'Fotoğraf + renkli panel — şekilleri iki taraftan kes',
   ic:'<path d="M6 4l12 12M18 4L6 16"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="19" r="2.2"/>',
   rail:[], bos:[], kat:[]},

  {k:'border',n:'Çerçeve',d:'25 çizgi işi çerçeve — fotoğrafa ya da videoya',
   ic:'<rect x="3" y="3" width="18" height="18"/><rect x="6.5" y="6.5" width="11" height="11"/><path d="M3 3l3.5 3.5M21 3l-3.5 3.5M3 21l3.5-3.5M21 21l-3.5-3.5"/>',
   rail:[], bos:[], kat:[]},

  /* marfo'dan taşınan ilk araç — kendi çalışma alanı, bkz. js/tessera.js */
  {k:'tessera',n:'Mozaik',d:'Yazıyı karo karo döşe — altı bordür, PNG ve SVG',
   ic:'<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
   rail:[], bos:[], kat:[]},

  /* marfo'dan ikinci araç — kendi çalışma alanı, WebGL motoru, bkz. js/halo.js */
  {k:'halo',n:'Hale',d:'Yazıyı erit — üstünde gezindiğin yer akar, çevresi ısıl hale',
   ic:'<path d="M12 4c3.3 0 6 2.7 6 6 0 3.3-2.7 6-6 6s-6-2.7-6-6c0-3.3 2.7-6 6-6z"/><path d="M12 8.5c.9 0 1.6.7 1.6 1.5S12.9 11.5 12 11.5s-1.6-.7-1.6-1.5S11.1 8.5 12 8.5z"/><path d="M8 18c1 1.4 2.4 2.2 4 2.2s3-.8 4-2.2"/>',
   rail:[], bos:[], kat:[]},

  {k:'molten',n:'Eriyik',d:'Harfleri damla damla yoğur — kendi sıvı yazı tipini çıkar (OTF)',
   ic:'<path d="M12 3c0 3-3 4.5-3 7.5a3 3 0 0 0 6 0C15 7.5 12 6 12 3z"/><path d="M6 13c0 2-1.8 2.8-1.8 4.6A1.8 1.8 0 0 0 7.8 17.6C7.8 15.8 6 15 6 13z"/><path d="M18 13c0 2-1.8 2.8-1.8 4.6a1.8 1.8 0 0 0 3.6 0C19.8 15.8 18 15 18 13z"/>',
   rail:[], bos:[], kat:[]},

  {k:'moltenposter',n:'Sıvı poster',d:'Eriyik harflerle poster — akan, yankılanan başlıklar',
   ic:'<path d="M4 6h16"/><path d="M6 11c1.4 0 2 1.2 3.2 1.2S11 11 12.4 11s2 1.2 3.2 1.2S17.6 11 19 11"/><path d="M5 15c1.4 0 2 1.2 3.2 1.2S10 15 11.4 15s2 1.2 3.2 1.2S16.6 15 18 15"/><rect x="3" y="3" width="18" height="18" rx="1"/>',
   rail:[], bos:[], kat:[]},

  /* marfo'dan dördüncü araç — kendi çalışma alanı, bkz. js/kinetik.js */
  {k:'kinetik',n:'Kinetik',d:'Sözcükleri üst üste ger — 12 hareket şablonu, PNG · SVG · WebM',
   ic:'<path d="M3 6h18"/><path d="M3 11h12"/><path d="M3 16h18"/><path d="M3 21h8"/>',
   rail:[], bos:[], kat:[]},

  /* dışarıdan alınan ASCII motoruyla çalışan araç — kendi çalışma alanı,
     motor js/vendor/ascii-engine/, bkz. js/ascii.js */
  {k:'ascii',n:'ASCII stüdyo',d:'Görsel, GIF ve videoyu karaktere çevir — 45 biçem, 23 karakter kümesi',
   ic:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M6 9h3M7.5 9v6M12 9l2 6 2-6M18 9v6"/>',
   rail:[], bos:[], kat:[]},

  /* ikinci dış ASCII kaynağı — motor okunur olduğu için vendor'lanmadı,
     yeniden yazıldı; kendi çalışma alanı, bkz. js/wave.js */
  {k:'wave',n:'Karakter dalgası',d:'Görsel ve videoyu hücreye çevir — 9 biçem, tuğla, küp, bozulma',
   ic:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M6 15c1.2 0 1.8-1.2 3-1.2S12 15 13.2 15s1.8-1.2 3-1.2S18 15 18 15"/><circle cx="8" cy="9" r="1.2"/><circle cx="12" cy="9" r="1.2"/><circle cx="16" cy="9" r="1.2"/>',
   rail:[], bos:[], kat:[]},

  {k:'presets',n:'Şablonlar',d:'33 hazır tasarım — birine bas, üzerinde çalış',
   ic:'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 17.5h7M17.5 14v7"/>',
   rail:['select','text','hand'], any:true,
   bos:['gallery'], kat:['gallery','text','ink','arrange']},

  {k:'out',n:'Dışa aktar',d:'PNG, JPG, SVG, video, ZIP ve proje dosyası',
   ic:'<path d="M12 3v12M8 11l4 4 4-4"/><path d="M4 21h16"/>',
   rail:['select','hand'], bos:['size','outputs','project'], kat:['size','outputs','project']}
];
const BY={};TOOLS.forEach(t=>BY[t.k]=t);

let cur=null;          /* null = ana sayfa */
let last='canvas';     /* "son çalışma" buraya döner */
let prev='poster';     /* tuval moduna geçmeden önceki araç — takas buraya döner */

function shows(unit,hasLayer){
  if(!cur)return false;
  const t=BY[cur];if(!t)return false;
  const list=hasLayer?t.kat:t.bos;
  return list==='*'||list.indexOf(unit)>=0;
}
function all(){return !cur||BY[cur].bos==='*';}

/* ---------- ana sayfa ---------- */
function paintHome(){
  const host=$('homeGrid');
  if(!host||host.childElementCount)return;
  TOOLS.forEach(t=>{
    const b=document.createElement('button');
    b.className='card';b.type='button';b.dataset.tool=t.k;
    b.innerHTML='<svg viewBox="0 0 24 24">'+t.ic+'</svg>'+
      '<strong>'+t.n+'</strong><span>'+t.d+'</span>';
    b.addEventListener('click',()=>go(t.k));
    host.appendChild(b);
  });
}
function sync(){
  document.body.dataset.view=cur||'home';
  const name=$('shellName');
  if(name)name.textContent=cur?BY[cur].n:'';
  const sw=$('shellSwap');
  if(sw){
    sw.textContent=cur==='canvas'?(BY[prev].n+' ⇄'):'Tuval modu ⇄';
    sw.title=cur==='canvas'?('Odaklı alana dön: '+BY[prev].n):'Tüm paneller tek ekranda';
  }
  const cont=$('homeCont');
  if(cont)cont.textContent='Son çalışma: '+(BY[last]?BY[last].n:'Tuval modu');
  if(cur&&window.Editor){
    Editor.applyTool&&Editor.applyTool(BY[cur]);
    Editor.buildProps();
  }
  if(window.Gallery)Gallery.sync(cur);
  if(window.Stone)Stone.sync(cur);
  if(window.Cut)Cut.sync(cur);
  if(window.Border)Border.sync(cur);
  if(window.Tessera)Tessera.sync(cur);
  if(window.Halo)Halo.sync(cur);
  if(window.Molten)Molten.sync(cur);
  if(window.MoltenPoster)MoltenPoster.sync(cur);
  if(window.Kinetik)Kinetik.sync(cur);
  if(window.Ascii)Ascii.sync(cur);
  if(window.Wave)Wave.sync(cur);
}
/* görünümü değiştir. push=false ise tarayıcı geçmişine dokunulmaz
   (geri/ileri tuşundan gelirken yeni kayıt eklememek için). */
function apply(k,push){
  if(k&&!BY[k])return;
  /* kalemden çıkarken çizimi katmana bağla, yarım iş kaybolmasın */
  if(cur==='pen'&&k!=='pen'&&window.Pen&&Pen.commit)Pen.commit();
  if(k==='canvas'&&cur&&cur!=='canvas')prev=cur;
  cur=k||null;
  if(k){last=k;try{localStorage.setItem('poster.tool',k);}catch(e){}}
  if(push!==false)try{
    history.pushState({tool:cur},'',k?('#'+k):location.pathname+location.search);
  }catch(e){}
  sync();
  if(k&&window.Editor&&Editor.refit)Editor.refit();
}
const go=k=>apply(k,true);
const home=()=>apply(null,true);

function init(){
  paintHome();
  try{const k=localStorage.getItem('poster.tool');if(k&&BY[k])last=k;}catch(e){}
  const b=$('shellBack');if(b)b.addEventListener('click',home);
  const c=$('homeCont');if(c)c.addEventListener('click',()=>go(last));
  const s=$('shellSwap');if(s)s.addEventListener('click',()=>go(cur==='canvas'?prev:'canvas'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&cur&&!Editor.letters()&&!document.querySelector('.mpanel:not([hidden])')){
      const t=document.activeElement;
      if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;
      home();
    }
  });
  /* tarayıcının geri/ileri tuşu: adresin kendisi hangi araçta olduğumuzu taşısın.
     geçmişten gelirken yeni kayıt eklemiyoruz, yoksa geri tuşu kilitlenir. */
  window.addEventListener('popstate',e=>{
    const k=(e.state&&e.state.tool)||keyOf(location.hash);
    apply(k&&BY[k]?k:null,false);
  });
  /* adreste bir araç yazıyorsa (yeniden yükleme, yer imi) oraya aç */
  const h=keyOf(location.hash);
  if(h&&BY[h])apply(h,false);else sync();
}
const keyOf=hash=>(hash||'').replace(/^#/,'');

window.Shell={TOOLS,BY,init,go,home,shows,all,
  get tool(){return cur;},
  get last(){return last;}};
})();
