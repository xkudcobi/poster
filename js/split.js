/* POSTER — Split Type: her harf kendi hücresini doldurur, hücreler sırayla renk değiştirir.
   İlham: ceyhunpasaoglu.com/playground "split type" (özgün uygulama; kod kopyalanmadı,
   davranış ölçülerek birebir eşlendi).

   Yerleşim: satır sayısı kadar yatay bant, her bantta harf sayısı kadar eşit sütun.
   Hücre sınırları tam sayıya yuvarlanır — komşu hücreler arasında dikiş kalmaz.
   Renk sırası (g) tüm hücreler boyunca sürer, satır sonunda sıfırlanmaz; boşluk da bir hücredir.

   Harf yerleşimi hücrenin %5 içine çekilmiş kutusuna göre yapılır ve üç yol vardır:
   - ince harfler (l I i j ı ł |): 15° döndürülüp oranı korunarak sığdırılır, yoksa
     tek çizgiye dönüp hücreyi dolduramazlar
   - noktalama ve simgeler: "H" referans kutusunun %70'i kadar, ortalanır
   - diğerleri: mürekkep kutusu yatay ve dikey ayrı ayrı esnetilerek kutuyu tam doldurur */
(function(){
const mc=document.createElement('canvas').getContext('2d');
const mcache=new Map();

const PADDING=.05;          /* hücrenin her kenarından boş pay */
const THIN_ANGLE=Math.PI/12;/* ince harflerin eğimi (15°) */
const THIN_CHARS='lIijıł|';
const PUNCT_SCALE=.7;
const PUNCT=/[\p{P}\p{S}]/u;
const SPACE=/\s/;
const isThin=ch=>THIN_CHARS.includes(ch.normalize('NFD')[0]);

const linesOf=L=>String(L.text==null?'':L.text).split('\n');
const cellsOf=s=>Array.from(s);
/* ölçüm ve çizim aynı puntoda yapılır: ızgaraya oturma puntoya göre değiştiği için
   ölçüp başka boyda çizmek harfi hücreden birkaç piksel kısa bırakıyor */
const REF=300;
const fontOf=L=>`${L.italic?'italic ':''}${L.weight} ${REF}px "${L.font}"`;

/* harfin mürekkep kutusu — REF puntosundaki ham değerler */
function metrics(L,ch){
  const key=L.font+'|'+L.weight+'|'+(L.italic?1:0)+'|'+ch;
  let m=mcache.get(key);if(m)return m;
  mc.font=fontOf(L);
  mc.textBaseline='alphabetic';mc.textAlign='left';
  const t=mc.measureText(ch);
  m={w:t.actualBoundingBoxRight+t.actualBoundingBoxLeft,
     h:t.actualBoundingBoxAscent+t.actualBoundingBoxDescent,
     left:t.actualBoundingBoxLeft,asc:t.actualBoundingBoxAscent};
  mcache.set(key,m);return m;
}
function dropCache(){mcache.clear();}

/* hücre dikdörtgenleri: (0,0)-(L.w,L.h) kutusu içinde, kenarlar tam sayı */
function layout(L){
  const lines=linesOf(L),rows=Math.max(1,lines.length);
  const gap=Math.max(0,L.gap||0),W=L.w,H=L.h;
  const band=(H-gap*(rows-1))/rows;
  const out=[];let g=0;
  for(let r=0;r<rows;r++){
    const y0=Math.round(r*(band+gap)),y1=Math.round(r*(band+gap)+band);
    const chars=cellsOf(lines[r]),n=chars.length,cells=[];
    if(n){
      const cw=(W-gap*(n-1))/n;
      for(let i=0;i<n;i++){
        const x0=Math.round(i*(cw+gap)),x1=Math.round(i*(cw+gap)+cw);
        cells.push({ch:chars[i],x:x0,y:y0,w:x1-x0,h:y1-y0,k:g++});
      }
    }
    out.push({y:y0,h:y1-y0,cells,empty:!n,g});
  }
  return{rows:out,n:rows};
}

/* sıra numarası: hücre bazlı (özgün), satır bazlı ya da sabit */
function altIndex(L,ri,k){return L.alt==='row'?ri:L.alt==='none'?0:k;}
function colors(L,idx){
  let inv=(idx&1)===1;
  if(L.swap)inv=!inv;
  return inv?{bg:L.c2,ink:L.c1}:{bg:L.c1,ink:L.c2};
}
/* boş satırın zemini: son harften devam eder */
function emptyBg(L,ri,g){
  const idx=L.alt==='row'?ri:L.alt==='none'?0:(g!==0&&g%2===0?0:1);
  return colors(L,idx).bg;
}

/* bir harfin hücre içindeki yerleşimi — çizim ve SVG ortak kullanır.
   döndürdüğü dizi: {rot, sx, sy, tx, ty, ox, oy} — tx,ty taşıma; ox,oy fillText noktası */
function place(L,ch,x,y,w,h,fitMode){
  if(SPACE.test(ch))return null;
  const m=metrics(L,ch);
  if(!(m.w>0&&m.h>0))return null;
  const p=Math.max(0,Math.min(.45,L.pad==null?PADDING:L.pad/100));
  const bx=x+w*p,by=y+h*p,bw=w*(1-2*p),bh=h*(1-2*p);
  if(isThin(ch)){
    /* eğik kutusu padli hücreye sığacak en büyük oranlı ölçek */
    const ca=Math.abs(Math.cos(THIN_ANGLE)),sa=Math.abs(Math.sin(THIN_ANGLE));
    const s=Math.min(bw/(m.w*ca+m.h*sa),bh/(m.w*sa+m.h*ca));
    return{rot:THIN_ANGLE,sx:s,sy:s,tx:bx+bw/2,ty:by+bh/2,ox:-m.w/2+m.left,oy:-m.h/2+m.asc};
  }
  if(PUNCT.test(ch)){
    /* tam boy bir "H"nin kutusuna göre orantılı, ortalanmış */
    const ref=metrics(L,'H');
    if(ref.w>0&&ref.h>0){
      const s=Math.min(bw/ref.w,bh/ref.h)*PUNCT_SCALE;
      return{rot:0,sx:s,sy:s,tx:bx+bw/2-m.w*s/2+m.left*s,ty:by+(bh-ref.h*s)/2+ref.asc*s,ox:0,oy:0};
    }
  }
  let sx=bw/m.w,sy=bh/m.h;
  if(fitMode==='fit'){const s=Math.min(sx,sy);sx=sy=s;}
  return{rot:0,sx,sy,tx:bx+(bw-m.w*sx)/2,ty:by+(bh-m.h*sy)/2,ox:m.left,oy:m.asc};
}

function draw(x,L){
  const lay=layout(L),ox=-L.w/2,oy=-L.h/2,fit=L.fit||'fill';
  lay.rows.forEach((row,ri)=>{
    if(row.empty){
      x.fillStyle=emptyBg(L,ri,row.g);x.fillRect(ox,oy+row.y,L.w,row.h);return;
    }
    row.cells.forEach(c=>{
      const col=colors(L,altIndex(L,ri,c.k));
      const cx=ox+c.x,cy=oy+c.y;
      x.save();
      x.beginPath();x.rect(cx,cy,c.w,c.h);x.clip();
      x.fillStyle=col.bg;x.fillRect(cx,cy,c.w,c.h);
      const g=place(L,c.ch,cx,cy,c.w,c.h,fit);
      if(g){
        x.translate(g.tx,g.ty);
        if(g.rot)x.rotate(g.rot);
        x.scale(g.sx,g.sy);
        x.font=fontOf(L);x.textBaseline='alphabetic';x.textAlign='left';
        x.fillStyle=col.ink;
        x.fillText(c.ch,g.ox,g.oy);
      }
      x.restore();
    });
  });
}

/* SVG dışa aktarma: gerçek vektör — hücre dikdörtgeni + aynı dönüşümle harf */
function svg(L,esc){
  const lay=layout(L),ox=-L.w/2,oy=-L.h/2,fit=L.fit||'fill',out=[];
  const n=v=>(Math.round(v*1000)/1000);
  const style=`font-family:'${L.font}';font-weight:${L.weight};${L.italic?'font-style:italic;':''}font-size:${REF}px`;
  lay.rows.forEach((row,ri)=>{
    if(row.empty){
      out.push(`<rect x="${n(ox)}" y="${n(oy+row.y)}" width="${n(L.w)}" height="${n(row.h)}" fill="${emptyBg(L,ri,row.g)}"/>`);
      return;
    }
    row.cells.forEach(c=>{
      const col=colors(L,altIndex(L,ri,c.k));
      const cx=ox+c.x,cy=oy+c.y;
      out.push(`<rect x="${n(cx)}" y="${n(cy)}" width="${n(c.w)}" height="${n(c.h)}" fill="${col.bg}"/>`);
      const g=place(L,c.ch,cx,cy,c.w,c.h,fit);
      if(g){
        const tr=`translate(${n(g.tx)} ${n(g.ty)})`+(g.rot?` rotate(${n(g.rot*180/Math.PI)})`:'')+` scale(${n(g.sx)} ${n(g.sy)})`;
        out.push(`<g transform="${tr}"><text x="${n(g.ox)}" y="${n(g.oy)}" style="${style}" fill="${col.ink}" xml:space="preserve">${esc(c.ch)}</text></g>`);
      }
    });
  });
  return out.join('');
}

/* katmanda kullanılan harfler — SVG yazı tipi altkümesi için ("H" referans olarak gerekir) */
function chars(L){
  const s=new Set(cellsOf(linesOf(L).join('')).filter(ch=>!SPACE.test(ch)));
  if([...s].some(ch=>PUNCT.test(ch)))s.add('H');
  return s;
}

window.Split={layout,draw,svg,chars,dropCache,metrics,place};
})();
