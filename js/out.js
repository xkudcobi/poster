/* POSTER — çıktılar: aynı içerikten Feed / Hikâye / Bülten; güvenli alan kılavuzu; ZIP paket.
   İçerik (metin, renk, görsel, efekt) tek katman nesnesinde ortaktır; her çıktı yalnızca
   yerleşimi saklar: konum, ölçü, açı ve görselin kırpma odağı. */
(function(){
const FORMATS=[
  {k:'feed', t:'Feed',   sub:'1080×1350 · 4:5',  w:1080,h:1350},
  {k:'story',t:'Hikâye', sub:'1080×1920 · 9:16', w:1080,h:1920},
  {k:'news', t:'Bülten', sub:'1536×1024 · 3:2',  w:1536,h:1024}
];
/* güvenli alan payları (kenar kesri): [üst, sağ, alt, sol] */
const SAFE={
  story:[.13,.05,.165,.05],
  feed:[.05,.05,.05,.05],
  news:[.06,.06,.06,.06]
};
const geos={};          /* çıktı anahtarı → {katmanId: yerleşim} */
let cur=null;           /* etkin çıktı anahtarı (null = serbest belge) */

const fmt=k=>FORMATS.find(f=>f.k===k)||null;
const isCover=(L,w,h)=>L.w>=w*.995&&L.h>=h*.995;

/* ---------- yerleşim anlık görüntüsü ---------- */
function grab(L){
  const g={x:L.x,y:L.y,rot:L.rot,w:L.w,h:L.h};
  if(L.type==='text'){g.size=L.size;g.boxW=L.boxW;g.autoW=L.autoW;}
  if(L.crop)g.crop=Object.assign({},L.crop);
  return g;
}
function save(k){
  if(!k)return;
  const g={};
  for(const L of Doc.layers)g[L.id]=grab(L);
  geos[k]=g;
}
/* yeni formata ilk geçişte yerleşimi türet: ölçüler k katı, konumlar oranlı */
function derive(L,ow,oh,nw,nh){
  const k=Math.min(nw/ow,nh/oh);
  const full=isCover(L,ow,oh)&&!L.rot;
  const g={x:L.x/ow*nw,y:L.y/oh*nh,rot:L.rot,w:L.w*k,h:L.h*k};
  if(L.type==='text'){g.size=L.size*k;g.boxW=L.boxW*k;g.autoW=L.autoW;}
  else if(L.type==='image'){
    const b=L.cut||L.src;
    if(full){const kk=Math.max(nw/b.width,nh/b.height);g.w=b.width*kk;g.h=b.height*kk;g.x=nw/2;g.y=nh/2;}
  }else if(full){g.w=nw;g.h=nh;g.x=nw/2;g.y=nh/2;}
  if(L.crop)g.crop=Object.assign({},L.crop);
  return g;
}
function apply(L,g){
  L.x=g.x;L.y=g.y;L.rot=g.rot;
  if(L.type==='text'){
    if(g.size)L.size=g.size;
    if(g.boxW)L.boxW=g.boxW;
    if(g.autoW!==undefined)L.autoW=g.autoW;
    L._lay=null;L._run=null;Doc.syncText(L,true);
  }else{L.w=g.w;L.h=g.h;}
  L.crop=g.crop?Object.assign({},g.crop):null;
}
/* etkin çıktıyı değiştir (belge boyutu + yerleşim) */
function go(k,quiet){
  const f=fmt(k);if(!f)return;
  const ow=Doc.w,oh=Doc.h;
  /* belge boyutu etkin formatla uyuşmuyorsa (araya özel boyut girilmişse) o anahtarın
     yerleşimini bozmamak için kaydetme */
  const c0=fmt(cur);
  if(c0&&c0.w===ow&&c0.h===oh)save(cur);
  const g=geos[k];
  Doc.w=f.w;Doc.h=f.h;
  for(const L of Doc.layers){
    const saved=g&&g[L.id];
    apply(L,saved||derive(L,ow,oh,f.w,f.h));
  }
  cur=k;Doc.outK=k;
  if(!quiet){Doc.commit();Editor.refit();Editor.buildProps();Editor.layersChanged();}
  return f;
}
/* geçerli boyutla eşleşen format (çıktı seçilmemişse de rozet gösterelim) */
function active(){
  if(cur&&fmt(cur)&&fmt(cur).w===Doc.w&&fmt(cur).h===Doc.h)return cur;
  const m=FORMATS.find(f=>f.w===Doc.w&&f.h===Doc.h);
  return m?m.k:null;
}
function safeRect(){
  const k=active();
  const m=SAFE[k]||[.05,.05,.05,.05];
  return{x0:Doc.w*m[3],y0:Doc.h*m[0],x1:Doc.w*(1-m[1]),y1:Doc.h*(1-m[2])};
}

/* ---------- küçük ZIP yazıcı (sıkıştırmasız / store) ---------- */
let CRCT=null;
function crcTable(){
  if(CRCT)return CRCT;
  CRCT=new Uint32Array(256);
  for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRCT[n]=c>>>0;}
  return CRCT;
}
function crc32(buf){
  const t=crcTable();let c=0xFFFFFFFF;
  for(let i=0;i<buf.length;i++)c=t[(c^buf[i])&0xFF]^(c>>>8);
  return(c^0xFFFFFFFF)>>>0;
}
function dosTime(d){
  return{
    t:((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()/2|0))&0xFFFF,
    d:(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF
  };
}
/* files: [{name, data:Uint8Array}] → Blob */
function zip(files){
  const enc=new TextEncoder(),now=dosTime(new Date());
  const locals=[],centrals=[];let off=0;
  for(const f of files){
    const name=enc.encode(f.name),data=f.data,crc=crc32(data);
    const lh=new Uint8Array(30+name.length),lv=new DataView(lh.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);
    lv.setUint16(8,0,true);lv.setUint16(10,now.t,true);lv.setUint16(12,now.d,true);
    lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);
    lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);
    lh.set(name,30);
    locals.push(lh,data);
    const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
    cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);cv.setUint16(12,now.t,true);cv.setUint16(14,now.d,true);
    cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
    cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);
    cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);
    cv.setUint32(42,off,true);
    ch.set(name,46);
    centrals.push(ch);
    off+=lh.length+data.length;
  }
  let cdSize=0;for(const c of centrals)cdSize+=c.length;
  const end=new Uint8Array(22),ev=new DataView(end.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true);ev.setUint32(16,off,true);ev.setUint16(20,0,true);
  return new Blob(locals.concat(centrals,[end]),{type:'application/zip'});
}

/* ---------- paket ---------- */
const blobBytes=b=>b.arrayBuffer().then(a=>new Uint8Array(a));
function canvasPNG(c){return new Promise(r=>c.toBlob(b=>r(b),'image/png'));}
async function pack(opt){
  opt=opt||{};
  const mult=opt.mult||1,was=active()||cur;
  const files=[];
  Motion.prog(0,'Paket hazırlanıyor…');
  const prev={w:Doc.w,h:Doc.h,geo:null};
  if(!was){prev.geo={};for(const L of Doc.layers)prev.geo[L.id]=grab(L);}
  /* proje, biçim gezintisine başlamadan önce — kullanıcının bıraktığı hâliyle girsin */
  let proj=null;
  try{proj=Proj.serialize();}catch(e){console.error(e);}
  try{
    for(let i=0;i<FORMATS.length;i++){
      const f=FORMATS[i];
      go(f.k,true);
      const c=Doc.exportCanvas(mult,Doc.transparent,Motion.has()?Motion.time:null);
      const b=await canvasPNG(c);
      files.push({name:`${i+1}-${f.k}-${f.w}x${f.h}.png`,data:await blobBytes(b)});
      Motion.prog((i+1)/(FORMATS.length+2),`${f.t} hazır`);
    }
    if(proj)files.push({name:'proje.poster',data:new TextEncoder().encode(proj)});
    Motion.prog((FORMATS.length+1)/(FORMATS.length+2),'Metinler yazılıyor…');
    files.push({name:'metinler.txt',data:new TextEncoder().encode(captions())});
    files.push({name:'icerik.txt',data:new TextEncoder().encode(manifest(mult))});
    const blob=zip(files);
    Motion.prog(null);
    App.download(App.stamp('poster-paket')+'.zip',blob);
    App.toast(`Paket indirildi — ${FORMATS.length} görsel + proje (${(blob.size/1048576).toFixed(1)} MB)`,4000);
  }catch(e){
    Motion.prog(null);console.error(e);App.toast('Paket oluşturulamadı');
  }
  /* başlangıç durumuna dön */
  if(was)go(was,true);
  else{Doc.w=prev.w;Doc.h=prev.h;for(const L of Doc.layers)if(prev.geo[L.id])apply(L,prev.geo[L.id]);cur=null;Doc.outK=null;}
  Editor.refit();Editor.buildProps();Editor.layersChanged();
}
function captions(){
  const t=Doc.layers.filter(L=>L.type==='text'&&L.visible).map(L=>Doc.textOf(L));
  return t.join('\n\n')+'\n';
}
function manifest(mult){
  const L=[];
  L.push('POSTER — çıktı listesi');
  L.push('Oluşturma: '+new Date().toLocaleString('tr-TR'));
  L.push('Çözünürlük çarpanı: '+mult+'×');
  L.push('');
  FORMATS.forEach((f,i)=>L.push(`${i+1}-${f.k}-${f.w}x${f.h}.png — ${f.t} (${f.sub})`));
  L.push('');
  L.push('proje.poster — düzenlenebilir proje dosyası (POSTER ile aç)');
  L.push('metinler.txt — posterdeki tüm metinler');
  L.push('');
  L.push('Görsel katmanlar:');
  Doc.layers.filter(l=>l.type==='image').forEach(l=>L.push('  · '+(l.name||'Görsel')+(l.cut?' (arka planı kaldırılmış)':'')));
  return L.join('\n')+'\n';
}

window.Out=Object.assign({FORMATS,SAFE,fmt,go,active,safeRect,save,grab,apply,derive,zip,crc32,pack},{
  get current(){return cur;},
  set current(v){cur=v;},
  geos,
  reset(){for(const k in geos)delete geos[k];cur=null;Doc.outK=null;}
});
})();
