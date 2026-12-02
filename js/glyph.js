/* POSTER — harf motoru: harf harf yerleşim, optik aralık, şişme, karakter varyasyonu.
   Metin katmanı harf düzeyinde düzenlenmişse ya da hareketliyse bu motor çizer;
   aksi halde doc.js hızlı yolda tüm satırı tek seferde basar. */
(function(){
const mctx=document.createElement('canvas').getContext('2d');
const hasLS='letterSpacing' in mctx;

/* ---------- optik aralık ---------- */
/* her harfin [sol kenar, sağ kenar] sınıfı: d=düz, o=yuvarlak, v=açık/diyagonal */
const SIDES={
  A:['v','v'],B:['d','o'],C:['o','v'],D:['d','o'],E:['d','d'],F:['d','v'],G:['o','d'],H:['d','d'],I:['d','d'],
  J:['v','d'],K:['d','v'],L:['d','v'],M:['d','d'],N:['d','d'],O:['o','o'],P:['d','o'],Q:['o','o'],R:['d','v'],
  S:['o','o'],T:['v','v'],U:['d','d'],V:['v','v'],W:['v','v'],X:['v','v'],Y:['v','v'],Z:['d','d'],
  a:['o','d'],b:['d','o'],c:['o','v'],d:['o','d'],e:['o','v'],f:['v','v'],g:['o','d'],h:['d','d'],i:['d','d'],
  j:['v','d'],k:['d','v'],l:['d','d'],m:['d','d'],n:['d','d'],o:['o','o'],p:['d','o'],q:['o','d'],r:['d','v'],
  s:['o','o'],t:['v','d'],u:['d','d'],v:['v','v'],w:['v','v'],x:['v','v'],y:['v','v'],z:['d','d'],
  '0':['o','o'],'1':['v','d'],'2':['o','d'],'3':['o','o'],'4':['v','d'],'5':['d','o'],
  '6':['o','o'],'7':['v','v'],'8':['o','o'],'9':['o','o'],
  '.':['v','v'],',':['v','v'],';':['v','v'],':':['v','v'],'-':['v','v'],'!':['d','d'],'?':['v','o'],
  '/':['v','v'],'(':['v','o'],')':['o','v'],'&':['o','v']
};
/* Türkçe harfler temel karşılıklarını devralır */
SIDES['Ç']=SIDES.C;SIDES['Ğ']=SIDES.G;SIDES['İ']=SIDES.I;SIDES['ı']=SIDES.i;
SIDES['Ö']=SIDES.O;SIDES['Ş']=SIDES.S;SIDES['Ü']=SIDES.U;
SIDES['ç']=SIDES.c;SIDES['ğ']=SIDES.g;SIDES['ö']=SIDES.o;SIDES['ş']=SIDES.s;SIDES['ü']=SIDES.u;
SIDES['–']=SIDES['-'];SIDES['—']=SIDES['-'];SIDES['·']=SIDES['-'];
SIDES['“']=SIDES['-'];SIDES['”']=SIDES['-'];SIDES['"']=SIDES['-'];SIDES["'"]=SIDES['-'];
SIDES['№']=SIDES.N;

/* soldaki harfin sağ kenarı + sağdaki harfin sol kenarı → sıkıştırma payı (em kesri) */
const TIGHT={dd:0,'do':.012,dv:.026,od:.012,oo:.028,ov:.040,vd:.026,vo:.040,vv:.056};
function sideOf(ch,k){const s=SIDES[ch];return s?s[k]:'d';}
function optPair(a,b){
  if(a===' '||b===' ')return 0;
  const k=TIGHT[sideOf(a,1)+sideOf(b,0)];
  return k===undefined?0:k;
}

/* ---------- karakter varyasyonu (tohumlu, her zaman aynı sonuç) ---------- */
function hash(a,b){
  let h=(a*374761393+b*668265263)>>>0;
  h=((h^(h>>>13))*1274126177)>>>0;
  return ((h^(h>>>16))>>>0)/4294967296;
}
function variation(L,i){
  const a=(L.charVar||0)/100;
  if(!a)return null;
  const s=L.charSeed||7;
  return{
    dx:(hash(i+1,s)-.5)*a*L.size*.045,
    dy:(hash(i+2,s*3+1)-.5)*a*L.size*.075,
    rot:(hash(i+3,s*7+5)-.5)*a*.14,
    sc:1+(hash(i+4,s*11+9)-.5)*a*.16
  };
}

/* ---------- yerleşim ---------- */
function setFontPlain(L,px){mctx.font=Doc.fontStr(L,px);if(hasLS)mctx.letterSpacing='0px';}
function runKey(L){
  return[L.text,L.font,L.weight,L.italic,L.size,L.lead,L.track,L.autoW,L.autoW?0:L.boxW,L.upper,L.optical||0].join('|');
}
/* {lines:[{li,chars:[{ch,i,x,w,adv}],w,y}],total} — ölçüler katmanın yerel koordinatında */
function run(L){
  const key=runKey(L);
  if(L._run&&L._run.key===key)return L._run;
  const lay=Doc.layoutText(L);
  setFontPlain(L,L.size);
  const tr=L.track*L.size,opt=(L.optical||0)/100;
  const lines=[];let idx=0;
  for(let li=0;li<lay.lines.length;li++){
    const s=lay.lines[li],chars=[];let x=0;
    for(let ci=0;ci<s.length;ci++){
      const ch=s[ci],w=mctx.measureText(ch).width;
      let adv=w+tr;
      if(ci<s.length-1)adv-=opt*optPair(ch,s[ci+1])*L.size;
      chars.push({ch,i:idx++,x,w,adv});
      x+=adv;
    }
    const last=chars[chars.length-1];
    lines.push({li,chars,w:last?Math.max(last.x+last.w,x-tr):0,y:li*lay.lh+lay.base});
  }
  const r={key,lines,total:idx,lh:lay.lh};
  Object.defineProperty(L,'_run',{value:r,writable:true,configurable:true,enumerable:false});
  return r;
}
/* satırın sol kenarı, katman merkezine göre */
function lineX(L,ln){
  return L.align==='left'?-L.w/2:L.align==='right'?L.w/2-ln.w:-ln.w/2;
}
/* harfin katman yerelindeki yerleşimi (kullanıcı kaydırması + varyasyon + hareket) */
function place(L,g,ln,warp,total){
  const o=(L.glyphs&&L.glyphs[g.i])||null,v=variation(L,g.i);
  const m=warp?warp(g.i,total,ln.li,g):null;
  let dx=0,dy=0,sc=1,rot=0,a=1;
  if(o){dx+=o.dx||0;dy+=o.dy||0;sc*=(o.sc===undefined?1:o.sc);rot+=o.rot||0;}
  if(v){dx+=v.dx;dy+=v.dy;sc*=v.sc;rot+=v.rot;}
  if(m){dx+=m.dx||0;dy+=m.dy||0;sc*=(m.sc===undefined?1:m.sc);rot+=m.rot||0;if(m.a!==undefined)a=m.a;}
  return{cx:lineX(L,ln)+g.x+g.w/2+dx,cy:-L.h/2+ln.y+dy,sc,rot,a};
}
/* harf düzeyinde çizmek gerekiyor mu? */
function active(L,warp){
  return!!(warp||L.optical>0||L.charVar>0||L.inflate>0||(L.glyphs&&Object.keys(L.glyphs).length));
}

/* ---------- çizim ---------- */
function strokeW(L){return Math.max(.5,L.size*L.strokeW/100);}
/* şişme: dolgunun üstüne aynı renkte yuvarlak uçlu kontur — harf kalınlaşır.
   Pay harf boyuna göre sınırlı tutulur, yoksa kapalı gözler (a, e, o) dolar. */
function inflateW(L,infl){return L.size*.085*infl;}
function drawGlyph(x,L,ch,mode,infl){
  const gx=-mctx.measureText(ch).width/2;
  if(mode==='outline'){x.lineWidth=strokeW(L);x.strokeText(ch,gx,0);return;}
  if(infl>0){x.lineJoin='round';x.lineCap='round';x.lineWidth=inflateW(L,infl);x.strokeText(ch,gx,0);}
  x.fillText(ch,gx,0);
}
function draw(x,L,opts){
  const warp=opts&&opts.warp,r=run(L);
  setFontPlain(L,L.size);
  x.font=Doc.fontStr(L,L.size);if(hasLS)x.letterSpacing='0px';
  x.textBaseline='alphabetic';x.textAlign='left';
  x.fillStyle=x.strokeStyle=L.color;
  const infl=(L.inflate||0)/100,a0=x.globalAlpha;
  for(const ln of r.lines){
    const mode=L.style==='mix'?(ln.li%2?'outline':'fill'):L.style;
    for(const g of ln.chars){
      if(g.ch===' ')continue;
      const p=place(L,g,ln,warp,r.total);
      x.save();
      if(p.a!==1)x.globalAlpha=a0*Math.max(0,Math.min(1,p.a));
      x.translate(p.cx,p.cy);
      if(p.rot)x.rotate(p.rot);
      if(p.sc!==1)x.scale(p.sc,p.sc);
      drawGlyph(x,L,g.ch,mode,infl);
      x.restore();
    }
  }
  x.globalAlpha=a0;
}

/* ---------- harf kutuları, isabet testi ---------- */
/* warp verilirse kutular hareket eden harflerin üstünde durur */
function boxes(L,warp){
  const r=run(L),out=[],up=L.size*.78,dn=L.size*.22;
  for(const ln of r.lines)for(const g of ln.chars){
    if(g.ch===' ')continue;
    const p=place(L,g,ln,warp,r.total);
    out.push({i:g.i,ch:g.ch,cx:p.cx,cy:p.cy,w:Math.max(g.w,L.size*.18)*p.sc,h:(up+dn)*p.sc,
      oy:-(up-dn)/2*p.sc,rot:p.rot,line:ln.li});
  }
  return out;
}
function hit(L,q,warp){
  const bs=boxes(L,warp);
  for(let i=bs.length-1;i>=0;i--){
    const b=bs[i],c=Math.cos(-b.rot),s=Math.sin(-b.rot);
    const dx=q.x-b.cx,dy=q.y-(b.cy+b.oy);
    const lx=dx*c-dy*s,ly=dx*s+dy*c;
    if(Math.abs(lx)<=b.w/2&&Math.abs(ly)<=b.h/2)return b;
  }
  return null;
}
function get(L,i,warp){return boxes(L,warp).find(b=>b.i===i)||null;}
/* o anda ekranda görünen hâli için geçerli hareket fonksiyonu */
function liveWarp(L){
  return(window.Motion&&Motion.has()&&L.mot&&L.mot.kind&&L.mot.kind!=='none')?Motion.warp(L,Motion.time):null;
}
function slot(L,i){
  if(!L.glyphs)L.glyphs={};
  return L.glyphs[i]||(L.glyphs[i]={dx:0,dy:0,sc:1,rot:0});
}
function nudge(L,i,dx,dy){const g=slot(L,i);g.dx=(g.dx||0)+dx;g.dy=(g.dy||0)+dy;}
function reset(L,i){
  if(!L.glyphs)return;
  if(i===undefined)L.glyphs=null;
  else{delete L.glyphs[i];if(!Object.keys(L.glyphs).length)L.glyphs=null;}
}
function count(L){return run(L).total;}
function order(L){return boxes(L).map(b=>b.i);}

window.Glyph={run,draw,boxes,hit,get,slot,nudge,reset,active,count,order,place,lineX,variation,optPair,strokeW,inflateW,liveWarp};
})();
