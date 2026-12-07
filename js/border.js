/* POSTER — çerçeve: fotoğrafın ya da videonun etrafına çizgi işi süsleme çizer.
   25 çerçeve biçimi, hepsi tek bir Path2D'ye kuruluyor; sonra tek konturla basılıyor.

   Dışarıdan birebir taşınan bir araç (sahibinin izniyle, 2026-12-07).
   Özgün kaynak, motor sökümü ve doğrulama kaydı depo içindeki taşıma notlarında.

   Özgün kaynak küçültülmüştü (tek satır, tek harfli adlar). Burada adlar açıldı ve
   bölümlere ayrıldı; **bütün sayılar, çağrı sırası ve matematik harfi harfine aynı**.
   Doğrulama: tools/mkbordertest.py özgün sayfayı ve bu taşımayı aynı tarayıcıda
   yan yana çizip 25 biçimi piksel piksel karşılaştırıyor.

   Özgünde ölü kalmış üç parça alınmadı (hiçbir yerden çağrılmıyorlardı):
     et / Re  — başlık + künye yazan metin katmanı; sayfada title/sub/credits
                alanları yok, yani hiç çalışmıyordu. Bu yüzden çerçeve motoru
                hiçbir yazı tipine bağlı değil.
     ue       — dikey yaprak dizisi.

   Çizim mimarisi — neden doğrudan ctx'e çizilmiyor:
     Süslemeler simetrik. Bir köşeyi bir kez tanımlayıp dört köşeye (quad),
     iki yana (mirrorX) ya da köşegen üzerinden (mirrorDiag) yansıtmak için
     çizim çağrıları bir "lavabo"ya (sink) akıtılıyor: her yansıma ayrı bir
     Path2D'ye çizilip DOMMatrix ile ana yola ekleniyor. Böylece biçim
     tanımları tek köşe üzerinden yazılabiliyor.

   Ad çakışması yok: $, st, render, pt, norm burada yereldir. */
(function(){
const $=id=>document.getElementById(id);

/* ---------------- sabitler ---------------- */
const SIZES=[
  {v:'1080x1350',t:'Gönderi 4:5'},{v:'1080x1440',t:'3:4'},
  {v:'1080x1920',t:'Hikâye'},{v:'1920x1080',t:'Geniş'}
];
/* özgün palet, aynı sıra ve aynı kodlar */
const COLORS=[
  ['buz mavisi','#c9f0ff'],['beyaz','#ffffff'],['açık pembe','#ffc4de'],
  ['misket limonu','#d4ff6b'],['siyah','#111111']
];

const st={w:1080,h:1350,style:'acanthus',color:'#c9f0ff',hollow:true,glow:true,
  weight:.8,film:true,img:null,zoom:1,px:0,py:0};

/* ---------------- vektör yardımcıları ---------------- */
const pt=(x,y)=>({x,y});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const norm=v=>{const n=Math.hypot(v.x,v.y)||1;return{x:v.x/n,y:v.y/n};};

/* ---------------- temel çizim parçaları ---------------- */

/* sarmal: p noktasından başlayıp içe kıvrılan kıvrım.
   dir = o noktadaki teğet, side = hangi yana kıvrılacağı (±1),
   r = ilk yarıçap, turns = kaç tur (öntanımlı 1.25). */
function spiral(ctx,p,dir,side,r,turns=1.25){
  if(r<=0)return;
  dir=norm(dir);
  const perp={x:-dir.y*side,y:dir.x*side};
  const c={x:p.x+perp.x*r,y:p.y+perp.y*r};
  const a0=Math.atan2(p.y-c.y,p.x-c.x);
  const sgn=Math.sign((p.x-c.x)*dir.y-(p.y-c.y)*dir.x)||1;
  const STEPS=60,total=turns*Math.PI*2;
  ctx.moveTo(p.x,p.y);
  for(let i=1;i<=STEPS;i++){
    const t=i/STEPS,ang=a0+sgn*total*t,rr=r*(1-.78*t);
    ctx.lineTo(c.x+Math.cos(ang)*rr,c.y+Math.sin(ang)*rr);
  }
}
/* asma: bir bezier yayı, iki ucunda birer sarmal.
   r0/r1 = uç sarmallarının yarıçapı (0 = sarmal yok), side0/side1 = kıvrım yönü. */
function vine(ctx,p0,c1,c2,p3,r0=0,side0=1,r1=0,side1=1,turns){
  ctx.moveTo(p0.x,p0.y);
  ctx.bezierCurveTo(c1.x,c1.y,c2.x,c2.y,p3.x,p3.y);
  spiral(ctx,p0,sub(p0,c1),side0,r0,turns);
  spiral(ctx,p3,sub(p3,c2),side1,r1,turns);
}
/* içten boşluklu dikdörtgen çerçeve çizgisi */
function frameRect(ctx,w,h,inset){ctx.rect(inset,inset,w-2*inset,h-2*inset);}
/* nokta (küçük dolu daire) */
function dot(ctx,x,y,r){ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,7);}
/* yaprak: iki yay ile kapanan mekik */
function leaf(ctx,p,dir,len,wide){
  const d=norm(dir),perp=pt(-d.y,d.x);
  const tip=pt(p.x+d.x*len,p.y+d.y*len);
  ctx.moveTo(p.x,p.y);
  ctx.bezierCurveTo(
    p.x+d.x*len*.3+perp.x*wide,p.y+d.y*len*.3+perp.y*wide,
    tip.x-d.x*len*.2+perp.x*wide*.4,tip.y-d.y*len*.2+perp.y*wide*.4,
    tip.x,tip.y);
  ctx.bezierCurveTo(
    tip.x-d.x*len*.2-perp.x*wide*.4,tip.y-d.y*len*.2-perp.y*wide*.4,
    p.x+d.x*len*.3-perp.x*wide,p.y+d.y*len*.3-perp.y*wide,
    p.x,p.y);
}
/* birim ölçekli koordinat üreteci: (a,b) → (a*u*k, b*u*k) */
const scaler=(u,k)=>(a,b)=>pt(a*u*k,b*u*k);

/* ---------------- köşe ve kenar süsleri ---------------- */

/* tendril köşesi: üç kola ayrılan sarmal demeti + üç tohum */
function cornerScroll(ctx,u,k=1){
  const e=(a,b)=>pt(a*u*k,b*u*k);
  vine(ctx,e(1.1,1.1),e(2.6,.4),e(4.6,.5),e(6.2,1.3),0,1,.55*u*k,1);
  vine(ctx,e(1.1,1.1),e(.4,2.6),e(.5,4.6),e(1.3,6.2),0,1,.55*u*k,-1);
  vine(ctx,e(1.1,1.1),e(2,2),e(3.6,2.2),e(3.4,3.4),0,1,.7*u*k,1,1.5);
  vine(ctx,e(2.4,1.05),e(2.9,1.9),e(4.6,2.1),e(4.9,1.4),0,1,.32*u*k,-1);
  vine(ctx,e(1.05,2.4),e(1.9,2.9),e(2.1,4.6),e(1.4,4.9),0,1,.32*u*k,1);
  vine(ctx,e(3.1,2.9),e(4.4,3.6),e(4.6,4.8),e(3.6,5),0,1,.4*u*k,1);
  [[5.2,2.7],[2.7,5.2],[4.3,4.3]].forEach(([a,b])=>{
    const p=e(a,b);
    ctx.moveTo(p.x+.14*u*k,p.y);ctx.arc(p.x,p.y,.14*u*k,0,7);
  });
}
/* sol kenarın ortasına doğru uzanan filiz (dikey) */
function sprigV(ctx,u,h,inset){
  vine(ctx,pt(inset+.3*u,6*u),pt(inset+1.8*u,8*u),
    pt(inset-.2*u,h*.28),pt(inset+1.2*u,h*.36),0,1,.7*u,-1,1.4);
}
/* üst kenarın ortasına doğru uzanan filiz (yatay) */
function sprigH(ctx,u,w,inset){
  vine(ctx,pt(6*u,inset+.3*u),pt(8*u,inset+1.8*u),
    pt(w*.3,inset-.2*u),pt(w*.38,inset+1*u),0,1,.55*u,1,1.4);
}
/* ortadaki simetrik çift kanat */
function wings(ctx,x,y,dir,u){
  [-1,1].forEach(i=>{
    vine(ctx,pt(x,y),pt(x+i*.8*u,y-dir*.9*u),
      pt(x+i*2*u,y+dir*.2*u),pt(x+i*1.6*u,y+dir*.9*u),0,1,.45*u,-i*dir);
  });
}
/* akantus köşesi: ana kıvrım + üç yaprak + tohum, köşegende yansıtılıyor */
function acanthus(ctx,u,k){
  const e=scaler(u,k);
  mirrorDiag(()=>{
    vine(ctx,e(1,1),e(2.6,.3),e(4.8,.4),e(6.6,1.3),0,1,.7*u*k,1,1.5);
    vine(ctx,e(2.2,1.5),e(3.2,2.4),e(4.6,2.2),e(4.4,1.3),0,1,.35*u*k,-1);
    leaf(ctx,e(2.4,.78),pt(.5,-1),1.15*u*k,.38*u*k);
    leaf(ctx,e(4.1,.92),pt(.9,-.8),1*u*k,.34*u*k);
    leaf(ctx,e(5.3,1.1),pt(1,.4),.9*u*k,.3*u*k);
    dot(ctx,e(3.4,3.4).x,e(3.4,3.4).y-.9*u*k,.12*u*k);
  });
  spiral(ctx,e(2.6,2.6),pt(1,1),1,.9*u*k,1.6);
}
/* whiplash köşesi: uzun kamçı kıvrımı + iki eğik elips + göbek */
function whiplashCorner(ctx,u,k){
  const e=scaler(u,k);
  mirrorDiag(()=>{
    vine(ctx,e(1.8,1.8),e(2.4,.1),e(5.2,.3),e(7.6,1.7),0,1,.85*u*k,-1,1.5);
    vine(ctx,e(2.7,2.7),e(3.8,1.3),e(5.6,1.7),e(6,2.8),0,1,.45*u*k,1);
  });
  [.5,-.5].forEach(a=>{
    const p=e(1.8,1.8);
    ctx.moveTo(p.x+Math.cos(Math.PI/4+a)*1.4*u*k,p.y+Math.sin(Math.PI/4+a)*1.4*u*k);
    ctx.ellipse(p.x,p.y,1.4*u*k,.55*u*k,Math.PI/4+a,0,7);
  });
  dot(ctx,e(1.8,1.8).x,e(1.8,1.8).y,.15*u*k);
}
/* lir köşesi: içe dönük iki kıvrım + tohum + yaprak */
function lyreCorner(ctx,u,k){
  const e=scaler(u,k);
  mirrorDiag(()=>{
    vine(ctx,e(3.6,3.6),e(3.6,2.2),e(2.2,.9),e(1.3,1.6),0,1,.5*u*k,-1,1.4);
    vine(ctx,e(3.6,3.6),e(4.6,3.3),e(5.6,2.2),e(5.2,1.4),0,1,.4*u*k,1);
  });
  dot(ctx,e(3.9,3.9).x,e(3.9,3.9).y,.14*u*k);
  leaf(ctx,e(4.1,4.1),pt(1,1),1.2*u*k,.4*u*k);
}
/* dövme köşesi: tek uzun kıvrım + üstünde üç alev yaprağı */
function tattooCorner(ctx,u,k){
  const e=scaler(u,k);
  mirrorDiag(()=>{
    vine(ctx,e(.9,4.2),e(.4,1.6),e(1.8,.4),e(4.6,.9),.6*u*k,-1,.7*u*k,1,1.4);
    [[2.4,.62,-1.1],[3.6,.7,-.7],[5.6,1.4,-.2]].forEach(([a,b,ang])=>{
      const p=e(a,b),len=.9*u*k,d=pt(Math.cos(ang),Math.sin(ang));
      ctx.moveTo(p.x-.25*u*k,p.y);
      ctx.quadraticCurveTo(p.x+d.x*len*.4,p.y+d.y*len*.6,
        p.x+d.x*len+.4*u*k,p.y+d.y*len);
      ctx.quadraticCurveTo(p.x+d.x*len*.3+.3*u*k,p.y+d.y*len*.2,p.x+.35*u*k,p.y);
    });
  });
  spiral(ctx,e(2.2,2.2),pt(1,1),-1,.8*u*k,1.5);
}
/* tepe tacı: ortada yukarı (dir=1) ya da aşağı (dir=-1) bakan süs */
function crest(ctx,x,y,dir,u){
  mirrorX(x*2,()=>{
    vine(ctx,pt(x,y+dir*2.4*u),pt(x+.3*u,y+dir*1.1*u),
      pt(x+2*u,y+dir*.6*u),pt(x+2.2*u,y+dir*1.6*u),0,1,.5*u,dir);
    vine(ctx,pt(x+2*u,y+dir*.5*u),pt(x+3.2*u,y+dir*.1*u),
      pt(x+4.4*u,y+dir*.9*u),pt(x+5.2*u,y+dir*.4*u),0,1,.4*u,-dir);
  });
  leaf(ctx,pt(x,y+dir*2.4*u),pt(0,dir),1*u,.35*u);
  dot(ctx,x,y+dir*.9*u,.16*u);
}
/* askı: iki kavisli hat + ortada yaprak + yanlarda kıvrım */
function swag(ctx,x,y,dir,u){
  ctx.moveTo(x-3.2*u,y);
  ctx.bezierCurveTo(x-2.9*u,y+dir*3*u,x+2.9*u,y+dir*3*u,x+3.2*u,y);
  ctx.moveTo(x-2.2*u,y);
  ctx.bezierCurveTo(x-2*u,y+dir*2*u,x+2*u,y+dir*2*u,x+2.2*u,y);
  mirrorX(x*2,()=>{
    vine(ctx,pt(x,y+dir*.3*u),pt(x+.4*u,y+dir*1.2*u),
      pt(x+1.3*u,y+dir*1.4*u),pt(x+1.5*u,y+dir*.7*u),0,1,.35*u,dir);
    vine(ctx,pt(x+3.2*u,y),pt(x+4.4*u,y+dir*.2*u),
      pt(x+5.4*u,y+dir*1.4*u),pt(x+4.6*u,y+dir*2.2*u),0,1,.45*u,-dir);
  });
}
/* gül: iki yanlı kıvrım + göbek */
function rosette(ctx,x,y,u){
  mirrorX(x*2,()=>{
    vine(ctx,pt(x,y),pt(x+1.2*u,y-1.4*u),pt(x+3*u,y-.4*u),
      pt(x+2.2*u,y+.5*u),0,1,.55*u,1);
    vine(ctx,pt(x+.3*u,y+.3*u),pt(x+1.6*u,y+1.2*u),pt(x+3.6*u,y+1*u),
      pt(x+4.2*u,y+.2*u),0,1,.45*u,-1);
  });
  dot(ctx,x,y,.25*u);
}
/* kenar boyunca dalgalanan asma dizisi.
   which: 'top' = yalnız üst/alt, 'side' = yalnız sol/sağ, 'both' = hepsi. */
function edgeVine(ctx,w,h,u,inset,which){
  const run=(a,b,side)=>{
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    const n=Math.max(2,Math.round(len/(3.2*u)));
    const d=norm(sub(b,a)),perp=pt(-d.y*side,d.x*side),step=len/n;
    for(let i=0;i<n;i++){
      const p0=pt(a.x+d.x*step*i,a.y+d.y*step*i);
      const p3=pt(p0.x+d.x*step,p0.y+d.y*step);
      const sg=i%2?1:-1;
      vine(ctx,p0,
        pt(p0.x+d.x*step*.35+perp.x*sg*.9*u,p0.y+d.y*step*.35+perp.y*sg*.9*u),
        pt(p0.x+d.x*step*.7+perp.x*sg*.9*u,p0.y+d.y*step*.7+perp.y*sg*.9*u),
        pt(p0.x+d.x*step*.62,p0.y+d.y*step*.62),0,1,.35*u,sg*side,1.3);
    }
  };
  if(which!=='side'){
    run(pt(w*.3,inset),pt(w*.7,inset),1);
    run(pt(w*.3,h-inset),pt(w*.7,h-inset),-1);
  }
  if(which!=='top'){
    run(pt(inset,h*.32),pt(inset,h*.68),-1);
    run(pt(w-inset,h*.32),pt(w-inset,h*.68),1);
  }
}
/* iki yanda üçlü çift elips (demir parmaklık gözü) */
function sideOvals(ctx,w,h,u){
  [[0,1],[w,-1]].forEach(([x0,dir])=>{
    const cy=h/2,rx=.9*u,ry=1.9*u;
    [-1,0,1].forEach(i=>{
      const y=cy+i*ry*1.4,x=x0+dir*1.5*u;
      ctx.moveTo(x+rx,y);ctx.ellipse(x,y,rx,ry,0,0,7);
      ctx.moveTo(x+rx*.45,y);ctx.ellipse(x,y,rx*.45,ry*.55,0,0,7);
    });
  });
}
/* sol kenarda dört yaprak, her birinin ucunda küçük kıvrım */
function sideLeaves(ctx,u,h){
  for(let i=0;i<4;i++){
    const y=h*(.34+i*.075),x=1.4*u;
    ctx.moveTo(x,y-.7*u);
    ctx.bezierCurveTo(x+.55*u,y-.2*u,x+.35*u,y+.45*u,x,y+.5*u);
    ctx.bezierCurveTo(x-.35*u,y+.45*u,x-.55*u,y-.2*u,x,y-.7*u);
    spiral(ctx,pt(x,y+.5*u),pt(.4,1),1,.3*u,1);
  }
}
/* kemer: üstü ve altı kavisli, yanları içe çekilmiş kapalı yol */
function archPath(ctx,w,h,inset){
  const q=inset/2;
  ctx.moveTo(w/2,inset);
  ctx.bezierCurveTo(w*.2,inset,inset+1.6*q,inset+2.4*q,inset,h*.26);
  ctx.bezierCurveTo(inset-.3*q,h*.45,inset-.3*q,h*.55,inset,h*.74);
  ctx.bezierCurveTo(inset+1.6*q,h-inset-2.4*q,w*.2,h-inset,w/2,h-inset);
  ctx.bezierCurveTo(w*.8,h-inset,w-inset-1.6*q,h-inset-2.4*q,w-inset,h*.74);
  ctx.bezierCurveTo(w-inset+.3*q,h*.55,w-inset+.3*q,h*.45,w-inset,h*.26);
  ctx.bezierCurveTo(w-inset-1.6*q,inset+2.4*q,w*.8,inset,w/2,inset);
}
/* kesik köşeli çift dikdörtgen (köşeleri yay) */
function roundedDouble(ctx,w,h,inset,r){
  [0,.35*r/3].forEach(o=>{
    const i=inset+o,rr=r-o;
    ctx.moveTo(i+rr,i);
    ctx.lineTo(w-i-rr,i);
    ctx.arc(w-i-rr,i+rr,rr,-Math.PI/2,0);
    ctx.lineTo(w-i,h-i-rr);
    ctx.arc(w-i-rr,h-i-rr,rr,0,Math.PI/2);
    ctx.lineTo(i+rr,h-i);
    ctx.arc(i+rr,h-i-rr,rr,Math.PI/2,Math.PI);
    ctx.lineTo(i,i+rr);
    ctx.arc(i+rr,i+rr,rr,Math.PI,Math.PI*1.5);
  });
}
/* çelenk hattı: düz çizgi + üstünde dönüşümlü yapraklar + uçta sarmal */
function garlandLine(ctx,a,b,u){
  const len=Math.hypot(b.x-a.x,b.y-a.y),d=norm(sub(b,a));
  const n=Math.max(2,Math.round(len/(1.3*u)));
  ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  for(let i=0;i<n;i++){
    const t=(i+.5)/n,p=pt(a.x+d.x*len*t,a.y+d.y*len*t),sg=i%2?1:-1;
    leaf(ctx,p,pt(d.x*.8-d.y*sg,d.y*.8+d.x*sg),.9*u,.3*u);
  }
  spiral(ctx,b,d,1,.45*u,1.3);
}
/* rölikerin köşesi: dört eğik elips + yan kıvrım + göbek */
function reliquaryCorner(ctx,u){
  const c=pt(2.2*u,2.2*u);
  [0,Math.PI/2,Math.PI/4,-Math.PI/4].forEach((ang,i)=>{
    const rx=1.6*u,ry=(i<2?.6:.42)*u;
    ctx.moveTo(c.x+Math.cos(ang)*rx,c.y+Math.sin(ang)*rx);
    ctx.ellipse(c.x,c.y,rx,ry,ang,0,7);
  });
  mirrorDiag(()=>vine(ctx,pt(3.8*u,2.2*u),pt(5*u,2.6*u),
    pt(6.4*u,1.6*u),pt(7.4*u,1.3*u),0,1,.55*u,-1,1.4));
  dot(ctx,c.x,c.y,.2*u);
}
/* üçlü yaprak rozeti (çapraz çift elips) */
function leafTrio(ctx,x,y,u){
  [-2.4,0,2.4].forEach(o=>{
    [Math.PI/4,-Math.PI/4].forEach(ang=>{
      ctx.moveTo(x+o*u+Math.cos(ang)*1*u,y+Math.sin(ang)*1*u);
      ctx.ellipse(x+o*u,y,1*u,.4*u,ang,0,7);
    });
  });
}
/* ay: iç içe iki daire + yandan uzanan dalga */
function moons(ctx,x,y,r,dir){
  ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);
  ctx.moveTo(x+r*.8+r*.35,y-dir*r*.2);
  ctx.arc(x+r*.35,y-dir*r*.2,r*.8,0,Math.PI*2);
  mirrorX(x*2,()=>vine(ctx,pt(x+1.2*r,y),pt(x+2.4*r,y-dir*.8*r),
    pt(x+3.6*r,y+dir*.4*r),pt(x+4.2*r,y-dir*.3*r),0,1,.5*r,dir));
}
/* açan sarmal: içten dışa spiral + çevresinde beş taçyaprağı */
function spiralBloom(ctx,x,y,r){
  ctx.moveTo(x+r*.15,y);
  for(let i=1;i<=50;i++){
    const t=i/50,ang=t*Math.PI*4.2,rr=r*(.15+.6*t);
    ctx.lineTo(x+Math.cos(ang)*rr,y+Math.sin(ang)*rr);
  }
  for(let i=0;i<5;i++){
    const ang=i/5*6.283-1.57;
    const px=x+Math.cos(ang)*r*.78,py=y+Math.sin(ang)*r*.78;
    ctx.moveTo(px+Math.cos(ang-1.2)*r*.38,py+Math.sin(ang-1.2)*r*.38);
    ctx.arc(px,py,r*.38,ang-1.2,ang+1.2);
  }
}

/* ---------------- 25 çerçeve biçimi ---------------- */
/* draw(ctx,w,h,u): u = Math.min(w,h)/22, bütün ölçüler bunun katı */
const STYLES={
  tendril:{name:'tendril',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.25*u);
    quad(c,w,h,()=>{cornerScroll(c,u);sprigV(c,u,h,i);sprigH(c,u,w,i);});
    wings(c,w/2,i+1.1*u,1,u);wings(c,w/2,h-i-1.1*u,-1,u);
  }},
  oval:{name:'oval',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    const rx=w/2-1.4*u,ry=h/2-1.2*u;
    c.moveTo(w/2+rx,h/2);c.ellipse(w/2,h/2,rx,ry,0,0,7);
    c.moveTo(w/2+rx-.35*u,h/2);c.ellipse(w/2,h/2,rx-.35*u,ry-.35*u,0,0,7);
    quad(c,w,h,()=>{
      cornerScroll(c,u,1.05);
      vine(c,pt(i+.4*u,7*u),pt(i+1.8*u,8.4*u),pt(i+.2*u,9.6*u),
        pt(i+1.1*u,10.6*u),.4*u,1,.4*u,-1);
    });
    [[1.2,1],[h-1.2*u,-1]].forEach(([yy,dir],k)=>{
      const y=k?yy:yy*u;
      [-1,1].forEach(sx=>vine(c,pt(w/2+sx*1.2*u,y),pt(w/2+sx*2.4*u,y-dir*.6*u),
        pt(w/2+sx*3.6*u,y+dir*.3*u),pt(w/2+sx*4.4*u,y-dir*.3*u),
        .35*u,sx*dir,.35*u,-sx*dir));
    });
  }},
  arch:{name:'arch',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    const arch=n=>{
      c.moveTo(w/2,n);
      c.bezierCurveTo(w*.2,n,n+1.6*u,n+2.4*u,n,h*.26);
      c.bezierCurveTo(n-.3*u,h*.45,n-.3*u,h*.55,n,h*.74);
      c.bezierCurveTo(n+1.6*u,h-n-2.4*u,w*.2,h-n,w/2,h-n);
      c.bezierCurveTo(w*.8,h-n,w-n-1.6*u,h-n-2.4*u,w-n,h*.74);
      c.bezierCurveTo(w-n+.3*u,h*.55,w-n+.3*u,h*.45,w-n,h*.26);
      c.bezierCurveTo(w-n-1.6*u,n+2.4*u,w*.8,n,w/2,n);
    };
    arch(1.6*u);arch(1.95*u);
    quad(c,w,h,()=>{
      cornerScroll(c,u,.85);
      [.55,-.55].forEach(a=>{
        c.moveTo(3.2*u,3.2*u);
        c.ellipse(3.2*u,3.2*u,1.1*u,.45*u,Math.PI/4+a,0,7);
      });
      for(let n=0;n<3;n++){
        const y=h*(.36+n*.06),x=i+.7*u;
        c.moveTo(x,y-.55*u);
        c.bezierCurveTo(x+.45*u,y-.15*u,x+.3*u,y+.35*u,x,y+.4*u);
        c.bezierCurveTo(x-.3*u,y+.35*u,x-.45*u,y-.15*u,x,y-.55*u);
      }
    });
    wings(c,w/2,i+.9*u,1,u*.8);wings(c,w/2,h-i-.9*u,-1,u*.8);
  }},
  filigree:{name:'filigree',draw(c,w,h,u){
    quad(c,w,h,()=>{
      vine(c,pt(.9*u,6.2*u),pt(.2*u,3.6*u),pt(.6*u,1.1*u),pt(3.4*u,.9*u),
        .55*u,-1,.5*u,1);
      vine(c,pt(1.6*u,1.6*u),pt(2.6*u,2.9*u),pt(4.4*u,2.4*u),pt(5.2*u,1.2*u),
        .7*u,1,.45*u,-1);
      vine(c,pt(4.6*u,1.9*u),pt(6.4*u,2.6*u),pt(w*.3,.4*u),pt(w*.42,1.4*u),
        0,1,.5*u,-1,1.4);
      vine(c,pt(1.2*u,5.6*u),pt(2.4*u,7*u),pt(.6*u,h*.3),pt(1.4*u,h*.36),
        0,1,.5*u,1,1.4);
    });
    [-1,1].forEach(sx=>{
      const x=w/2,y=h-3.4*u;
      vine(c,pt(x,y+1.8*u),pt(x+sx*.4*u,y+.8*u),
        pt(x+sx*1.9*u,y+.5*u),pt(x+sx*1.5*u,y-.5*u),0,1,.55*u,sx);
    });
    [[0,1],[w,-1]].forEach(([x0,dir])=>{
      const cy=h/2,rx=.95*u,ry=2*u;
      [-1,0,1].forEach(k=>{
        const y=cy+k*ry*1.4;
        c.moveTo(x0+dir*1.3*u+rx,y);
        c.ellipse(x0+dir*1.3*u,y,rx,ry,0,0,7);
      });
    });
  }},
  acanthus:{name:'acanthus',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>acanthus(c,u,1));
    edgeVine(c,w,h,u,1.6*u,'top');
    crest(c,w/2,i+.4*u,1,u);crest(c,w/2,h-i-.4*u,-1,u);
  }},
  whiplash:{name:'whiplash',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{whiplashCorner(c,u,1);sprigV(c,u,h,i);});
    roundedDouble(c,w,h,2.4*u,3*u);
  }},
  lyre:{name:'lyre',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>lyreCorner(c,u,1.1));
    sideOvals(c,w,h,u);
    swag(c,w/2,h-i-.3*u,-1,u);swag(c,w/2,i+.3*u,1,u);
  }},
  cameo:{name:'cameo',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    const rx=w/2-2.2*u,ry=h/2-2*u;
    c.moveTo(w/2+rx,h/2);c.ellipse(w/2,h/2,rx,ry,0,0,7);
    c.moveTo(w/2+rx-.35*u,h/2);c.ellipse(w/2,h/2,rx-.35*u,ry-.35*u,0,0,7);
    quad(c,w,h,()=>{acanthus(c,u,1.15);lyreCorner(c,u,.6);});
    crest(c,w/2,i+.4*u,1,u*.9);crest(c,w/2,h-i-.4*u,-1,u*.9);
  }},
  cathedral:{name:'cathedral',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    const gothic=n=>{
      c.moveTo(n,h-n);
      c.lineTo(n,h*.36);
      c.bezierCurveTo(n,h*.17,w*.3,n+1*u,w/2,n);
      c.bezierCurveTo(w*.7,n+1*u,w-n,h*.17,w-n,h*.36);
      c.lineTo(w-n,h-n);
      c.lineTo(n,h-n);
    };
    gothic(1.9*u);gothic(2.25*u);
    quad(c,w,h,()=>whiplashCorner(c,u,.9));
    xf([1,0,0,1,0,0],()=>crest(c,w/2,.9*u,1,u*.8));
  }},
  nouveau:{name:'nouveau',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{whiplashCorner(c,u,1.2);sideLeaves(c,u,h);});
    archPath(c,w,h,1.9*u);archPath(c,w,h,2.25*u);
  }},
  heirloom:{name:'heirloom',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>{cornerScroll(c,u,1.25);lyreCorner(c,u,.7);});
    edgeVine(c,w,h,u,1.7*u,'both');
  }},
  lace:{name:'lace',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{
      lyreCorner(c,u,1);lyreCorner(c,u,.55);
      sprigV(c,u,h,i);sprigH(c,u,w,i);
    });
    crest(c,w/2,i+.2*u,1,u);crest(c,w/2,h-i-.2*u,-1,u);
  }},
  ironwork:{name:'ironwork',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>{whiplashCorner(c,u,.9);});
    edgeVine(c,w,h,u,1.5*u,'both');
    sideOvals(c,w,h,u);
  }},
  tattoo:{name:'tattoo',draw(c,w,h,u){
    quad(c,w,h,()=>{
      tattooCorner(c,u,1.5);
      sprigV(c,u*1.1,h,.5*u);sprigH(c,u*1.1,w,.5*u);
      lyreCorner(c,u,.7);
    });
    crest(c,w/2,.3*u,1,u);crest(c,w/2,h-.3*u,-1,u);
  }},
  velvet:{name:'velvet',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{acanthus(c,u,1.3);sprigV(c,u,h,i);});
    swag(c,w/2,h-i,-1,u*1.2);
    rosette(c,w/2,i+1.4*u,u);
  }},
  chapel:{name:'chapel',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    const r=w/2-2*u;
    c.moveTo(2*u,h-2*u);
    c.lineTo(2*u,2*u+r);
    c.arc(w/2,2*u+r,r,Math.PI,0);
    c.lineTo(w-2*u,h-2*u);
    c.lineTo(2*u,h-2*u);
    const r2=r-.35*u;
    c.moveTo(2.35*u,h-2.35*u);
    c.lineTo(2.35*u,2*u+r);
    c.arc(w/2,2*u+r,r2,Math.PI,0);
    c.lineTo(w-2.35*u,h-2.35*u);
    c.lineTo(2.35*u,h-2.35*u);
    quad(c,w,h,()=>acanthus(c,u,.95));
    crest(c,w/2,i+.1*u,1,u*.9);
  }},
  garland:{name:'garland',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>{
      lyreCorner(c,u,1);
      garlandLine(c,pt(5*u,1.3*u),pt(w/2-2*u,1.3*u),u);
      garlandLine(c,pt(1.3*u,5*u),pt(1.3*u,h/2-1.5*u),u);
    });
    crest(c,w/2,i+.3*u,1,u);crest(c,w/2,h-i-.3*u,-1,u);
  }},
  mirror:{name:'mirror',draw(c,w,h,u){
    const rx=w/2-1.2*u,ry=h/2-1*u;
    [0,.35,1.1].forEach(o=>{
      c.moveTo(w/2+rx-o*u,h/2);
      c.ellipse(w/2,h/2,rx-o*u,ry-o*u,0,0,7);
    });
    quad(c,w,h,()=>{cornerScroll(c,u,1.2);tattooCorner(c,u,.6);});
    crest(c,w/2,.2*u,1,u*1.1);
    swag(c,w/2,h-.2*u,-1,u);
  }},
  reliquary:{name:'reliquary',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);frameRect(c,w,h,2.4*u);
    quad(c,w,h,()=>{reliquaryCorner(c,u);});
    [[w/2,i+1.25*u],[w/2,h-i-1.25*u]].forEach(([x,y])=>leafTrio(c,x,y,u));
  }},
  bloom:{name:'bloom',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{
      spiralBloom(c,2.3*u,2.3*u,1.2*u);
      mirrorDiag(()=>{
        vine(c,pt(3.4*u,1.9*u),pt(4.8*u,.6*u),pt(6.6*u,1.8*u),pt(8*u,1*u),
          0,1,.6*u,-1,1.4);
        leaf(c,pt(4.6*u,1.2*u),pt(.4,-1),1.3*u,.45*u);
        leaf(c,pt(6.2*u,1.6*u),pt(.6,1),1.1*u,.4*u);
      });
    });
    edgeVine(c,w,h,u,1.4*u,'side');
  }},
  regency:{name:'regency',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    const inset=2.6*u,r=2.2*u;
    [0,.35*u].forEach(o=>{
      const m=inset+o;
      c.moveTo(m+r,m);
      c.lineTo(w-m-r,m);
      c.arc(w-m,m,r-o,Math.PI,Math.PI/2,true);
      c.lineTo(w-m,h-m-r);
      c.arc(w-m,h-m,r-o,-Math.PI/2,Math.PI,true);
      c.lineTo(m+r,h-m);
      c.arc(m,h-m,r-o,0,-Math.PI/2,true);
      c.lineTo(m,m+r);
      c.arc(m,m,r-o,Math.PI/2,0,true);
    });
    quad(c,w,h,()=>{acanthus(c,u,.9);});
    rosette(c,w/2,i+1.1*u,u*.9);
    rosette(c,w/2,h-i-1.1*u,u*.9);
  }},
  swan:{name:'swan',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{
      tattooCorner(c,u,.9);lyreCorner(c,u,.8);sprigH(c,u,w,i);
    });
    sideOvals(c,w,h,u);
  }},
  opera:{name:'opera',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);frameRect(c,w,h,i+.3*u);
    quad(c,w,h,()=>{whiplashCorner(c,u,1.1);lyreCorner(c,u,.55);});
    roundedDouble(c,w,h,2.4*u,4*u);
    swag(c,w/2,i+.3*u,1,u*1.1);
    swag(c,w/2,h-i-.3*u,-1,u*1.1);
  }},
  moonlit:{name:'moonlit',draw(c,w,h,u){
    const i=.6*u;
    frameRect(c,w,h,i);
    quad(c,w,h,()=>{cornerScroll(c,u,1);sprigV(c,u,h,i);sprigH(c,u,w,i);});
    [[w/2,1.6*u,1],[w/2,h-1.6*u,-1]].forEach(([x,y,dir])=>moons(c,x,y,.9*u,dir));
  }},
  thorn:{name:'thorn',draw(c,w,h,u){
    const i=1.4*u,ring=[];
    const walk=(a,b,n)=>{
      for(let k=0;k<n;k++){
        const t=k/n;
        ring.push(pt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t));
      }
    };
    const nx=Math.round(w/(1.6*u)),ny=Math.round(h/(1.6*u));
    walk(pt(i,i),pt(w-i,i),nx);
    walk(pt(w-i,i),pt(w-i,h-i),ny);
    walk(pt(w-i,h-i),pt(i,h-i),nx);
    walk(pt(i,h-i),pt(i,i),ny);
    const mid=pt(w/2,h/2);
    /* halka: her kenar parçası hafifçe dışa/içe bombeli */
    ring.forEach((a,k)=>{
      const b=ring[(k+1)%ring.length];
      const off=(k%2?1:-1)*.35*u;
      const d=norm(sub(b,a)),perp=pt(-d.y*off,d.x*off);
      if(k===0)c.moveTo(a.x,a.y);
      c.quadraticCurveTo((a.x+b.x)/2+perp.x,(a.y+b.y)/2+perp.y,b.x,b.y);
    });
    /* dikenler: halkanın her ikinci noktasından dışa doğru */
    ring.forEach((a,k)=>{
      if(k%2)return;
      const b=ring[(k+1)%ring.length],d=norm(sub(b,a));
      let perp=pt(-d.y,d.x);
      const toMid=sub(mid,a);
      if(perp.x*toMid.x+perp.y*toMid.y<0)perp=pt(-perp.x,-perp.y);
      const sg=k%4?1:-1,len=(k%8?.9:1.5)*u;
      const tip=pt(a.x+perp.x*sg*len+d.x*.6*u,a.y+perp.y*sg*len+d.y*.6*u);
      c.moveTo(a.x-d.x*.25*u,a.y-d.y*.25*u);
      c.quadraticCurveTo(a.x+perp.x*sg*len*.7,a.y+perp.y*sg*len*.7,tip.x,tip.y);
      c.quadraticCurveTo(a.x+perp.x*sg*len*.3+d.x*.5*u,
        a.y+perp.y*sg*len*.3+d.y*.5*u,a.x+d.x*.45*u,a.y+d.y*.45*u);
    });
    /* köşeden yelpaze gibi açılan beş uzun diken */
    quad(c,w,h,()=>{
      for(let k=0;k<5;k++){
        const ang=-.2+k*.45,len=(k%2?3.2:4.4)*u;
        const a=pt(i+Math.cos(ang)*.4*u,i+Math.sin(ang)*.4*u);
        const b=pt(i+Math.cos(ang)*len,i+Math.sin(ang)*len);
        const perp=pt(-Math.sin(ang),Math.cos(ang));
        c.moveTo(a.x,a.y);
        c.bezierCurveTo(
          a.x+Math.cos(ang)*len*.5+perp.x*.9*u,a.y+Math.sin(ang)*len*.5+perp.y*.9*u,
          b.x-perp.x*.8*u,b.y-perp.y*.8*u,b.x,b.y);
        spiral(c,b,pt(Math.cos(ang)-perp.x*.6,Math.sin(ang)-perp.y*.6),
          k%2?1:-1,.45*u,1);
      }
    });
  }}
};

/* ---------------- yansıma makinesi ---------------- */
/* Çizim çağrıları doğrudan ctx'e gitmiyor; o anki "lavabo"ya akıyor.
   xf(matrix,fn): fn'i taze bir Path2D'ye çizer, sonra matrisle ana yola ekler. */
let sink=null;     /* o an açık olan lavabo */
let rootSink=null; /* en dıştaki lavabo (stylePath'in yolu) */

function withSink(s,fn){const prev=sink;sink=s;fn();sink=prev;}
/* Path2D'yi lavabo arayüzüne sar */
const sinkOf=p=>({
  moveTo:(...a)=>p.moveTo(...a),
  lineTo:(...a)=>p.lineTo(...a),
  bezierCurveTo:(...a)=>p.bezierCurveTo(...a),
  quadraticCurveTo:(...a)=>p.quadraticCurveTo(...a),
  arc:(...a)=>p.arc(...a),
  ellipse:(...a)=>p.ellipse(...a),
  rect:(...a)=>p.rect(...a),
  addPath:(q,m)=>p.addPath(q,m)
});
function xf(matrix,fn){
  const p=new Path2D;
  withSink(sinkOf(p),fn);
  (sink||rootSink).addPath(p,new DOMMatrix(matrix));
}
/* dört köşe: kimlik, yatay ayna, dikey ayna, iki yönlü ayna */
function quad(ctx,w,h,fn){
  [[1,0,0,1,0,0],[-1,0,0,1,w,0],[1,0,0,-1,0,h],[-1,0,0,-1,w,h]]
    .forEach(m=>xf(m,fn));
}
/* yatayda ortadan aynala (span = aynalanacak toplam genişlik) */
function mirrorX(span,fn){xf([1,0,0,1,0,0],fn);xf([-1,0,0,1,span,0],fn);}
/* köşegende aynala: x ve y yer değiştirir */
function mirrorDiag(fn){xf([1,0,0,1,0,0],fn);xf([0,1,1,0,0,0],fn);}

/* biçim çizimleri için sahte ctx: her çağrı o anki lavaboya gider */
function newSink(){
  const p=new Path2D;
  rootSink=sinkOf(p);
  const f=n=>(...a)=>(sink||rootSink)[n](...a);
  return {p,moveTo:f('moveTo'),lineTo:f('lineTo'),bezierCurveTo:f('bezierCurveTo'),
    quadraticCurveTo:f('quadraticCurveTo'),arc:f('arc'),ellipse:f('ellipse'),
    rect:f('rect'),addPath:f('addPath')};
}
function stylePath(style,w,h,u){
  const s=newSink();
  STYLES[style].draw(s,w,h,u);
  return s.p;
}

/* ---------------- katmanlar: çizgi, parıltı, gren ---------------- */
const lineCv=document.createElement('canvas'),lineCtx=lineCv.getContext('2d');
const glowCv=document.createElement('canvas'),glowCtx=glowCv.getContext('2d');
const grainCv=document.createElement('canvas'),grainCtx=grainCv.getContext('2d');
let lineKey='',grainKey='';

const isVideo=x=>!!x&&x.tagName==='VIDEO';
const sizeOf=x=>isVideo(x)?[x.videoWidth,x.videoHeight]:[x.width,x.height];

/* çizgi katmanı: yol bir kez kurulur, önbelleğe alınır.
   "outline" açıkken kalın konturun içi destination-out ile oyulur — çizgi boş kalır. */
function buildLines(w,h,s){
  const key=[w,h,s.style,s.color,s.hollow,s.weight].join('|');
  if(key===lineKey)return;
  lineKey=key;
  const u=Math.min(w,h)/22;
  lineCv.width=glowCv.width=w;lineCv.height=glowCv.height=h;
  lineCtx.clearRect(0,0,w,h);
  const p=stylePath(s.style,w,h,u);
  const lw=u*.16*s.weight;
  lineCtx.lineCap=lineCtx.lineJoin='round';
  lineCtx.strokeStyle=s.color;
  lineCtx.lineWidth=s.hollow?lw*2.6:lw;
  lineCtx.stroke(p);
  if(s.hollow){
    lineCtx.globalCompositeOperation='destination-out';
    lineCtx.lineWidth=lw*1.5;
    lineCtx.stroke(p);
    lineCtx.globalCompositeOperation='source-over';
  }
  glowCtx.clearRect(0,0,w,h);
  glowCtx.save();
  glowCtx.shadowColor=s.color;glowCtx.shadowBlur=u*.3;glowCtx.globalAlpha=.45;
  glowCtx.drawImage(lineCv,0,0);
  glowCtx.restore();
}
/* film greni: boyut başına bir kez üretilir */
function buildGrain(w,h){
  const key=w+'x'+h;
  if(key===grainKey)return;
  grainKey=key;
  grainCv.width=w;grainCv.height=h;
  grainCtx.clearRect(0,0,w,h);
  const n=900+w*h/2600|0;
  for(let i=0;i<n;i++){
    grainCtx.fillStyle=Math.random()<.5?'rgba(255,255,255,.07)':'rgba(0,0,0,.07)';
    grainCtx.fillRect(Math.random()*w,Math.random()*h,2,2);
  }
}

/* ---------------- çizim ---------------- */
let cv=null,ctx=null;
function render(target,tctx,s){
  target=target||cv;tctx=tctx||ctx;s=s||st;
  if(!target)return;
  const w=s.w,h=s.h;
  if(target.width!==w)target.width=w;
  if(target.height!==h)target.height=h;
  tctx.fillStyle='#2b2b33';tctx.fillRect(0,0,w,h);
  if(s.img){
    const img=s.img,[iw,ih]=sizeOf(img);
    const k=Math.max(w/iw,h/ih)*s.zoom,dw=iw*k,dh=ih*k;
    const mx=Math.max(0,(dw-w)/2),my=Math.max(0,(dh-h)/2);
    s.px=Math.max(-mx,Math.min(mx,s.px));
    s.py=Math.max(-my,Math.min(my,s.py));
    if(s.film)tctx.filter='saturate(.72) contrast(.92) brightness(1.04) sepia(.08)';
    tctx.drawImage(img,(w-dw)/2+s.px,(h-dh)/2+s.py,dw,dh);
    tctx.filter='none';
  }else{
    const g=tctx.createLinearGradient(0,0,w,h);
    g.addColorStop(0,'#9aa3b5');g.addColorStop(.5,'#c9b8c6');g.addColorStop(1,'#7e8a9c');
    tctx.fillStyle=g;tctx.fillRect(0,0,w,h);
  }
  if(s.film){
    tctx.fillStyle='rgba(235,225,230,.12)';tctx.fillRect(0,0,w,h);
    buildGrain(w,h);tctx.drawImage(grainCv,0,0);
  }
  buildLines(w,h,s);
  if(s.glow)tctx.drawImage(glowCv,0,0);
  tctx.drawImage(lineCv,0,0);
}
let rafId=0;
const request=()=>{cancelAnimationFrame(rafId);rafId=requestAnimationFrame(()=>render());};
/* video seçiliyse her karede yeniden çiz */
let loopRaf=0;
function startVideoLoop(){
  cancelAnimationFrame(loopRaf);
  const step=()=>{
    if(!isVideo(st.img))return;
    render();
    if(!$('brCrop').hidden&&crop&&isVideo(crop.img))drawCrop();
    loopRaf=requestAnimationFrame(step);
  };
  loopRaf=requestAnimationFrame(step);
}

/* ---------------- arayüz ---------------- */
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}
let panel=null,styleBox=null,colorBox=null,weightInp=null,built=false;

function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','br-pane');pane.id='brPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="br-wrap">'+
      '<div class="br-stagebox"><canvas id="brCv" width="1080" height="1350" '+
        'aria-label="Çerçeveli fotoğrafın"></canvas></div>'+
      '<p class="br-hint">Tuvale bas: fotoğraf ya da video seç · kadrajı sonra da değiştirebilirsin</p>'+
      '<div class="br-acts">'+
        '<button class="br-big" id="brPick2" type="button">Fotoğraf / video seç</button>'+
        '<button class="br-big" id="brSave2" type="button">Kaydet</button>'+
      '</div>'+
    '</div>'+
    /* kırpma penceresi: sürükle + kaydır/parmakla yakınlaş */
    '<div class="br-modal" id="brCrop" hidden role="dialog" aria-modal="true" '+
      'aria-labelledby="brCropTitle">'+
      '<div>'+
        '<h3 id="brCropTitle">Kadrajı seç</h3>'+
        '<p class="note">Taşımak için sürükle · yakınlaşmak için kaydırıcı ya da iki parmak.</p>'+
        '<canvas id="brCropCv"></canvas>'+
        '<label class="sr" for="brZoom">Yakınlaşma</label>'+
        '<input id="brZoom" type="range" min="1" max="3" step="0.01" value="1">'+
        '<div class="row2">'+
          '<button class="wide accent" id="brCropOk" type="button">Bu kadrajı kullan ✓</button>'+
          '<button class="wide" id="brCropCancel" type="button">İptal</button>'+
        '</div>'+
      '</div>'+
    '</div>'+
    /* kayıt / kaydetme kutusu */
    '<div class="br-modal" id="brSheet" hidden role="dialog" aria-modal="true" '+
      'aria-labelledby="brSheetTitle">'+
      '<div>'+
        '<h3 id="brSheetTitle">Çerçeven hazır</h3>'+
        '<img id="brImg" alt="Çerçeveli fotoğrafın">'+
        '<video id="brVid" playsinline controls loop hidden></video>'+
        '<p class="note" id="brRecMsg" hidden>Video kaydediliyor… <b id="brRecPct">0%</b></p>'+
        '<a class="wide accent" id="brDl" download="poster-cerceve.png">İndir ↓</a>'+
        '<p class="note" id="brSaveHint"></p>'+
        '<div class="row2">'+
          '<button class="wide" id="brLayer" type="button">Katmana ekle</button>'+
          '<button class="wide" id="brSheetClose" type="button">Düzenlemeye dön</button>'+
        '</div>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('brCv');ctx=cv.getContext('2d');
  cropCv=$('brCropCv');cropCtx=cropCv.getContext('2d');

  cv.addEventListener('click',()=>{st.img?openCrop(st.img,true):openPicker();});
  $('brPick2').addEventListener('click',openPicker);
  $('brSave2').addEventListener('click',save);
  $('brSheetClose').addEventListener('click',closeSheet);
  $('brLayer').addEventListener('click',toLayer);
  $('brSheet').addEventListener('click',e=>{
    if(e.target===$('brSheet')&&!recording)closeSheet();
  });
  bindCrop();
}
function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel br-panel');panel.id='brPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 boyut ---- */
  const s1=block(panel,'Çerçeve <small>25 biçim, çizgi işi</small>');
  s1.appendChild(el('p','note','Bir fotoğraf ya da video seç, çerçeveyi ve rengini '+
    'ayarla. Video seçersen kaydederken tek döngü boyunca kaydedilir.'));
  toggles(s1,'Boyut','t2',SIZES,()=>st.w+'x'+st.h,v=>{
    const [w,h]=v.split('x').map(Number);
    st.w=w;st.h=h;request();
    if(st.img)openCrop(st.img,true);
  });

  /* ---- 02 kaynak ---- */
  const s2=block(panel,'Fotoğraf ya da video');
  const a2=el('div','actions');
  const pick=el('button',null,'Seç ↑');pick.type='button';
  pick.addEventListener('click',openPicker);
  const re=el('button',null,'Kadrajı değiştir');re.type='button';re.id='brRecrop';
  re.disabled=true;
  re.addEventListener('click',()=>{if(st.img)openCrop(st.img,true);});
  a2.append(pick,re);s2.appendChild(a2);
  const fi=document.createElement('input');
  fi.type='file';fi.accept='image/*,video/*';fi.hidden=true;fi.id='brFile';
  fi.addEventListener('change',onFile);
  s2.appendChild(fi);

  /* ---- 03 renk ---- */
  const s3=block(panel,'Renk');
  colorBox=el('div','br-sws');s3.appendChild(colorBox);
  buildSwatches();
  const row=el('div','colorrow');
  const cp=document.createElement('input');
  cp.type='color';cp.value=st.color;cp.id='brCustom';
  cp.addEventListener('input',e=>{st.color=e.target.value;buildSwatches();request();});
  row.append(cp,el('span','note','kendi rengini seç'));
  s3.appendChild(row);

  /* ---- 04 bitiş ---- */
  const s4=block(panel,'Bitiş');
  const g=el('div','toggles t3');
  [['film','Vintage','filmi taklit eden gren ve soluk ton'],
   ['hollow','Boş çizgi','çizginin içi oyuk'],
   ['glow','Parıltı','çizginin arkasında yumuşak ışık']].forEach(([k,t,title])=>{
    const b=el('button','toggle',t);b.type='button';b.title=title;
    b.classList.toggle('on',!!st[k]);
    b.addEventListener('click',()=>{st[k]=!st[k];b.classList.toggle('on',st[k]);request();});
    g.appendChild(b);
  });
  s4.appendChild(g);
  const c=el('div','ctl');
  const lb=el('label',null,'Çizgi kalınlığı');lb.setAttribute('for','brWeight');
  c.appendChild(lb);
  const rg=el('div','range');
  weightInp=document.createElement('input');
  weightInp.type='range';weightInp.id='brWeight';
  weightInp.min=.4;weightInp.max=2;weightInp.step=.05;weightInp.value=st.weight;
  rg.append(weightInp,document.createElement('output'));
  c.appendChild(rg);s4.appendChild(c);
  App.bindRange(weightInp,v=>v.toFixed(2));
  weightInp.addEventListener('input',e=>{st.weight=+e.target.value;request();});

  /* ---- 05 biçim ---- */
  const s5=block(panel,'Biçim <small>25</small>');
  styleBox=el('div','br-styles');styleBox.id='brStyles';s5.appendChild(styleBox);
  buildStyleChips();

  /* ---- 06 çıkış ---- */
  const s6=block(panel,'Çıkış');
  const sv=el('button','wide accent','Kaydet ↓');sv.type='button';
  sv.addEventListener('click',save);s6.appendChild(sv);
  s6.appendChild(el('p','note','Fotoğrafta PNG, videoda kayıt (mümkünse MP4, '+
    'yoksa WebM) çıkar.'));
}
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}
function toggles(par,label,cls,opts,get,set){
  const c=el('div','ctl');
  if(label){const l=el('label',null,label);c.appendChild(l);}
  const g=el('div','toggles '+cls);
  const btns=opts.map(op=>{
    const b=el('button','toggle',op.t);b.type='button';
    b.addEventListener('click',()=>{set(op.v);syncBtns();});
    g.appendChild(b);return b;
  });
  const syncBtns=()=>btns.forEach((b,i)=>b.classList.toggle('on',get()===opts[i].v));
  syncBtns();
  c.appendChild(g);par.appendChild(c);
  return g;
}
function buildSwatches(){
  if(!colorBox)return;
  colorBox.innerHTML=COLORS.map(([l,v])=>
    '<button class="br-sw" type="button" data-id="'+v+'" aria-label="'+l+'" '+
    'aria-pressed="'+(st.color===v)+'" style="background:'+v+'"></button>').join('');
  colorBox.querySelectorAll('[data-id]').forEach(b=>
    b.addEventListener('click',()=>{
      st.color=b.dataset.id;
      const cp=$('brCustom');if(cp)cp.value=st.color;
      buildSwatches();request();
    }));
}
/* biçim küçük resimleri: her biri kendi yolunu 240×300'de bir kez çiziyor */
function buildStyleChips(){
  if(!styleBox)return;
  styleBox.innerHTML='';
  Object.keys(STYLES).forEach(k=>{
    const b=el('button','br-style');b.type='button';b.dataset.style=k;
    b.setAttribute('aria-pressed',k===st.style);
    const thumb=document.createElement('canvas');
    thumb.width=240;thumb.height=300;
    b.append(thumb,document.createTextNode(STYLES[k].name));
    const x=thumb.getContext('2d');
    x.fillStyle='#2b2b33';x.fillRect(0,0,240,300);
    x.strokeStyle='#c9f0ff';x.lineWidth=2.6;x.lineCap=x.lineJoin='round';
    x.stroke(stylePath(k,240,300,240/22));
    b.addEventListener('click',()=>{
      st.style=k;
      styleBox.querySelectorAll('.br-style').forEach(o=>
        o.setAttribute('aria-pressed',o===b));
      request();
    });
    styleBox.appendChild(b);
  });
}

/* ---------------- kaynak seçme ---------------- */
const openPicker=()=>$('brFile').click();
function onFile(e){
  const f=e.target.files[0];
  if(!f)return;
  e.target.value='';
  if(f.type.startsWith('video/')||/\.(mov|mp4|m4v|webm)$/i.test(f.name)){
    const v=document.createElement('video');
    v.muted=true;v.loop=true;v.playsInline=true;
    v.setAttribute('playsinline','');v.preload='auto';
    v.onloadeddata=()=>{
      v.onloadeddata=null;
      v.play().catch(()=>{});
      openCrop(v,false);
      /* kırpma penceresi açıkken video oynarken de taze kalsın */
      const step=()=>{
        if($('brCrop').hidden)return;
        drawCrop();requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    v.src=URL.createObjectURL(f);
    v.load();
  }else{
    const im=new Image();
    im.onload=()=>openCrop(im,false);
    im.onerror=()=>App.toast('Görsel açılamadı');
    im.src=URL.createObjectURL(f);
  }
}

/* ---------------- kırpma ---------------- */
let cropCv=null,cropCtx=null;
let crop=null,panStart=null,pinch=null;
const pointers=new Map();

function drawCrop(){
  const c=crop,w=st.w,h=st.h;
  const k=Math.min(1,900/Math.max(w,h));
  cropCv.width=w*k;cropCv.height=h*k;
  const img=c.img,[iw,ih]=sizeOf(img);
  const s=Math.max(w/iw,h/ih)*c.zoom,dw=iw*s,dh=ih*s;
  const mx=Math.max(0,(dw-w)/2),my=Math.max(0,(dh-h)/2);
  c.px=Math.max(-mx,Math.min(mx,c.px));
  c.py=Math.max(-my,Math.min(my,c.py));
  cropCtx.setTransform(k,0,0,k,0,0);
  cropCtx.clearRect(0,0,w,h);
  cropCtx.drawImage(img,(w-dw)/2+c.px,(h-dh)/2+c.py,dw,dh);
  /* üçte bir ızgarası */
  cropCtx.strokeStyle='rgba(255,255,255,.7)';
  cropCtx.lineWidth=2/k;
  [1,2].forEach(i=>{
    cropCtx.beginPath();
    cropCtx.moveTo(w*i/3,0);cropCtx.lineTo(w*i/3,h);
    cropCtx.moveTo(0,h*i/3);cropCtx.lineTo(w,h*i/3);
    cropCtx.stroke();
  });
}
function openCrop(img,keep){
  crop=keep?{img,px:st.px,py:st.py,zoom:st.zoom}:{img,px:0,py:0,zoom:1};
  $('brZoom').value=crop.zoom;
  $('brCrop').hidden=false;
  drawCrop();
}
function bindCrop(){
  cropCv.addEventListener('pointerdown',e=>{
    cropCv.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){
      const [a,b]=[...pointers.values()];
      pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:crop.zoom};
      panStart=null;
    }else{
      panStart={x:e.clientX,y:e.clientY,px:crop.px,py:crop.py};
    }
  });
  cropCv.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&pointers.size===2){
      const [a,b]=[...pointers.values()];
      crop.zoom=Math.max(1,Math.min(3,pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d));
      $('brZoom').value=crop.zoom;
      drawCrop();
      return;
    }
    if(!panStart)return;
    const k=st.w/cropCv.getBoundingClientRect().width;
    crop.px=panStart.px+(e.clientX-panStart.x)*k;
    crop.py=panStart.py+(e.clientY-panStart.y)*k;
    drawCrop();
  });
  ['pointerup','pointercancel'].forEach(n=>
    cropCv.addEventListener(n,e=>{
      pointers.delete(e.pointerId);
      if(pointers.size<2)pinch=null;
      panStart=null;
    }));
  $('brZoom').addEventListener('input',e=>{crop.zoom=+e.target.value;drawCrop();});
  $('brCropOk').addEventListener('click',()=>{
    if(isVideo(st.img)&&st.img!==crop.img)st.img.pause();
    Object.assign(st,{img:crop.img,px:crop.px,py:crop.py,zoom:crop.zoom});
    $('brCrop').hidden=true;
    const re=$('brRecrop');if(re)re.disabled=false;
    request();
    if(isVideo(st.img))startVideoLoop();
  });
  $('brCropCancel').addEventListener('click',()=>{
    if(isVideo(crop.img)&&crop.img!==st.img)crop.img.pause();
    $('brCrop').hidden=true;
  });
}

/* ---------------- kaydetme ---------------- */
let recording=false,audioCtx=null,audioDest=null;

/* tarayıcının desteklediği ilk kabı seç; MediaRecorder yoksa null */
function pickMime(){
  const list=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1',
    'video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  if(!window.MediaRecorder)return null;
  return list.find(t=>MediaRecorder.isTypeSupported(t))||'';
}
function closeSheet(){
  recording=false;
  $('brSheet').hidden=true;
  $('brVid').pause();
}
function saveStill(){
  render();
  const u=cv.toDataURL('image/png');
  $('brImg').hidden=false;$('brVid').hidden=true;$('brRecMsg').hidden=true;
  $('brImg').src=u;
  $('brDl').href=u;$('brDl').download=App.stamp('poster-cerceve')+'.png';
  $('brDl').hidden=false;
  $('brLayer').hidden=false;
  $('brSaveHint').textContent='PNG — '+st.w+'×'+st.h;
  $('brSheet').hidden=false;
}
async function saveVideo(){
  const v=st.img,mime=pickMime();
  if(mime===null){
    $('brSaveHint').textContent='Bu tarayıcı video kaydedemiyor — tek kare kaydedildi.';
    return saveStill();
  }
  recording=true;
  $('brImg').hidden=true;$('brVid').hidden=true;$('brDl').hidden=true;
  $('brLayer').hidden=true;
  $('brRecMsg').hidden=false;$('brRecPct').textContent='0%';
  $('brSaveHint').textContent='Kayıt sürerken bu sekmeyi açık tut. Video bir kez baştan sona oynar.';
  $('brSheet').hidden=false;
  const stream=cv.captureStream(30);
  /* sesi de al: video öğesini bir kez AudioContext'e bağla */
  try{
    if(!audioCtx){
      audioCtx=new(window.AudioContext||window.webkitAudioContext);
      const srcNode=audioCtx.createMediaElementSource(v);
      audioDest=audioCtx.createMediaStreamDestination();
      srcNode.connect(audioDest);
      srcNode.connect(audioCtx.destination);
    }
    await audioCtx.resume();
    audioDest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    v.muted=false;
  }catch(e){v.muted=true;}
  const rec=new MediaRecorder(stream,
    mime?{mimeType:mime,videoBitsPerSecond:8e6}:{videoBitsPerSecond:8e6});
  const parts=[];
  rec.ondataavailable=e=>{if(e.data&&e.data.size)parts.push(e.data);};
  const done=new Promise(res=>{rec.onstop=res;});
  v.loop=false;v.currentTime=0;
  await new Promise(res=>{v.onseeked=()=>{v.onseeked=null;res();};});
  const dur=Math.min(v.duration||60,60);   /* en çok bir dakika */
  rec.start(250);
  await v.play().catch(()=>{});
  await new Promise(res=>{
    const step=()=>{
      if(v.ended||v.currentTime>=dur||!recording)return res();
      $('brRecPct').textContent=Math.min(99,Math.round(v.currentTime/dur*100))+'%';
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  rec.stop();
  await done;
  recording=false;
  v.muted=true;v.loop=true;v.play().catch(()=>{});
  const type=(rec.mimeType||mime||'video/webm').split(';')[0];
  const blob=new Blob(parts,{type});
  const url=URL.createObjectURL(blob);
  const ext=type.includes('mp4')?'mp4':'webm';
  $('brRecMsg').hidden=true;
  $('brVid').src=url;$('brVid').hidden=false;$('brVid').play().catch(()=>{});
  $('brDl').href=url;$('brDl').download=App.stamp('poster-cerceve')+'.'+ext;
  $('brDl').hidden=false;
  $('brSaveHint').textContent=ext==='mp4'
    ?'MP4 indi — telefonda indirdikten sonra paylaş → videoyu kaydet.'
    :'WebM indi. Instagram için MP4 gerekiyorsa sayfayı telefonda Safari ya da Chrome\'da aç.';
}
function save(){
  if(recording)return;
  isVideo(st.img)?saveVideo():saveStill();
}
function toLayer(){
  render();
  const c=document.createElement('canvas');
  c.width=cv.width;c.height=cv.height;
  c.getContext('2d').drawImage(cv,0,0);
  c._name='Çerçeve';
  if(window.Editor&&Editor.addImage){
    Editor.addImage(c);
    App.toast('Katman eklendi — Tuval moduna geçince görürsün',2800);
  }
}

/* ---------------- kurulum ---------------- */
function build(){
  if(built)return;
  built=true;
  buildPane();buildPanel();
  render();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>render());
}
/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar */
function sync(tool){
  if(!built){
    if(tool!=='border')return;
    build();
  }
  const on=tool==='border';
  const pane=$('brPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    render();
    if(isVideo(st.img))startVideoLoop();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
    cancelAnimationFrame(loopRaf);
    const cr=$('brCrop');if(cr)cr.hidden=true;
    const sh=$('brSheet');if(sh)sh.hidden=true;
    if(isVideo(st.img))st.img.pause();
  }
}

window.Border={sync,
  get state(){return st;},
  get styles(){return Object.keys(STYLES);},
  /* testler için: yol üreteci tarayıcıda doğrudan çağrılabilsin
     (tools/mkbordertest.py bunu kullanıyor) */
  _path:stylePath,_render:render,_build:build,_cv:()=>cv,
  _lineCv:()=>lineCv,_glowCv:()=>glowCv};
})();
