/* POSTER — proje dosyası (.poster) ve SVG dışa aktarma.
   .poster: görselleri de içine gömen tek bir JSON. SVG: metin ve temel şekiller gerçek
   vektör (yazı tipi dosyası gömülü), desen / görsel / doku gömülü raster. */
(function(){
const VER=2;
const MAXPROJ=4*1024*1024;   /* 4 MB üstü proje için uyarı */

/* ---------- kaydet ---------- */
function canvasData(c){return c.toDataURL('image/png');}
function serialize(){
  const imgs={},ref=c=>{
    if(!c)return null;
    const id=Doc.bid(c);
    if(!imgs[id])imgs[id]={d:canvasData(c),n:c._name||'',w:c.width,h:c.height};
    return id;
  };
  const layers=Doc.layers.map(L=>{
    const o={};
    for(const k in L){
      if(k==='src'||k==='cut'||k==='matte')continue;
      o[k]=L[k];
    }
    if(L.adj)o.adj=Object.assign({},L.adj);
    if(L.fxC)o.fxC=L.fxC.slice();
    if(L.crop)o.crop=Object.assign({},L.crop);
    if(L.glyphs)o.glyphs=JSON.parse(JSON.stringify(L.glyphs));
    if(L.mot)o.mot=Object.assign({},L.mot);
    if(L.type==='image'){o.src=ref(L.src);o.cut=ref(L.cut);o.matte=ref(L.matte);}
    return o;
  });
  return JSON.stringify({
    app:'POSTER',v:VER,saved:new Date().toISOString(),
    doc:{w:Doc.w,h:Doc.h,bg:Doc.bg,transparent:Doc.transparent,pal:Doc.pal.slice(),
      grain:Doc.grain,glitch:Doc.glitch,seed:Doc.seed,tplName:Doc.tplName||null,
      outK:Out.current||null,safe:!!Doc.safe},
    outs:Out.geos,layers,images:imgs
  });
}
function save(){
  let json;
  try{json=serialize();}catch(e){console.error(e);App.toast('Proje hazırlanamadı');return;}
  const blob=new Blob([json],{type:'application/json'});
  App.download(App.stamp('poster')+'.poster',blob);
  const mb=blob.size/1048576;
  if(blob.size>MAXPROJ)App.toast(`Proje kaydedildi — ${mb.toFixed(1)} MB (büyük: gömülü görseller)`,4000);
  else App.toast(`Proje kaydedildi — ${mb.toFixed(2)} MB`);
}

/* ---------- aç ---------- */
function dataToCanvas(d,name){
  return new Promise((res,rej)=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.getContext('2d').drawImage(img,0,0);c._name=name||'';Doc.bid(c);res(c);
    };
    img.onerror=rej;img.src=d;
  });
}
async function load(json){
  const P=JSON.parse(json);
  if(!P||P.app!=='POSTER'||!Array.isArray(P.layers))throw new Error('Bu bir POSTER proje dosyası değil');
  const map={};
  const ids=Object.keys(P.images||{});
  for(const id of ids){
    const im=P.images[id];
    try{map[id]=await dataToCanvas(im.d,im.n);}catch(_){map[id]=null;}
  }
  const layers=P.layers.map(o=>{
    const L=Object.assign({},o);
    if(L.type==='image'){
      L.src=map[o.src]||null;L.cut=map[o.cut]||null;L.matte=map[o.matte]||null;
      if(!L.src)return null;
    }
    if(L.type==='text'){L._lay=null;L._run=null;}
    return L;
  }).filter(Boolean);
  const d=P.doc||{};
  Object.assign(Doc,{
    w:d.w||1080,h:d.h||1350,bg:d.bg||'#0E0E0E',transparent:!!d.transparent,
    pal:(d.pal||Doc.PALETTES[0]).slice(),grain:d.grain||0,glitch:d.glitch||0,
    seed:d.seed||7,tplName:d.tplName||null,safe:!!d.safe,layers
  });
  Out.reset();
  if(P.outs)for(const k in P.outs)Out.geos[k]=P.outs[k];
  Out.current=d.outK||null;Doc.outK=d.outK||null;
  layers.forEach(L=>{if(L.type==='text')Doc.syncText(L,true);});
  return layers.length;
}
function open(){
  const inp=document.createElement('input');
  inp.type='file';inp.accept='.poster,application/json,.json';
  inp.onchange=()=>{
    const f=inp.files&&inp.files[0];if(!f)return;
    const r=new FileReader();
    r.onload=()=>{
      load(String(r.result)).then(n=>{
        Doc.commit();Editor.afterOpen();
        App.toast(`Proje açıldı — ${n} katman`);
      },e=>{console.error(e);App.toast(e.message||'Proje açılamadı');});
    };
    r.onerror=()=>App.toast('Dosya okunamadı');
    r.readAsText(f);
  };
  inp.click();
}

/* ---------- SVG ---------- */
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const num=n=>Math.abs(n)<1e-6?0:+n.toFixed(3);
const BASIC=new Set(['rect','ellipse','triangle','star','ring','arch']);

/* kullanılan yazı tiplerini Google Fonts'tan indir, yalnızca gereken alt kümeleri göm */
function usedFonts(){
  const m=new Map();
  for(const L of Doc.layers){
    if(!L.visible||(L.type!=='text'&&L.type!=='split'))continue;
    const k=L.font+'|'+L.weight+'|'+(L.italic?1:0);
    if(!m.has(k))m.set(k,{font:L.font,weight:L.weight,italic:!!L.italic,chars:new Set()});
    const src=L.type==='split'?(window.Split?Split.chars(L):[]):Doc.textOf(L);
    for(const ch of src)m.get(k).chars.add(ch.codePointAt(0));
  }
  return[...m.values()];
}
function gfUrls(f){
  const n=f.font.replace(/ /g,'+');
  const a=[];
  if(f.italic)a.push(`https://fonts.googleapis.com/css2?family=${n}:ital,wght@1,${f.weight}`);
  a.push(`https://fonts.googleapis.com/css2?family=${n}:wght@${f.weight}`);
  a.push(`https://fonts.googleapis.com/css2?family=${n}`);
  return a;
}
function inRanges(ranges,codes){
  if(!ranges.length)return true;
  for(const c of codes)for(const r of ranges)if(c>=r[0]&&c<=r[1])return true;
  return false;
}
function parseRanges(s){
  if(!s)return[];
  return s.split(',').map(t=>t.trim()).map(t=>{
    let m=/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i.exec(t);
    if(!m)return null;
    if(m[1].indexOf('?')>=0){
      const lo=parseInt(m[1].replace(/\?/g,'0'),16),hi=parseInt(m[1].replace(/\?/g,'F'),16);
      return[lo,hi];
    }
    const lo=parseInt(m[1],16);
    return[lo,m[2]?parseInt(m[2],16):lo];
  }).filter(Boolean);
}
/* ag yavas ya da erisilemezse gomme asamasi askida kalmasin */
function timeout(ms){
  try{if(AbortSignal&&AbortSignal.timeout)return AbortSignal.timeout(ms);}catch(_){}
  const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal;
}
async function fontFaces(){
  const list=usedFonts(),out=[];
  for(const f of list){
    let css=null;
    for(const u of gfUrls(f)){
      try{
        const r=await fetch(u,{signal:timeout(7000)});
        if(r.ok){css=await r.text();break;}
      }catch(_){}
    }
    if(!css)continue;
    const blocks=css.match(/@font-face\s*\{[^}]*\}/g)||[];
    for(const b of blocks){
      const url=(/src:[^;]*url\(([^)]+)\)[^;]*format\(['"]woff2['"]\)/.exec(b)||[])[1];
      if(!url)continue;
      const ranges=parseRanges((/unicode-range:\s*([^;}]+)/.exec(b)||[])[1]);
      if(!inRanges(ranges,f.chars))continue;
      const style=/font-style:\s*italic/.test(b)?'italic':'normal';
      const weight=(/font-weight:\s*([^;}]+)/.exec(b)||[])[1]||f.weight;
      try{
        const r=await fetch(url.replace(/['"]/g,''),{signal:timeout(9000)});
        if(!r.ok)continue;
        const buf=new Uint8Array(await r.arrayBuffer());
        let bin='';
        for(let i=0;i<buf.length;i+=0x8000)bin+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));
        out.push(`@font-face{font-family:'${f.font}';font-style:${style};font-weight:${weight.trim()};`+
          `src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`);
      }catch(_){}
    }
  }
  return out;
}

function layerTransform(L){
  const p=[`translate(${num(L.x)} ${num(L.y)})`];
  if(L.rot)p.push(`rotate(${num(L.rot*180/Math.PI)})`);
  if(L.flipX||L.flipY)p.push(`scale(${L.flipX?-1:1} ${L.flipY?-1:1})`);
  return p.join(' ');
}
function common(L){
  const a=[];
  if(L.opacity<1)a.push(`opacity="${num(L.opacity)}"`);
  const st=[];
  if(L.blend&&L.blend!=='source-over')st.push('mix-blend-mode:'+L.blend.replace('source-over','normal'));
  if(st.length)a.push(`style="${st.join(';')}"`);
  if(L.shadow>0)a.push(`filter="url(#sh${Math.round(L.shadow)})"`);
  return a.join(' ');
}
function shapePath(L){
  const w=L.w,h=L.h;
  switch(L.kind){
    case'rect':{
      const r=Math.min(w,h)/2*L.radius/100;
      return`<rect x="${num(-w/2)}" y="${num(-h/2)}" width="${num(w)}" height="${num(h)}"${r?` rx="${num(r)}"`:''} fill="${L.fill}"/>`;
    }
    case'ellipse':return`<ellipse cx="0" cy="0" rx="${num(w/2)}" ry="${num(h/2)}" fill="${L.fill}"/>`;
    case'triangle':return`<path d="M0 ${num(-h/2)}L${num(w/2)} ${num(h/2)}L${num(-w/2)} ${num(h/2)}Z" fill="${L.fill}"/>`;
    case'star':{
      const n=5,inner=.45,p=[];
      for(let i=0;i<n*2;i++){
        const r=i%2?inner:1,a=-Math.PI/2+i*Math.PI/n;
        p.push(`${i?'L':'M'}${num(Math.cos(a)*r*w/2)} ${num(Math.sin(a)*r*h/2)}`);
      }
      return`<path d="${p.join('')}Z" fill="${L.fill}"/>`;
    }
    case'ring':{
      const t=Math.max(.02,(L.radius||30)/100)*Math.min(w,h)/2;
      const rx=w/2,ry=h/2,ix=Math.max(0,rx-t),iy=Math.max(0,ry-t);
      const e=(cx,cy,a,b)=>`M${num(cx-a)} ${num(cy)}a${num(a)} ${num(b)} 0 1 0 ${num(2*a)} 0a${num(a)} ${num(b)} 0 1 0 ${num(-2*a)} 0Z`;
      return`<path d="${e(0,0,rx,ry)}${e(0,0,ix,iy)}" fill="${L.fill}" fill-rule="evenodd"/>`;
    }
    case'arch':{
      const r=w/2,top=-h/2+r;
      return`<path d="M${num(-w/2)} ${num(h/2)}L${num(-w/2)} ${num(top)}A${num(r)} ${num(r)} 0 0 1 ${num(w/2)} ${num(top)}L${num(w/2)} ${num(h/2)}Z" fill="${L.fill}"/>`;
    }
  }
  return'';
}
function textSVG(L){
  const lay=Doc.layoutText(L),fam=`'${L.font}'`;
  const fill=L.color,sw=Glyph.strokeW(L),infl=(L.inflate||0)/100;
  const anchor=L.align==='left'?'start':L.align==='right'?'end':'middle';
  const ax=L.align==='left'?-L.w/2:L.align==='right'?L.w/2:0;
  const fontAttr=`font-family="${esc(fam)}" font-size="${num(L.size)}" font-weight="${L.weight}"`+
    (L.italic?' font-style="italic"':'');
  const paint=(mode)=>{
    if(mode==='outline')return`fill="none" stroke="${fill}" stroke-width="${num(sw)}"`;
    if(infl>0)return`fill="${fill}" stroke="${fill}" stroke-width="${num(Glyph.inflateW(L,infl))}" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke"`;
    return`fill="${fill}"`;
  };
  /* harf düzeyi etkin: her harfi ayrı konumlandır */
  if(Glyph.active(L)){
    const r=Glyph.run(L),out=[];
    for(const ln of r.lines){
      const mode=L.style==='mix'?(ln.li%2?'outline':'fill'):L.style;
      for(const g of ln.chars){
        if(g.ch===' ')continue;
        const p=Glyph.place(L,g,ln,null,r.total);
        const tr=[`translate(${num(p.cx)} ${num(p.cy)})`];
        if(p.rot)tr.push(`rotate(${num(p.rot*180/Math.PI)})`);
        if(p.sc!==1)tr.push(`scale(${num(p.sc)})`);
        out.push(`<g transform="${tr.join(' ')}"><text x="0" y="0" text-anchor="middle" ${fontAttr} ${paint(mode)}>${esc(g.ch)}</text></g>`);
      }
    }
    return out.join('');
  }
  const ls=L.track?` letter-spacing="${num(L.track*L.size)}"`:'';
  return lay.lines.map((ln,i)=>{
    const mode=L.style==='mix'?(i%2?'outline':'fill'):L.style;
    const y=-L.h/2+i*lay.lh+lay.base;
    return`<text x="${num(ax)}" y="${num(y)}" text-anchor="${anchor}"${ls} ${fontAttr} ${paint(mode)}>${esc(ln)}</text>`;
  }).join('');
}
/* bir katmanı tek başına raster olarak göm */
function rasterLayer(L,s){
  const W=Math.round(Doc.w*s),H=Math.round(Doc.h*s);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  Doc.render(c.getContext('2d'),s,0,0,W,H,{transparent:true,only:L.id,full:true});
  return`<image x="0" y="0" width="${Doc.w}" height="${Doc.h}" href="${canvasData(c)}" preserveAspectRatio="none"/>`;
}
function grainImage(s){
  const W=Math.round(Doc.w*s),H=Math.round(Doc.h*s);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  FX.grain(c.getContext('2d'),W,H,Doc.grain*.5);
  return`<image x="0" y="0" width="${Doc.w}" height="${Doc.h}" href="${canvasData(c)}" preserveAspectRatio="none"/>`;
}
async function buildSVG(){
  const s=Math.min(2,4096/Math.max(Doc.w,Doc.h));
  const faces=await fontFaces();
  const body=[],shadows=new Set();
  /* glitch tüm bileşiği piksel düzeyinde bozar: ayrıştırılamaz, tek raster olarak göm */
  if(Doc.glitch>0){
    const c=Doc.exportCanvas(s,Doc.transparent);
    body.push(`<image x="0" y="0" width="${Doc.w}" height="${Doc.h}" href="${canvasData(c)}" preserveAspectRatio="none"/>`);
  }else{
    for(const L of Doc.layers){
      if(!L.visible)continue;
      if(L.shadow>0)shadows.add(Math.round(L.shadow));
      let inner=null;
      /* mürekkep efekti piksel düzeyinde: vektöre ayrıştırılamaz, raster olarak gömülür */
      const inked=window.Bleed&&Bleed.active(L);
      if(inked)inner=null;
      else if(L.type==='text')inner=textSVG(L);
      else if(L.type==='shape'&&BASIC.has(L.kind))inner=shapePath(L);
      else if(L.type==='split'&&window.Split)inner=Split.svg(L,esc);
      if(inner!=null){
        body.push(`<g transform="${layerTransform(L)}" ${common(L)}>${inner}</g>`);
      }else{
        body.push(`<g ${common(L).replace(/filter="[^"]*"/,'')}>${rasterLayer(L,s)}</g>`);
      }
    }
    if(Doc.grain>0)body.push(grainImage(s));
  }
  const defs=[];
  if(faces.length)defs.push(`<style>${faces.join('')}</style>`);
  defs.push(`<clipPath id="page"><rect x="0" y="0" width="${Doc.w}" height="${Doc.h}"/></clipPath>`);
  for(const sh of shadows){
    defs.push(`<filter id="sh${sh}" x="-50%" y="-50%" width="200%" height="200%">`+
      `<feDropShadow dx="0" dy="${num(sh*.25)}" stdDeviation="${num(sh*.3)}" flood-color="rgba(0,0,0,${num(Math.min(.85,.25+sh/150))})"/></filter>`);
  }
  const bg=Doc.transparent?'':`<rect x="0" y="0" width="${Doc.w}" height="${Doc.h}" fill="${Doc.bg}"/>`;
  return`<?xml version="1.0" encoding="UTF-8"?>\n`+
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" `+
    `width="${Doc.w}" height="${Doc.h}" viewBox="0 0 ${Doc.w} ${Doc.h}">\n`+
    `<defs>${defs.join('')}</defs>\n${bg}\n<g clip-path="url(#page)">\n${body.join('\n')}\n</g>\n</svg>\n`;
}
async function exportSVG(){
  App.toast('SVG hazırlanıyor — yazı tipleri gömülüyor…',2500);
  Motion.prog(.1,'SVG hazırlanıyor…');
  try{
    const svg=await buildSVG();
    Motion.prog(null);
    App.download(App.stamp('poster')+'.svg',new Blob([svg],{type:'image/svg+xml'}));
    const raster=Doc.layers.filter(L=>L.visible&&(L.type==='image'||(L.type==='shape'&&!BASIC.has(L.kind))||
      (L.type==='split'&&!window.Split)||(window.Bleed&&Bleed.active(L)))).length;
    App.toast(`SVG indirildi${raster?` — ${raster} katman gömülü raster`:' — tamamen vektör'}`,3500);
  }catch(e){
    Motion.prog(null);console.error(e);App.toast('SVG oluşturulamadı');
  }
}

window.Proj={serialize,save,load,open,exportSVG,buildSVG};
})();
