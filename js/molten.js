/* POSTER — Eriyik: harfleri damla damla yoğurup kendi sıvı yazı tipini çıkarır.

   Her harf, kendi yarıçapını taşıyan düğümlerden oluşan zincirler kümesi.
   Düğümler arasına daralan kapsüller geriliyor ve hepsi yumuşak minimumla
   birleşiyor: kütle kolların kesiştiği yerde göllenip kabarıyor. Motor
   js/blob.js'te, glif tablosu js/moltendata.js'te.

   Dışarıdan birebir taşınan bir araç (kaynak kullanıcının kendi deposu, marfo).
   Özgün kaynak `tools/marfo/molten/` (index.html + app.js), söküm ve doğrulama
   `tools/marfo/molten/ANALIZ.md`. Posterli alt modu ayrı bir araç: js/moltenposter.js.

   Motor ve glif modeli özgünden harfi harfine aynı: altı akış durumu, iki katlı
   geçersiz kılma (global + harfe özel), ayna haritası, yapısal düğüm ekleme ve
   silmenin "önce pişir" kuralı, geri alma yığınının FLAT'i de saklaması, önbellek
   anahtarının sürüm sayaçları, yan boşluk/sözcük boşluğu, sabit dikey çerçeve.
   Değişen yalnız kabuk: denetimler POSTER'ın sağ paneli ve Türkçe, çıktıya
   "katmana ekle" eklendi, özgünün üst çubuğu ve telefon katlaması alınmadı.

   TEK SAPMA — OTF yazıcısı: özgün opentype.js'i CDN'den çekiyordu, bu ortamda
   indirilemiyor (ağ kısıtlı) ve özgün de aynı sebeple orada OTF üretemiyor.
   Yazıcıyı kendimiz yazdık: js/otf.js. Gerekçe ANALIZ.md bölüm 5'te, doğrulama
   tools/mkotftest.py'de (tarayıcı kabulü + gliflerin motorla örtüşmesi).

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
const NS='http://www.w3.org/2000/svg';

/* ---------------- sabitler (özgünle birebir) ---------------- */
const GD=window.MoltenData;
const GH=GD.H, GW=GD.W, BASE=GD.glyphs;

/* sabit dikey çerçeve: genişlikler değişse de her glif aynı taban çizgisini
   paylaşsın diye kutu yükseklik olarak sabit */
const VB_Y0=-18, VB_H=GH+40;

const PRESETS={
  liquid: {mass:1.00,melt:15,tension:-4,wobble:0,  grain:0.045,smooth:2,res:1.6},
  mercury:{mass:1.05,melt:24,tension:-2,wobble:0,  grain:0.045,smooth:3,res:1.6},
  acid:   {mass:1.08,melt:26,tension:-2,wobble:2.2,grain:0.050,smooth:3,res:1.5},
  molten: {mass:1.16,melt:30,tension: 2,wobble:1.2,grain:0.040,smooth:3,res:1.6},
  bubble: {mass:0.94,melt: 7,tension:-7,wobble:0,  grain:0.045,smooth:2,res:1.6},
  goo:    {mass:1.10,melt:20,tension: 0,wobble:3.6,grain:0.070,smooth:3,res:1.5}
};
const PRESET_ADI={liquid:'Sıvı',mercury:'Cıva',acid:'Asit',molten:'Eriyik',
                  bubble:'Baloncuk',goo:'Yapış'};

const PALETTE=['#ffffff','#ff5000','#000000','#8a8a8a'];

const SETS=[
  ['Büyük harf','ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ['Rakamlar','0123456789'],
  ["Noktalama",".,!?'-"]
];

const SIDE=5;    /* yan boşluk, glif birimi */
const SPACE=30;  /* sözcük boşluğu, glif birimi */

/* ---------------- glif modeli ---------------- */
/* FLAT: düz düğüm listesi + zincir uzunlukları. Üstüne iki kat geçersiz
   kılma biniyor: globalOv düğüm İNDEKSİNE göre bütün harflere birden,
   letterOv yalnız o harfe. */
const FLAT={}, MIRROR={};
Object.keys(BASE).forEach(L=>{
  const nodes=[],lens=[];
  BASE[L].forEach(c=>{ lens.push(c.length); c.forEach(n=>nodes.push(n.slice())); });
  FLAT[L]={nodes,lens};
});
function computeMirrorMap(L){
  const ns=FLAT[L].nodes;
  return ns.map((p,i)=>{
    let best=i,bd=Infinity;
    ns.forEach((q,j)=>{
      if(j===i)return;
      const d=Math.abs(q[1]-p[1])+Math.abs(q[0]-(GW-p[0]));
      if(d<bd){bd=d;best=j;}
    });
    return bd<7?best:i;
  });
}
Object.keys(BASE).forEach(L=>{ MIRROR[L]=computeMirrorMap(L); });

let globalOv={}, letterOv={}, undoStack=[];
let globalVer=0;
const letterVer={};
Object.keys(BASE).forEach(L=>{ letterVer[L]=0; });

function effNodes(L){
  return FLAT[L].nodes.map((n,i)=>{
    let dx=0,dy=0,dr=0;
    const g=globalOv[i]; if(g){ dx+=g[0]; dy+=g[1]; dr+=g[2]; }
    const l=letterOv[L]&&letterOv[L][i]; if(l){ dx+=l[0]; dy+=l[1]; dr+=l[2]; }
    return [n[0]+dx,n[1]+dy,Math.max(2,n[2]+dr)];
  });
}
function chainsOf(L){
  const f=effNodes(L),lens=FLAT[L].lens,out=[];
  let k=0;
  for(let i=0;i<lens.length;i++){ out.push(f.slice(k,k+lens[i])); k+=lens[i]; }
  return out;
}
function setOverride(L,i,d){
  if(st.globalEdit){ globalOv[i]=d; globalVer++; }
  else{ if(!letterOv[L])letterOv[L]={}; letterOv[L][i]=d; letterVer[L]++; }
}

/* ---------------- önbellek ---------------- */
/* Sürüm sayaçları şart: geçersiz kılma haritaları YERİNDE değişiyor, yani
   anahtar yalnız biçim sayılarından kurulsa eski halka geri gelirdi. */
let cache={};
function shapeKey(){
  return [st.mass,st.melt,st.tension,st.wobble,st.grain,st.smooth,st.res,st.seed].join('|');
}
function ringsOf(L){
  const k=L+'@'+shapeKey()+'@'+globalVer+'.'+letterVer[L];
  if(cache[k])return cache[k];
  let r;
  try{
    r=BlobEngine.glyphRings(chainsOf(L),{
      mass:st.mass,melt:st.melt,tension:st.tension,wobble:st.wobble,
      grain:st.grain,smooth:st.smooth,res:st.res,simplify:0.3,
      seed:st.seed+L.charCodeAt(0)*13
    });
  }catch(e){ console.error('glif cikmadi',L,e); r=[]; }
  if(Object.keys(cache).length>700)cache={};
  cache[k]=r;
  return r;
}
function ringsToD(rings){
  let d='';
  for(let i=0;i<rings.length;i++){
    const r=rings[i];
    d+='M'+r[0][0].toFixed(2)+','+r[0][1].toFixed(2);
    for(let j=1;j<r.length;j++)d+='L'+r[j][0].toFixed(2)+','+r[j][1].toFixed(2);
    d+='Z';
  }
  return d;
}
function inkBounds(rings){
  let a=1e9,b=-1e9;
  rings.forEach(r=>r.forEach(p=>{ if(p[0]<a)a=p[0]; if(p[0]>b)b=p[0]; }));
  return a>b?[0,GW]:[a,b];
}

/* ---------------- durum ---------------- */
let uid=0;
const st=Object.assign({
  seed:5, preset:'liquid',
  fontName:'Eriyik', ink:PALETTE[0],
  selected:'A', activeNode:-1, globalEdit:false, mirror:false,
  blocks:[
    {id:++uid,text:'ERİYİK YAZI 2026',size:120,lh:105,tr:0.01,paper:false,editing:false},
    {id:++uid,text:'DOĞRU ADAM YANLIŞ YERDE HER ŞEYİ DEĞİŞTİREBİLİR',size:54,lh:122,tr:0.01,paper:false,editing:false},
    {id:++uid,text:'AKAR?!',size:210,lh:118,tr:0.01,paper:true,editing:false},
    {id:++uid,text:'BÖLEREK VE AYIRARAK DENETLEMEYE ALIŞMIŞ BİR KÜLTÜRDE, İŞİN PRATİĞİNDE ARACIN KENDİSİNİN MESAJ OLDUĞUNU HATIRLAMAK BAZEN ŞAŞIRTICI OLUYOR.',size:22,lh:140,tr:0.02,paper:false,editing:false}
  ]
},PRESETS.liquid);

/* ---------------- yerel değişkenler ---------------- */
let built=false,panel=null;
let defsInner=null,testerList=null,glyphSetEl=null;
let edSvg=null,readout=null,badge=null;
let nodeXEl=null,nodeYEl=null,nodeREl=null,addNodeBtn=null,delNodeBtn=null;
let undoBtn=null,seedLabel=null,glyphCountEl=null,nameInput=null,swatchRow=null;
const METRICS={};

/* ---------------- ortak glif tanımları ---------------- */
/* Her glif BİR KEZ <defs> içine <path> olarak yazılıyor; önizlemedeki her
   örnek onun <use>'u. Yoksa uzun bir paragraf aynı birkaç yüz noktalı dış
   çizgiyi yüzlerce kez kopyalardı. */
function refreshDefs(){
  let out='';
  Object.keys(BASE).forEach(L=>{
    const rings=ringsOf(L),bb=inkBounds(rings);
    METRICS[L]={x0:bb[0],w:bb[1]-bb[0]};
    out+='<path id="mo'+L.charCodeAt(0)+'" d="'+ringsToD(rings)+'" fill-rule="nonzero"/>';
  });
  if(defsInner)defsInner.innerHTML=out;
}

function glyphSvg(L,sizePx,cls){
  const m=METRICS[L];
  const w=m.w+SIDE*2;
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('viewBox',(m.x0-SIDE)+' '+VB_Y0+' '+w+' '+VB_H);
  const hpx=sizePx*VB_H/GH;
  svg.setAttribute('height',hpx);
  svg.setAttribute('width',w*sizePx/GH);
  svg.style.verticalAlign=(-(VB_H+VB_Y0-GH)*sizePx/GH)+'px';
  const u=document.createElementNS(NS,'use');
  u.setAttribute('href','#mo'+L.charCodeAt(0));
  u.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href','#mo'+L.charCodeAt(0));
  u.setAttribute('fill','currentColor');
  svg.appendChild(u);
  if(cls)svg.setAttribute('class',cls);
  return svg;
}

/* ---------------- numune blokları ---------------- */
function renderTesters(){
  if(!testerList)return;
  testerList.innerHTML='';
  st.blocks.forEach(b=>testerList.appendChild(buildTester(b)));
}
function ctrl(label,min,max,step,val,fmt,onInput){
  const wrap=el('div','mo-tctl');
  const b=el('b',null,fmt(val));
  const r=document.createElement('input');
  r.type='range'; r.min=min; r.max=max; r.step=step; r.value=val;
  r.addEventListener('input',()=>{
    const v=parseFloat(r.value);
    b.textContent=fmt(v);
    onInput(v);
  });
  wrap.appendChild(b); wrap.appendChild(r);
  wrap.title=label;
  return wrap;
}
function buildTester(b){
  const root=el('div','mo-tester'+(b.paper?' paper':''));
  const head=el('div','mo-thead');

  const name=el('div','mo-tname',st.fontName);
  name.dataset.role='name';
  head.appendChild(name);

  head.appendChild(ctrl('Punto',10,300,1,b.size,v=>Math.round(v)+'px',
    v=>{ b.size=v; paintText(root,b); }));
  head.appendChild(ctrl('Satır aralığı',80,220,1,b.lh,v=>Math.round(v)+'%',
    v=>{ b.lh=v; paintText(root,b); }));
  head.appendChild(ctrl('Harf aralığı',-0.06,0.4,0.005,b.tr,v=>v.toFixed(3)+'em',
    v=>{ b.tr=v; paintText(root,b); }));

  head.appendChild(el('div','mo-tspacer'));

  const inv=el('button','mo-mini'+(b.paper?' on':''),b.paper?'Kağıt':'Mürekkep');
  inv.type='button';
  inv.addEventListener('click',()=>{
    b.paper=!b.paper;
    root.classList.toggle('paper',b.paper);
    inv.classList.toggle('on',b.paper);
    inv.textContent=b.paper?'Kağıt':'Mürekkep';
    paintText(root,b);
  });
  head.appendChild(inv);

  const del=el('button','mo-mini','×');
  del.type='button'; del.title='Bu bloğu kaldır';
  del.addEventListener('click',()=>{
    st.blocks=st.blocks.filter(x=>x!==b);
    renderTesters();
  });
  head.appendChild(del);

  root.appendChild(head);
  root.appendChild(el('div','mo-tbody'));
  paintText(root,b);
  return root;
}
function paintText(root,b){
  const body=root.querySelector('.mo-tbody');
  body.innerHTML='';

  if(b.editing){
    const ta=document.createElement('textarea');
    ta.className='mo-tedit';
    ta.value=b.text;
    body.appendChild(ta);
    ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length);
    const commit=()=>{ b.text=ta.value; b.editing=false; paintText(root,b); };
    ta.addEventListener('blur',commit);
    ta.addEventListener('keydown',e=>{
      if(e.key==='Escape'){ b.editing=false; paintText(root,b); }
    });
    return;
  }

  const holder=el('div','mo-ttext');
  holder.style.lineHeight=(b.lh/100);
  holder.style.letterSpacing=b.tr+'em';
  holder.style.fontSize=b.size+'px';
  holder.style.color=b.paper?'#000':st.ink;
  holder.title='Yazıyı değiştirmek için tıkla';
  holder.addEventListener('click',()=>{ b.editing=true; paintText(root,b); });

  b.text.split(/(\s+)/).forEach(chunk=>{
    if(/^\s+$/.test(chunk)){ holder.appendChild(document.createTextNode(' ')); return; }
    const word=el('span','mo-word');
    for(let i=0;i<chunk.length;i++){
      const L=chunk[i].toLocaleUpperCase('tr');
      if(!BASE[L])continue;
      word.appendChild(glyphSvg(L,b.size));
    }
    if(word.childNodes.length)holder.appendChild(word);
  });

  body.appendChild(holder);
}
function repaintAllTesters(){
  if(!testerList)return;
  const roots=testerList.querySelectorAll('.mo-tester');
  for(let i=0;i<roots.length;i++)paintText(roots[i],st.blocks[i]);
}

/* ---------------- karakter kümesi ---------------- */
function renderGlyphSet(){
  if(!glyphSetEl)return;
  glyphSetEl.innerHTML='';
  SETS.forEach(grp=>{
    const g=el('div','mo-gsgroup');
    g.appendChild(el('div','mo-gslabel',grp[0]));
    const row=el('div','mo-gsrow');
    for(let i=0;i<grp[1].length;i++){
      const L=grp[1][i];
      if(!BASE[L])continue;
      const cell=el('div','mo-gcell'+(L===st.selected?' selected':''));
      cell.dataset.letter=L;
      cell.style.color=st.ink==='#000000'?'#fff':st.ink;
      cell.title=L+' — düzenlemek için tıkla';
      cell.appendChild(glyphSvg(L,46));
      cell.addEventListener('click',()=>selectLetter(L));
      row.appendChild(cell);
    }
    g.appendChild(row);
    glyphSetEl.appendChild(g);
  });
}

/* ---------------- editör ---------------- */
function mkEl(t,a){
  const e=document.createElementNS(NS,t);
  for(const k in a)e.setAttribute(k,a[k]);
  return e;
}
const ED_PAD=26;
const ED_BW=GW+ED_PAD*2, ED_BH=VB_H+8;
const ED_CX0=-ED_PAD+ED_BW/2, ED_CY0=(VB_Y0-4)+ED_BH/2;
let edZoom=1, edCx=ED_CX0, edCy=ED_CY0;

function renderEditor(){
  if(!edSvg)return;
  const L=st.selected;
  badge.textContent=L;
  const vw=ED_BW/edZoom, vh=ED_BH/edZoom;
  const vx=edCx-vw/2, vy=edCy-vh/2;
  edSvg.setAttribute('viewBox',vx.toFixed(2)+' '+vy.toFixed(2)+' '+vw.toFixed(2)+' '+vh.toFixed(2));
  edSvg.innerHTML='';
  for(let gx=0;gx<=GW;gx+=12)
    edSvg.appendChild(mkEl('line',{x1:gx,y1:0,x2:gx,y2:GH,stroke:'#1e1e1e','stroke-width':0.6}));
  for(let gy=0;gy<=GH;gy+=12)
    edSvg.appendChild(mkEl('line',{x1:0,y1:gy,x2:GW,y2:gy,stroke:'#1e1e1e','stroke-width':0.6}));
  edSvg.appendChild(mkEl('line',{x1:-ED_PAD,y1:GH,x2:GW+ED_PAD,y2:GH,
    stroke:'#3a3a3a','stroke-width':1}));

  edSvg.appendChild(mkEl('path',{d:ringsToD(ringsOf(L)),fill:'#3b3b3b','fill-rule':'nonzero'}));

  chainsOf(L).forEach(c=>{
    if(c.length<2)return;
    edSvg.appendChild(mkEl('path',{
      d:'M'+c.map(n=>n[0].toFixed(1)+','+n[1].toFixed(1)).join('L'),
      fill:'none',stroke:'#6a6a6a','stroke-width':0.9,'stroke-dasharray':'3 2.5'
    }));
  });

  effNodes(L).forEach((n,i)=>{
    const act=i===st.activeNode;
    if(act){
      edSvg.appendChild(mkEl('circle',{
        cx:n[0],cy:n[1],r:n[2]*st.mass,fill:'none',
        stroke:'#ff5000','stroke-width':1.1,'stroke-dasharray':'3 2',opacity:0.95
      }));
      const g=mkEl('circle',{cx:n[0]+n[2]*st.mass,cy:n[1],r:4.2});
      g.setAttribute('class','mo-rim');
      g.addEventListener('pointerdown',e=>startDrag(e,i,'radius'));
      edSvg.appendChild(g);
    }
    const h=mkEl('circle',{cx:n[0],cy:n[1],r:act?4.6:3.4});
    h.setAttribute('class','mo-handle'+(act?' active':''));
    h.addEventListener('pointerdown',e=>startDrag(e,i,'move'));
    edSvg.appendChild(h);
  });
  updateUndo();
  updateNodeInspector();
}

/* ---------------- sürükleme, yakınlaştırma ---------------- */
let pan=null,drag=null;
function userDelta(dx,dy){
  const r=edSvg.getBoundingClientRect(),vb=edSvg.viewBox.baseVal;
  return [dx*(vb.width/r.width),dy*(vb.height/r.height)];
}
function startDrag(e,idx,mode){
  e.preventDefault(); e.stopPropagation();
  pushUndo();
  st.activeNode=idx;
  const n=effNodes(st.selected)[idx];
  drag={idx,mode,L:st.selected,sx:e.clientX,sy:e.clientY,start:n.slice()};
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp);
  renderEditor();
}
function onMove(e){
  if(!drag)return;
  const d=userDelta(e.clientX-drag.sx,e.clientY-drag.sy);
  const base=FLAT[drag.L].nodes[drag.idx];
  let cur;
  if(drag.mode==='move')cur=[drag.start[0]+d[0],drag.start[1]+d[1],drag.start[2]];
  else cur=[drag.start[0],drag.start[1],Math.max(2,drag.start[2]+d[0]/st.mass)];
  setOverride(drag.L,drag.idx,[cur[0]-base[0],cur[1]-base[1],cur[2]-base[2]]);
  if(st.mirror){
    const m=MIRROR[drag.L][drag.idx];
    if(m!==drag.idx){
      const mb=FLAT[drag.L].nodes[m];
      setOverride(drag.L,m,[(GW-cur[0])-mb[0],cur[1]-mb[1],cur[2]-mb[2]]);
    }
  }
  if(readout)readout.textContent=
    (drag.mode==='radius'?'yarıçap '+cur[2].toFixed(1)
      :'x '+Math.round(cur[0])+'   y '+Math.round(cur[1]))
    +(st.globalEdit?'   · bütün harfler':'')+(st.mirror?'   · aynalı':'');
  schedule();
}
function onUp(){
  window.removeEventListener('pointermove',onMove);
  window.removeEventListener('pointerup',onUp);
  drag=null;
}
function onPan(e){
  if(!pan)return;
  const r=edSvg.getBoundingClientRect(),vb=edSvg.viewBox.baseVal;
  edCx=pan.cx-(e.clientX-pan.sx)*(vb.width/r.width);
  edCy=pan.cy-(e.clientY-pan.sy)*(vb.height/r.height);
  renderEditor();
}
function onPanUp(){
  pan=null;
  window.removeEventListener('pointermove',onPan);
  window.removeEventListener('pointerup',onPanUp);
}

/* ---------------- yeniden çizim sırası ---------------- */
let queued=false;
function schedule(){
  if(queued)return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    refreshDefs();      /* örnekler <use> olduğu için bu bütün önizlemeleri günceller */
    renderEditor();
    renderGlyphSet();
  });
}

/* ---------------- geri alma ---------------- */
/* Geçersiz kılmaların yanında SEÇİLİ harfin düğüm yapısını da saklıyor:
   düğüm ekleme/silme FLAT[L]'i doğrudan değiştiriyor. */
function pushUndo(){
  undoStack.push({
    g:JSON.stringify(globalOv), l:JSON.stringify(letterOv),
    L:st.selected, flat:JSON.stringify(FLAT[st.selected])
  });
  if(undoStack.length>60)undoStack.shift();
  updateUndo();
}
function undo(){
  if(!undoStack.length)return;
  const s=undoStack.pop();
  globalOv=JSON.parse(s.g); letterOv=JSON.parse(s.l);
  FLAT[s.L]=JSON.parse(s.flat);
  MIRROR[s.L]=computeMirrorMap(s.L);
  if(st.activeNode>=FLAT[st.selected].nodes.length)st.activeNode=-1;
  globalVer++;
  Object.keys(letterVer).forEach(k=>{ letterVer[k]++; });
  schedule();
}
function updateUndo(){
  if(!undoBtn)return;
  if(undoStack.length)undoBtn.removeAttribute('disabled');
  else undoBtn.setAttribute('disabled','true');
}
function selectLetter(L){
  if(!BASE[L])return;
  st.selected=L; st.activeNode=-1;
  renderEditor();
  if(glyphSetEl)glyphSetEl.querySelectorAll('.mo-gcell').forEach(c=>{
    c.classList.toggle('selected',c.dataset.letter===L);
  });
}

/* ---------------- yapısal düğüm işlemleri ---------------- */
/* Etkin (geçersiz kılınmış) konumları FLAT[L]'e yeni taban olarak PİŞİRİYOR ve
   o harfin geçersiz kılmalarını siliyor. Ekleme/silmeden ÖNCE şart: ikisi de
   diziyi yeniden boyutluyor, yoksa indeksle anahtarlanmış haritalar kayardı. */
function commitLetterNodes(L){
  const eff=effNodes(L);
  FLAT[L]={nodes:eff.map(n=>n.slice()),lens:FLAT[L].lens.slice()};
  if(letterOv[L])delete letterOv[L];
  letterVer[L]++;
}
function chainRangeOf(L,idx){
  const lens=FLAT[L].lens;
  let k=0;
  for(let i=0;i<lens.length;i++){
    if(idx>=k&&idx<k+lens[i])return {ci:i,cs:k,ce:k+lens[i]-1};
    k+=lens[i];
  }
  return null;
}
function addNode(){
  const L=st.selected,idx=st.activeNode;
  if(idx<0)return;
  const rng=chainRangeOf(L,idx);
  if(!rng)return;
  const eff=effNodes(L);
  const partner=idx<rng.ce?idx+1:(idx>rng.cs?idx-1:-1);
  let nn,insertAt;
  if(partner===-1){
    const a=eff[idx];
    nn=[a[0]+4,a[1]+4,a[2]];
    insertAt=idx+1;
  }else{
    const a=eff[idx],b=eff[partner];
    nn=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
    insertAt=Math.min(idx,partner)+1;
  }
  pushUndo();
  commitLetterNodes(L);
  FLAT[L].nodes.splice(insertAt,0,nn);
  FLAT[L].lens[rng.ci]+=1;
  MIRROR[L]=computeMirrorMap(L);
  st.activeNode=insertAt;
  letterVer[L]++;
  schedule();
  App.toast('Düğüm eklendi — eğriyi yoğurmak için sürükle');
}
function deleteNode(){
  const L=st.selected,idx=st.activeNode;
  if(idx<0)return;
  const rng=chainRangeOf(L,idx);
  if(!rng||rng.ce-rng.cs+1<=2){ App.toast('Bu zincirde en az 2 düğüm olmalı'); return; }
  pushUndo();
  commitLetterNodes(L);
  FLAT[L].nodes.splice(idx,1);
  FLAT[L].lens[rng.ci]-=1;
  MIRROR[L]=computeMirrorMap(L);
  st.activeNode=-1;
  letterVer[L]++;
  schedule();
  App.toast('Düğüm kaldırıldı');
}

/* ---------------- düğüm denetçisi ---------------- */
function updateNodeInspector(){
  if(!nodeXEl)return;
  const L=st.selected,idx=st.activeNode;
  const has=idx>=0&&idx<FLAT[L].nodes.length;
  [nodeXEl,nodeYEl,nodeREl,addNodeBtn,delNodeBtn].forEach(e=>{
    if(!e)return;
    if(has)e.removeAttribute('disabled'); else e.setAttribute('disabled','true');
  });
  if(!has){ nodeXEl.value=''; nodeYEl.value=''; nodeREl.value=''; return; }
  const n=effNodes(L)[idx];
  if(document.activeElement!==nodeXEl)nodeXEl.value=n[0].toFixed(1);
  if(document.activeElement!==nodeYEl)nodeYEl.value=n[1].toFixed(1);
  if(document.activeElement!==nodeREl)nodeREl.value=n[2].toFixed(1);
}
function applyNodeField(){
  const L=st.selected,idx=st.activeNode;
  if(idx<0)return;
  const base=FLAT[L].nodes[idx];
  const x=parseFloat(nodeXEl.value),y=parseFloat(nodeYEl.value);
  const r=Math.max(2,parseFloat(nodeREl.value));
  if(isNaN(x)||isNaN(y)||isNaN(r))return;
  pushUndo();
  setOverride(L,idx,[x-base[0],y-base[1],r-base[2]]);
  if(st.mirror){
    const m=MIRROR[L][idx];
    if(m!==idx){
      const mb=FLAT[L].nodes[m];
      setOverride(L,m,[(GW-x)-mb[0],y-mb[1],r-mb[2]]);
    }
  }
  schedule();
}

/* ---------------- çıktılar ---------------- */
function safeName(){
  return (st.fontName||'yazi').trim().replace(/[^a-z0-9\-_]+/gi,'-').toLowerCase()||'yazi';
}
function buildSVG(){
  const b=st.blocks[0]||{text:'AKAR',size:140,tr:0.01};
  const size=b.size, scale=size/GH, gap=b.tr*size;
  let x=40,y=40,out='',maxX=0;
  const maxW=1700, lh=size*1.25;
  const txt=b.text;
  for(let i=0;i<txt.length;i++){
    const ch=txt[i];
    if(/\s/.test(ch)){ x+=SPACE*scale+gap; continue; }
    const L=ch.toLocaleUpperCase('tr');
    if(!BASE[L])continue;
    const rings=ringsOf(L),bb=inkBounds(rings);
    const w=(bb[1]-bb[0]+SIDE*2)*scale;
    if(x+w>maxW){ x=40; y+=lh; }
    out+='<path d="'+ringsToD(rings)+'" transform="translate('+
      (x-(bb[0]-SIDE)*scale)+','+y+') scale('+scale+')" fill="'+
      (st.ink==='#000000'?'#000':st.ink)+'" fill-rule="nonzero"/>';
    x+=w+gap;
    if(x>maxX)maxX=x;
  }
  const tw=Math.min(maxW,maxX)+40, th=y+size+40;
  const bg=st.ink==='#000000'?'#ffffff':'#000000';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+tw+'" height="'+th+
    '" viewBox="0 0 '+tw+' '+th+'"><rect width="100%" height="100%" fill="'+bg+
    '"/>'+out+'</svg>';
}
/* SVG'yi tuvale çevirir; PNG ve "katmana ekle" ikisi de bunu kullanıyor. */
function svgToCanvas(svg,factor,cb){
  const img=new Image();
  const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  img.onload=()=>{
    const m=svg.match(/width="([\d.]+)" height="([\d.]+)"/);
    const w=m?+m[1]:img.width, h=m?+m[2]:img.height;
    const c=document.createElement('canvas');
    c.width=Math.round(w*factor); c.height=Math.round(h*factor);
    const g=c.getContext('2d');
    g.scale(factor,factor);
    g.drawImage(img,0,0,w,h);
    URL.revokeObjectURL(u);
    cb(c);
  };
  img.onerror=()=>{ URL.revokeObjectURL(u); cb(null); };
  img.src=u;
}
function exportSVG(){
  App.download(safeName()+'.svg',new Blob([buildSVG()],{type:'image/svg+xml'}));
  App.toast('SVG indiriliyor');
}
function exportPNG(){
  svgToCanvas(buildSVG(),2,c=>{
    if(!c){ App.toast('PNG çıkmadı'); return; }
    c.toBlob(bl=>{
      App.download(safeName()+'.png',bl);
      App.toast('PNG indiriliyor (2×)');
    });
  });
}
function toLayer(){
  if(!window.Editor||!Editor.addImage){ App.toast('Katman eklenemedi'); return; }
  svgToCanvas(buildSVG(),2,c=>{
    if(!c){ App.toast('Katman eklenemedi'); return; }
    Editor.addImage(c);
    App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
  });
}

/* OTF: glif birimi → 1000 birim/em, y ters çevriliyor (yazı tipinde y yukarı).
   Dönüşüm özgün app.js'teki buildOtf ile birebir. Yazıcı js/otf.js. */
function exportOTF(){
  const btn=$('moOtf');
  const lbl=btn?btn.textContent:'';
  if(btn){ btn.setAttribute('disabled','true'); btn.textContent='Dökülüyor…'; }
  setTimeout(()=>{
    try{
      const UPM=1000, SC=UPM/GH;
      const glyphs=[
        {name:'.notdef',unicode:0,advanceWidth:600,rings:[]},
        {name:'space',unicode:32,advanceWidth:Math.round(SPACE*SC),rings:[]}
      ];
      Object.keys(BASE).forEach(L=>{
        const rings=ringsOf(L),bb=inkBounds(rings),ox=-bb[0]+SIDE;
        glyphs.push({
          name:OTF.glyphNameFor(L)||L,
          unicode:L.charCodeAt(0),
          advanceWidth:Math.round((bb[1]-bb[0]+SIDE*2)*SC),
          rings:rings.map(r=>r.map(p=>[(p[0]+ox)*SC,(GH-p[1])*SC]))
        });
      });
      const style=PRESET_ADI[st.preset]||st.preset;
      const buf=OTF.build({
        familyName:st.fontName||'Adsız', styleName:style, unitsPerEm:UPM,
        ascender:Math.round(UPM*0.92), descender:-Math.round(UPM*0.22),
        glyphs:glyphs
      });
      App.download(safeName()+'.otf',new Blob([buf],{type:'font/otf'}));
      App.toast('OTF indiriliyor — her yazı tipi dosyası gibi kurulur',3200);
    }catch(e){
      console.error(e);
      App.toast('OTF çıkmadı: '+e.message,4000);
    }finally{
      if(btn){ btn.removeAttribute('disabled'); btn.textContent=lbl; }
    }
  },30);
}

/* ---------------- tuval (pane) ---------------- */
function buildPane(){
  const stage=$('stage'); if(!stage)return;
  const pane=el('div','mo-pane'); pane.id='moPane'; pane.hidden=true;
  pane.innerHTML=
    '<div class="mo-wrap">'+
      '<svg id="moDefs" width="0" height="0" style="position:absolute" aria-hidden="true">'+
        '<defs id="moDefsInner"></defs></svg>'+
      '<div class="mo-cols">'+
        '<div class="mo-edcol">'+
          '<div class="mo-edhead">Glif editörü — <span id="moBadge">A</span></div>'+
          '<div class="mo-edbox"><svg id="moEdSvg" xmlns="http://www.w3.org/2000/svg"></svg></div>'+
          '<p class="mo-edout" id="moReadout">Bir düğüme tıkla, sonra sürükleyerek '+
            'yerini değiştir — ya da turuncu kenarını çekip kalemi şişir/incelt. '+
            'Tekerlekle yakınlaş, boşluğu sürükleyip kaydır.</p>'+
          '<div class="mo-nodes">'+
            '<label>X<input type="number" id="moNodeX" step="0.5" disabled></label>'+
            '<label>Y<input type="number" id="moNodeY" step="0.5" disabled></label>'+
            '<label>R<input type="number" id="moNodeR" step="0.5" min="2" disabled></label>'+
            '<button class="mo-mini" id="moAddNode" type="button" disabled '+
              'title="Bu düğümün yanına yeni bir düğüm ekle">+ Düğüm</button>'+
            '<button class="mo-mini" id="moDelNode" type="button" disabled '+
              'title="Bu düğümü kaldır">− Düğüm</button>'+
          '</div>'+
          '<div class="mo-edacts">'+
            '<button class="mo-mini" id="moReset" type="button" '+
              'title="Bu glifi özgün düğümlerine döndür">Glifi sıfırla</button>'+
            '<button class="mo-mini" id="moUndo" type="button" disabled '+
              'title="Son düzenlemeyi geri al">Geri al</button>'+
          '</div>'+
          '<p class="mo-edhint">Her düğüm kendi yarıçapını taşıyor, o yüzden kalem '+
            'kalınlığı bir kolun boyunca değişiyor. Düğüme tıkla: sürükle, '+
            'turuncu kenarını çekip şişir ya da üstten X / Y / R yaz. Sıkışık '+
            'eğrilerde düğüm ekleyip incelt. ERİME komşu damlaların ne kadar '+
            'kaynaştığını belirliyor.</p>'+
        '</div>'+
        '<div class="mo-spcol">'+
          '<div class="mo-spscroll">'+
            '<div id="moTesters"></div>'+
            '<div class="mo-addrow">'+
              '<button class="mo-mini" id="moAddBlock" type="button">+ Önizleme bloğu</button>'+
            '</div>'+
            '<div class="mo-gset">'+
              '<div class="mo-gstitle">Karakter kümesi — <span id="moCount"></span></div>'+
              '<div id="moGlyphSet"></div>'+
            '</div>'+
          '</div>'+
        '</div>'+
      '</div>'+
      '<div class="mo-acts">'+
        '<button class="mo-big" id="moSvg" type="button">SVG indir</button>'+
        '<button class="mo-big" id="moPng" type="button">PNG indir</button>'+
        '<button class="mo-big" id="moOtf" type="button">OTF indir</button>'+
        '<button class="mo-big" id="moLayer" type="button">Katmana ekle</button>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);

  defsInner=$('moDefsInner');
  testerList=$('moTesters'); glyphSetEl=$('moGlyphSet');
  edSvg=$('moEdSvg'); readout=$('moReadout'); badge=$('moBadge');
  nodeXEl=$('moNodeX'); nodeYEl=$('moNodeY'); nodeREl=$('moNodeR');
  addNodeBtn=$('moAddNode'); delNodeBtn=$('moDelNode');
  undoBtn=$('moUndo'); glyphCountEl=$('moCount');

  [nodeXEl,nodeYEl,nodeREl].forEach(e=>e.addEventListener('change',applyNodeField));
  addNodeBtn.addEventListener('click',addNode);
  delNodeBtn.addEventListener('click',deleteNode);
  undoBtn.addEventListener('click',undo);
  $('moReset').addEventListener('click',()=>{
    pushUndo(); delete letterOv[st.selected]; letterVer[st.selected]++;
    schedule(); App.toast('Glif sıfırlandı');
  });
  $('moAddBlock').addEventListener('click',()=>{
    st.blocks.push({id:++uid,text:'YENİ ÖNİZLEME BLOĞU',size:72,lh:120,tr:0.01,
      paper:false,editing:false});
    renderTesters();
  });
  $('moSvg').addEventListener('click',exportSVG);
  $('moPng').addEventListener('click',exportPNG);
  $('moOtf').addEventListener('click',exportOTF);
  $('moLayer').addEventListener('click',toLayer);

  /* tekerlekle yakınlaş: imlecin altındaki nokta yerinde kalıyor */
  edSvg.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=edSvg.getBoundingClientRect(),vb=edSvg.viewBox.baseVal;
    const mx=vb.x+(e.clientX-r.left)/r.width*vb.width;
    const my=vb.y+(e.clientY-r.top)/r.height*vb.height;
    const nz=Math.min(6,Math.max(0.6,edZoom*Math.pow(1.0016,-e.deltaY)));
    const k=edZoom/nz;
    edCx=mx+(edCx-mx)*k;
    edCy=my+(edCy-my)*k;
    edZoom=nz;
    renderEditor();
  },{passive:false});

  edSvg.addEventListener('pointerdown',e=>{
    pan={sx:e.clientX,sy:e.clientY,cx:edCx,cy:edCy};
    window.addEventListener('pointermove',onPan);
    window.addEventListener('pointerup',onPanUp);
  });
}

/* ---------------- panel ---------------- */
function slider(par,label,id,min,max,step,get,set,fmt){
  const row=el('div','ctl');
  const lab=el('label',null,label+' <span class="val"></span>');
  lab.setAttribute('for',id);
  const inp=document.createElement('input');
  inp.type='range'; inp.id=id; inp.min=min; inp.max=max; inp.step=step; inp.value=get();
  inp.className='range';
  row.appendChild(lab); row.appendChild(inp);
  par.appendChild(row);
  const upd=App.bindRange(inp,fmt);
  inp.addEventListener('input',()=>{ set(parseFloat(inp.value)); schedule(); });
  return {inp,upd};
}
const regs=[];
function dropdown(par,label,id,opts,get,set){
  const row=el('div','ctl');
  const lab=el('label',null,label);
  lab.setAttribute('for',id);
  const sel=document.createElement('select');
  sel.id=id; sel.className='sel';
  opts.forEach(o=>{
    const op=document.createElement('option');
    op.value=o.v; op.textContent=o.t;
    sel.appendChild(op);
  });
  sel.value=get();
  sel.addEventListener('change',()=>set(sel.value));
  row.appendChild(lab); row.appendChild(sel);
  par.appendChild(row);
  return sel;
}
function toggleBtn(par,label,title,get,set){
  const b=el('button','tog'+(get()?' on':''),label);
  b.type='button'; b.title=title;
  b.addEventListener('click',()=>{
    set(!get());
    b.classList.toggle('on',get());
  });
  par.appendChild(b);
  return b;
}

function buildPanel(){
  const side=$('side'); if(!side)return;
  panel=el('div','mpanel mo-panel'); panel.id='moPanel'; panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers); else side.appendChild(panel);

  /* ---- 01 yazı tipi ---- */
  const s1=block(panel,'Eriyik <small>kendi sıvı yazı tipin</small>');
  s1.appendChild(el('p','note','Soldaki editörde harfleri düğüm düğüm yoğur, '+
    'sağda numunede gör. Bitince OTF olarak indir — kurulup her yerde kullanılır.'));
  const nameRow=el('div','ctl');
  const nameLab=el('label',null,'Yazı tipinin adı');
  nameLab.setAttribute('for','moName');
  nameInput=document.createElement('input');
  nameInput.type='text'; nameInput.id='moName'; nameInput.className='txt';
  nameInput.value=st.fontName; nameInput.spellcheck=false;
  nameInput.addEventListener('input',()=>{
    st.fontName=nameInput.value||'Adsız';
    if(testerList)testerList.querySelectorAll('[data-role=name]')
      .forEach(n=>{ n.textContent=st.fontName; });
  });
  nameRow.appendChild(nameLab); nameRow.appendChild(nameInput);
  s1.appendChild(nameRow);

  dropdown(s1,'Akış durumu','moPreset',
    Object.keys(PRESETS).map(k=>({v:k,t:PRESET_ADI[k]})),
    ()=>st.preset,
    v=>{
      const p=PRESETS[v]; if(!p)return;
      st.preset=v;
      Object.keys(p).forEach(k=>{ st[k]=p[k]; });
      syncInputs(); schedule();
      App.toast('Akış durumu: '+PRESET_ADI[v]);
    });

  /* ---- 02 gövde ---- */
  const s2=block(panel,'Gövde <small>sıvının davranışı</small>');
  regs.push(slider(s2,'Kütle','moMass',0.6,1.5,0.01,()=>st.mass,v=>{st.mass=v;},
    v=>v.toFixed(2)+'×'));
  regs.push(slider(s2,'Erime','moMelt',0,40,1,()=>st.melt,v=>{st.melt=v;},
    v=>Math.round(v)));
  regs.push(slider(s2,'Gerilim','moTension',-12,8,0.5,()=>st.tension,v=>{st.tension=v;},
    v=>v.toFixed(1)));
  regs.push(slider(s2,'Titreme','moWobble',0,8,0.1,()=>st.wobble,v=>{st.wobble=v;},
    v=>v.toFixed(1)));
  regs.push(slider(s2,'Yumuşatma','moSmooth',0,4,1,()=>st.smooth,v=>{st.smooth=v;},
    v=>Math.round(v)));
  s2.appendChild(el('p','note','<b>Erime</b> komşu damlaların ne kadar kaynaştığı. '+
    '<b>Gerilim</b> eksi olunca büzüşüyor, artı olunca şişiyor. '+
    '<b>Titreme</b> yüzeyi pürüzlendiriyor.'));

  /* ---- 03 akış tohumu ---- */
  const s3=block(panel,'Akış <small>gürültünün tohumu</small>');
  const seedRow=el('div','acts');
  seedLabel=el('span','note','#'+st.seed);
  const stir=el('button','tog','Yeniden karıştır ↻');
  stir.type='button';
  stir.addEventListener('click',()=>{
    st.seed=Math.floor(Math.random()*100000);
    seedLabel.textContent='#'+st.seed;
    schedule();
  });
  seedRow.appendChild(stir); seedRow.appendChild(seedLabel);
  s3.appendChild(seedRow);
  s3.appendChild(el('p','note','Tohum yalnız titremenin desenini değiştiriyor; '+
    'yoğurduğun düğümler yerinde kalıyor.'));

  /* ---- 04 düzenleme kipi ---- */
  const s4=block(panel,'Düzenleme kipi');
  const kip=el('div','acts');
  toggleBtn(kip,'Bütün harfler','Düğüm düzenlemesini aynı indeksteki düğümü '+
    'paylaşan her harfe uygula',()=>st.globalEdit,v=>{st.globalEdit=v;});
  toggleBtn(kip,'Aynalı','Düğüm düzenlemesini dikey eksende aynala',
    ()=>st.mirror,v=>{st.mirror=v;});
  s4.appendChild(kip);
  s4.appendChild(el('p','note','<b>Bütün harfler</b> açıkken bir düğümü '+
    'oynatmak, o indeksi paylaşan bütün harfleri birden değiştiriyor — '+
    'yazı tipinin tamamını aynı anda yoğurmanın yolu.'));

  /* ---- 05 mürekkep ---- */
  const s5=block(panel,'Mürekkep');
  swatchRow=el('div','acts');
  PALETTE.forEach(c=>{
    const b=el('button','sw'+(c===st.ink?' on':''));
    b.type='button';
    b.style.background=c;
    b.title=c;
    b.addEventListener('click',()=>{
      st.ink=c;
      swatchRow.querySelectorAll('.sw').forEach(s=>s.classList.remove('on'));
      b.classList.add('on');
      repaintAllTesters(); renderGlyphSet();
    });
    swatchRow.appendChild(b);
  });
  s5.appendChild(swatchRow);

  /* ---- 06 çıktı ---- */
  const s6=block(panel,'Çıktı');
  s6.appendChild(el('p','note','<b>OTF</b> çalışan bir yazı tipi dosyası: '+
    'A–Z, 0–9 ve altı noktalama işareti. Küçük harf yok — yazarken büyük '+
    'harfe çevirmek gerekiyor. SVG ve PNG ilk numune bloğunu basıyor.'));
  s6.appendChild(el('p','note','POSTER\'ın OTF yazıcısı kendisinin '+
    '(<code>js/otf.js</code>): özgün araç bir CDN kitaplığı kullanıyordu, '+
    'biz dışarıdan kitaplık çekmiyoruz.'));
}

function syncInputs(){
  regs.forEach(r=>{
    const id=r.inp.id;
    const v=({moMass:st.mass,moMelt:st.melt,moTension:st.tension,
              moWobble:st.wobble,moSmooth:st.smooth})[id];
    if(v!=null)App.setRange(r.inp,v);
  });
  const sel=$('moPreset'); if(sel)sel.value=st.preset;
  if(nameInput)nameInput.value=st.fontName;
  if(seedLabel)seedLabel.textContent='#'+st.seed;
}

/* ---------------- kurulum ---------------- */
function build(){
  if(built)return;
  built=true;
  buildPane();
  buildPanel();
  refreshDefs();
  renderTesters();
  renderGlyphSet();
  renderEditor();
  if(glyphCountEl)glyphCountEl.textContent=Object.keys(BASE).length+' glif';
}

function sync(tool){
  if(!built){
    if(tool!=='molten')return;
    build();
  }
  const on=tool==='molten';
  const pane=$('moPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    schedule();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
  }
}

window.Molten={sync,
  get state(){return st;},
  /* testler için: motor ve model parçaları doğrudan çağrılabilsin */
  _build:build,_rings:ringsOf,_chains:chainsOf,_eff:effNodes,_flat:FLAT,
  _mirror:MIRROR,_svg:buildSVG,_d:ringsToD,_bounds:inkBounds,
  _add:addNode,_del:deleteNode,_undo:undo,_select:selectLetter,
  _commit:commitLetterNodes,_range:chainRangeOf,_over:setOverride,
  _push:pushUndo,_cache:()=>cache,
  _set:o=>{Object.assign(st,o);cache={};refreshDefs();renderTesters();
           renderGlyphSet();renderEditor();syncInputs();},
  /* Testler icin tam sifirlama. Gerekli, cunku gecersiz kilma haritalari ve
     FLAT YERINDE degisiyor (dugum ekleme/silme tabani pisiriyor): bir testin
     turu digerine sizar. Halo'nun dersi — bkz. tools/marfo/KUYRUK.md. */
  _reset:()=>{
    globalOv={}; letterOv={}; undoStack=[]; globalVer++;
    Object.keys(BASE).forEach(L=>{
      const nodes=[],lens=[];
      BASE[L].forEach(c=>{ lens.push(c.length); c.forEach(n=>nodes.push(n.slice())); });
      FLAT[L]={nodes,lens};
      MIRROR[L]=computeMirrorMap(L);
      letterVer[L]++;
    });
    cache={};
    Object.assign(st,PRESETS.liquid,{seed:5,preset:'liquid',selected:'A',
      activeNode:-1,globalEdit:false,mirror:false,ink:PALETTE[0]});
    refreshDefs();renderGlyphSet();renderEditor();syncInputs();
  },
  _presets:PRESETS,_palette:PALETTE,_sets:SETS,_consts:{GH,GW,SIDE,SPACE,VB_Y0,VB_H}};
})();
