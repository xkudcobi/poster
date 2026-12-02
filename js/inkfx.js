/* POSTER — mürekkep efekt yığını: katmanın üstüne sırayla binen doku efektleri.

   Özgün motorun bu kısmı shader değil, düpedüz 2D canvas işi — bize birebir oturuyor.
   Yığın iki parçaya ayrılıyor:

   ÖNCE (ham çizim üstünde, yayılma boru hattından önce)
     · pikselleştirme — hücre ortalaması alınıp kare olarak geri basılıyor
     · tram (halftone) — döndürülmüş ızgarada, hücrenin kapsamasıyla büyüyen noktalar.
       Tram açıkken yayılma/eşik/renklendirme hiç çalışmaz: noktalar zaten son görüntü.

   SONRA (renklendirilmiş katman üstünde)
     kontur → parlama → maske → bulanıklık → mürekkep yoğunluğu
     → kâğıt (çarp) → mürekkep dokusu (ekran) → tanecik (bindirme) → balıkgözü

   Bir uyarlama var: özgün araçta kâğıt/tanecik tüm posteri kaplıyor, bizde bunlar bir
   KATMAN efekti. Doku uygulandıktan sonra katmanın kendi kapsamasına geri kırpıyoruz,
   yoksa doku katmanın dikdörtgenini boyar. Tüm posteri kaplayan kâğıt ayrı bir iş. */
(function(){

const TYPES=['pixelate','halftone','offset','glow','mask','blur','inkDensity','paper','ink','grain','fisheye'];
const NAME={pixelate:'Pikselleştirme',halftone:'Tram',offset:'Kontur',glow:'Parlama',mask:'Maske',
  blur:'Bulanıklık',inkDensity:'Mürekkep yoğunluğu',paper:'Kâğıt dokusu',ink:'Mürekkep dokusu',
  grain:'Tanecik',fisheye:'Balıkgözü'};
/* özgün araçtaki tip varsayılanları */
const DEF={
  pixelate:{pixelSize:8,gap:0,threshold:0,aspect:1},
  halftone:{dotSize:20,gap:2,contrast:65,angle:45,blur:3.5,threshold:50,bleed:0},
  offset:{amount:24,color:'#ffffff',fill:true,fillHoles:true,smooth:0},
  glow:{mode:'outer',color:'#00e5ff',autoColor:true,spread:16,opacity:.5,choke:0},
  mask:{index:0,opacity:1,contrast:90,scale:0,moveX:0,moveY:0},
  blur:{blur:5,opacity:1},
  inkDensity:{amount:50,contrast:50},
  paper:{index:16,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
  ink:{index:18,opacity:.8,contrast:0,scale:0,moveX:0,moveY:0},
  grain:{size:1.8,roughness:.25,amount:.5,seed:1},
  fisheye:{intensity:100}
};
/* çizim sırası: kâğıt altta, mürekkep üstünde, tanecik en üstte */
const ORDER={offset:0,glow:1,mask:2,blur:3,inkDensity:4,paper:5,ink:6,grain:7,fisheye:8};

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const clamp01=v=>clamp(v,0,1);
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c;};
const hex=(c,d)=>(typeof c==='string'&&/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim()))?c.trim():d;

/* katmanın ham çizimi yapılırken bağlamda dönüşüm açık bırakılıyor; piksel işi yapan her
   geçiş temiz bir koordinatta çalışmalı, yoksa çizim kayar ve ölçeklenir */
function reset(canvas){
  const x=canvas.getContext('2d');
  x.setTransform(1,0,0,1,0,0);
  x.globalAlpha=1;x.globalCompositeOperation='source-over';x.filter='none';
  return x;
}
const make=(type,o)=>Object.assign({type,on:true,id:type+'-'+Math.random().toString(36).slice(2,7)},DEF[type]||{},o||{});
const layers=p=>((p&&p.fx)||[]).filter(f=>f&&f.on&&DEF[f.type]);
const has=(p,t)=>layers(p).some(f=>f.type===t);
const of_=(p,t)=>layers(p).filter(f=>f.type===t);

/* ---------- tohumlu rastgele (özgün: mulberry benzeri) ---------- */
function rng(seed){
  let t=seed>>>0;
  return function(){
    t=t+1831565813|0;
    let e=Math.imul(t^t>>>15,1|t);
    e=e+Math.imul(e^e>>>7,61|e)^e;
    return ((e^e>>>14)>>>0)/4294967296;
  };
}

/* ---------- tanecik dokusu (gri gürültü, önbellekli) ---------- */
const grainCache=new Map();
function grainTex(o,w,h){
  const key=[o.size,o.roughness,o.seed,w,h].join(':');
  let c=grainCache.get(key);
  if(c)return c;
  const gw=Math.max(1,Math.ceil(w/Math.max(.25,o.size))),gh=Math.max(1,Math.ceil(h/Math.max(.25,o.size)));
  c=cv(gw,gh);
  const x=c.getContext('2d'),im=x.createImageData(gw,gh),d=im.data;
  const rnd=rng(o.seed||1),f=o.roughness*2,base=128*(1-f);
  for(let i=0;i<d.length;i+=4){
    const v=clamp(rnd()*255*f+base,0,255);
    d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;
  }
  x.putImageData(im,0,0);
  grainCache.set(key,c);
  if(grainCache.size>24)grainCache.delete(grainCache.keys().next().value);
  return c;
}

/* ---------- mürekkep yoğunluğu: yumuşak perlin benzeri alanla kapsamayı kemir ---------- */
let densField=null,densKey='';
function density(x,w,h,amount,contrast,r){
  if(!(amount>0))return;
  const key=w+':'+h+':'+r;
  if(!densField||densKey!==key){
    /* değer gürültüsünün 5 oktavı; eğim tabanlı perlin yerine Bleed'in fbm'i yeterli */
    const f=new Float32Array(w*h),s=.005/Math.max(.05,r);
    for(let y=0;y<h;y++)for(let i=0;i<w;i++)
      f[y*w+i]=clamp01(Bleed._fbm((i*s+100)*8,(y*s+100)*8,1337,5)*.5+.5);
    densField=f;densKey=key;
  }
  const m=cv(w,h),mx=m.getContext('2d'),im=mx.createImageData(w,h),d=im.data;
  const a=amount/100,c=contrast/100;
  for(let i=0;i<densField.length;i++){
    const t=clamp01(.5+(densField[i]-.5)*(1+c*4));
    d[i*4]=d[i*4+1]=d[i*4+2]=255;
    d[i*4+3]=Math.round(255-t*a*255);
  }
  mx.putImageData(im,0,0);
  x.save();x.globalCompositeOperation='destination-in';x.drawImage(m,0,0);x.restore();
}

/* ---------- görsel dokuyu katmanın kutusuna oturt (özgün `Oh`/`Hh`) ---------- */
function fitTex(img,o,w,h,gray){
  const z=1+(o.scale||0)/100*2;
  const ar=img.width/img.height,box=w/h;
  let bw,bh;
  if(ar>box){bh=h;bw=h*ar;}else{bw=w;bh=w/ar;}
  bw*=z;bh*=z;
  const dx=(o.moveX||0)/100*Math.max(0,bw-w)/2,dy=(o.moveY||0)/100*Math.max(0,bh-h)/2;
  const c=cv(w,h),x=c.getContext('2d');
  x.imageSmoothingQuality='high';
  if(o.contrast>0)x.filter='contrast('+(1+o.contrast/100)+')';
  x.drawImage(img,(w-bw)/2+dx,(h-bh)/2+dy,bw,bh);
  x.filter='none';
  if(gray){
    /* maske: parlaklık → alfa, opaklık kadar beyaza doğru yumuşatılıyor */
    const im=x.getImageData(0,0,w,h),d=im.data,op=clamp01(o.opacity==null?1:o.opacity);
    for(let i=0;i<d.length;i+=4){
      const l=(.299*d[i]+.587*d[i+1]+.114*d[i+2])*op+255*(1-op);
      d[i]=d[i+1]=d[i+2]=255;d[i+3]=Math.round(clamp01(l/255)*255);
    }
    x.putImageData(im,0,0);
  }
  return c;
}

/* ---------- parlamanın kazancı: bulanıklık alfayı düşürür, geri kaldırıyoruz ---------- */
function gainOf(data){
  const hist=new Uint32Array(256);let n=0;
  for(let i=3;i<data.length;i+=4){const v=data[i];if(v>0){hist[v]++;n++;}}
  if(!n)return 0;
  const need=n*.99;let acc=0;
  for(let i=1;i<256;i++){acc+=hist[i];if(acc>=need)return i/255;}
  return 1;
}
function boost(c,w,h){
  const s=Math.max(w,h),k=s>256?256/s:1;
  const t=cv(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)));
  t.getContext('2d').drawImage(c,0,0,t.width,t.height);
  const g0=gainOf(t.getContext('2d').getImageData(0,0,t.width,t.height).data);
  const g=g0>.01?Math.min(8,1/g0):1;
  if(g<=1)return c;
  const n=Math.ceil(g),out=cv(w,h),x=out.getContext('2d');
  x.globalCompositeOperation='lighter';x.globalAlpha=Math.min(1,g/n);
  for(let i=0;i<n;i++)x.drawImage(c,0,0);
  return out;
}
/* boğma eğrisi: alfanın alt kısmını kesip kalanı yumuşatıyor */
function chokeA(c,w,h,amount){
  const k=clamp(amount/100,0,.99);
  if(k<=0)return;
  const x=c.getContext('2d'),im=x.getImageData(0,0,w,h),d=im.data,k2=k*k;
  for(let i=3;i<d.length;i+=4){
    const v=d[i]/255;
    const u=v<=k?0:Math.min(1,(v-k)/(1-k));
    d[i]=Math.round((u*(1-k2)+u*u*(3-2*u)*k2)*255);
  }
  x.putImageData(im,0,0);
}

/* ---------- balıkgözü: eliptik köşe eşlemesiyle ters örnekleme ---------- */
const SQ=2*Math.SQRT2;
const grid=(e,t)=>{const n=2+e*e-t*t;return .5*(Math.sqrt(Math.max(0,n+SQ*e))-Math.sqrt(Math.max(0,n-SQ*e)));};
function bend(u,k){
  const n=clamp(k,-2,2),q=clamp(u,0,1),i=1-n/2;
  return i*q+2*(1-i)*q*q+(i-1)*q*q*q;
}
function fisheye(x,w,h,intensity){
  const k=clamp(intensity,-200,100)/100;
  if(!k)return;
  /* eğim negatifse yarıçap büyür, ölçek küçülür (özgün üst/alt uçları) */
  const a=clamp(intensity,-200,100);
  let radius=100,scale=100;
  if(a<0){const m=Math.min(1,a/-200);radius=100+50*m;scale=100-40*m;}
  const rx=Math.max(1,w/2*(radius/100)),ry=Math.max(1,h/2*(radius/100));
  const cx=w/2,cy=h/2,corner=k>0?Math.min(1,k):0,zoom=scale/100;
  const src=x.getImageData(0,0,w,h).data,out=x.createImageData(w,h),d=out.data;
  for(let y=0;y<h;y++)for(let i=0;i<w;i++){
    const o=(y*w+i)*4;
    let nx=(i-cx)/rx,ny=(y-cy)/ry;
    let ox=nx,oy=ny;
    const rr=Math.sqrt(nx*nx+ny*ny);
    if(rr>0&&rr<=1){const s=bend(rr,k)/rr;ox=nx*s;oy=ny*s;}
    if(corner>0){
      const ax=Math.abs(ox),ay=Math.abs(oy),lim=1-corner;
      if(ax>lim&&ay>lim){
        const u=(ax-lim)/corner,v=(ay-lim)/corner;
        if(u*u+v*v>1.000000001)continue;
        ox=Math.sign(ox)*(lim+grid(u,v)*corner);
        oy=Math.sign(oy)*(lim+grid(v,u)*corner);
      }
    }
    const sx=cx+ox/(zoom>0?zoom:1)*(w/2),sy=cy+oy/(zoom>0?zoom:1)*(h/2);
    if(!(sx>=0&&sx<w-1&&sy>=0&&sy<h-1))continue;
    const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
    const p0=(y0*w+x0)*4,p1=p0+4,p2=p0+w*4,p3=p2+4;
    for(let ch=0;ch<4;ch++){
      const t0=src[p0+ch]+(src[p1+ch]-src[p0+ch])*fx;
      const t1=src[p2+ch]+(src[p3+ch]-src[p2+ch])*fx;
      d[o+ch]=t0+(t1-t0)*fy+.5|0;
    }
  }
  x.putImageData(out,0,0);
}

/* ---------- kontur: şekli büyütüp altına koyuyoruz ---------- */
function outline(x,w,h,o,r,inkColor){
  const amt=Math.abs(o.amount||0)*r;
  if(amt<.5)return;
  const src=cv(w,h);src.getContext('2d').drawImage(x.canvas,0,0);
  const sil=cv(w,h),sx=sil.getContext('2d');
  /* şekli her yöne ötelemeyle büyüt (yuvarlak birleşim) — ayrı bir mesafe alanı gerekmiyor */
  const steps=Math.max(8,Math.min(64,Math.ceil(amt*2)));
  for(let i=0;i<steps;i++){
    const t=i/steps*Math.PI*2;
    sx.drawImage(src,Math.cos(t)*amt,Math.sin(t)*amt);
  }
  if(o.smooth>0){
    const t=cv(w,h);t.getContext('2d').drawImage(sil,0,0);
    sx.clearRect(0,0,w,h);
    sx.filter='blur('+(o.smooth/100*amt*.5)+'px)';sx.drawImage(t,0,0);sx.filter='none';
    const im=sx.getImageData(0,0,w,h),d=im.data;
    for(let i=3;i<d.length;i+=4)d[i]=d[i]>128?255:0;
    sx.putImageData(im,0,0);
  }
  sx.globalCompositeOperation='source-in';
  sx.fillStyle=o.fill===false?(inkColor||'#ffffff'):hex(o.color,'#ffffff');
  sx.fillRect(0,0,w,h);
  x.save();x.globalCompositeOperation='destination-over';x.drawImage(sil,0,0);x.restore();
}

/* ---------- parlama ---------- */
function glow(x,w,h,o,r,inkColor){
  const op=clamp01(o.opacity==null?.5:o.opacity);
  if(op<=0)return;
  const col=hex(o.autoColor?inkColor:o.color,'#00e5ff');
  const src=cv(w,h);src.getContext('2d').drawImage(x.canvas,0,0);
  let lay=cv(w,h);const lx=lay.getContext('2d');
  if(o.mode==='inner'){
    lx.fillStyle=col;lx.fillRect(0,0,w,h);
    lx.globalCompositeOperation='destination-out';lx.drawImage(src,0,0);
  }else{
    lx.drawImage(src,0,0);
    lx.globalCompositeOperation='source-in';lx.fillStyle=col;lx.fillRect(0,0,w,h);
  }
  const sp=(o.spread==null?16:o.spread)*r;
  if(sp>.5){
    const t=cv(w,h),tx=t.getContext('2d');
    tx.filter='blur('+sp+'px)';tx.drawImage(lay,0,0);tx.filter='none';
    lay=t;
  }
  if(o.mode==='inner'){
    chokeA(lay,w,h,o.choke||0);
    const ix=lay.getContext('2d');
    ix.globalCompositeOperation='destination-in';ix.drawImage(src,0,0);
    x.save();x.globalAlpha=op;x.drawImage(lay,0,0);x.restore();
  }else{
    lay=boost(lay,w,h);
    chokeA(lay,w,h,o.choke||0);
    x.save();x.globalCompositeOperation='destination-over';x.globalAlpha=op;x.drawImage(lay,0,0);x.restore();
  }
}

/* ---------- pikselleştirme (ham çizim üstünde) ---------- */
function pixelate(x,w,h,o,r){
  const s=Math.max(.25,(o.pixelSize||8)*r),gap=Math.max(0,(o.gap||0)*r);
  const asp=clamp(o.aspect||1,.25,4);
  const cw=s*asp,chh=s/asp,stepX=cw+gap,stepY=chh+gap;
  const cols=Math.min(800,Math.max(1,Math.round(w/stepX))),rows=Math.min(800,Math.max(1,Math.round(h/stepY)));
  const sw=w/cols,sh=h/rows;
  if(sw<1.5||sh<1.5)return;
  const fillW=Math.min(1,cw/stepX),fillH=Math.min(1,chh/stepY);
  const cut=50-clamp(Number(o.threshold)||0,-100,100)/2;
  const d=x.getImageData(0,0,w,h).data;
  const skip=Math.max(1,Math.round(Math.min(sw,sh)/4));
  const cells=[];
  for(let ry=0;ry<rows;ry++)for(let cx2=0;cx2<cols;cx2++){
    const x0=Math.max(0,Math.round(cx2*sw)),x1=Math.min(w,Math.round((cx2+1)*sw));
    const y0=Math.max(0,Math.round(ry*sh)),y1=Math.min(h,Math.round((ry+1)*sh));
    let sr=0,sg=0,sb=0,sa=0,n=0;
    for(let y=y0;y<y1;y+=skip)for(let i=x0;i<x1;i+=skip){
      const q=(y*w+i)*4,al=d[q+3]/255;
      sr+=d[q]*al;sg+=d[q+1]*al;sb+=d[q+2]*al;sa+=al;n++;
    }
    if(!n||!sa)continue;
    const cov=sa/n;
    if(!(cov>0&&cov*100>=cut))continue;
    const bw=Math.max(1,Math.round((x1-x0)*fillW)),bh=Math.max(1,Math.round((y1-y0)*fillH));
    cells.push([Math.round(sr/sa),Math.round(sg/sa),Math.round(sb/sa),
      x0+Math.floor((x1-x0-bw)/2),y0+Math.floor((y1-y0-bh)/2),bw,bh]);
  }
  x.clearRect(0,0,w,h);
  x.globalCompositeOperation='source-over';x.globalAlpha=1;
  for(const c of cells){x.fillStyle='rgb('+c[0]+','+c[1]+','+c[2]+')';x.fillRect(c[3],c[4],c[5],c[6]);}
}

/* ---------- tram (ham çizim üstünde, renkli noktalar üretir) ---------- */
function halftone(x,w,h,o,r,inkColor){
  const sc=r;
  const dot=(o.dotSize||12)*sc,gap=(o.gap||0)*sc;
  const extent=Math.max(w,h);
  let count=Math.max(1,Math.round(extent/Math.max(.5,dot+gap)));
  count=Math.min(count,320);
  const step=extent/count;
  const core=dot/Math.max(1e-4,dot+gap);
  const coreStep=step*core,radius=step*.48*core;
  const stride=Math.max(1,Math.round(step/4));
  const ang=(o.angle==null?45:o.angle)*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang);
  const con=clamp(o.contrast==null?50:o.contrast,0,100);

  /* nokta büyüklüğü için bulanık bir kopya okunur */
  const pre=cv(w,h),px=pre.getContext('2d');
  const pb=(o.blur||0)*sc;
  if(pb>0){px.filter='blur('+pb+'px)';}
  px.drawImage(x.canvas,0,0);px.filter='none';
  const d=px.getImageData(0,0,w,h).data;

  /* zemin açık mı koyu mu, ve ne kadar renk oynaması var */
  let dark=true,sd=0;
  {
    let s=0,s2=0,n=0;
    const st=Math.max(4,Math.round(Math.min(w,h)/100));
    for(let y=0;y<h;y+=st)for(let i=0;i<w;i+=st){
      const q=(y*w+i)*4;
      if(d[q+3]<128)continue;
      const l=(.299*d[q]+.587*d[q+1]+.114*d[q+2])/255;
      s+=l;s2+=l*l;n++;
    }
    if(n>=50){const m=s/n;sd=Math.sqrt(Math.max(0,s2/n-m*m));dark=m>=.5;}
  }
  const lumaMix=clamp01(sd*5);
  const c=con/100,pw=2-c*1.85,jit=.35*(1-c);

  x.clearRect(0,0,w,h);
  x.globalCompositeOperation='source-over';x.globalAlpha=1;
  x.fillStyle=hex(inkColor,'#000000');
  const cx=w/2,cy=h/2,half=Math.round(coreStep/2);
  for(let gy=-count;gy<=count;gy++){
    const yy=gy*step;
    for(let gx=-count;gx<=count;gx++){
      const xx=gx*step;
      const ux=xx*ca-yy*sa+cx,uy=xx*sa+yy*ca+cy;
      const ix=Math.round(ux),iy=Math.round(uy);
      if(ix<0||ix>=w||iy<0||iy>=h)continue;
      const x0=Math.max(0,ix-half),y0=Math.max(0,iy-half);
      const x1=Math.min(w-1,ix+half),y1=Math.min(h-1,iy+half);
      let sa2=0,sl=0,n=0;
      for(let y=y0;y<=y1;y+=stride)for(let i=x0;i<=x1;i+=stride){
        const q=(y*w+i)*4;
        if(d[q+3]<26)continue;
        sa2+=d[q+3];sl+=.299*d[q]+.587*d[q+1]+.114*d[q+2];n++;
      }
      if(!n)continue;
      const cov=sa2/(n*255),lum=sl/(n*255);
      const v=dark?1-lum:lum;
      let t=cov*(1-lumaMix+lumaMix*v);
      const lx=ux/sc,ly=uy/sc;
      t+=(Math.sin(lx*.037+ly*.029)*.5+Math.sin(lx*.073-ly*.051)*.25+Math.sin(lx*.119+ly*.097)*.125)*jit;
      const rad=Math.pow(clamp01(t),pw)*radius;
      if(rad<.3)continue;
      x.beginPath();x.arc(ux,uy,rad,0,Math.PI*2);x.fill();
    }
  }
  /* taşma + eşik: noktaları şişirip yeniden kesmek onları birleştirir */
  const bleed=(o.bleed||0)*sc,th=o.threshold==null?50:o.threshold;
  if(bleed>0||th!==50){
    if(bleed>0){
      const t=cv(w,h);t.getContext('2d').drawImage(x.canvas,0,0);
      x.clearRect(0,0,w,h);
      x.filter='blur('+bleed+'px)';x.drawImage(t,0,0);x.filter='none';
    }
    const im=x.getImageData(0,0,w,h),dd=im.data;
    const k=Math.pow(clamp01(1-th/100),1.5);
    for(let i=3;i<dd.length;i+=4){
      const a=dd[i]/255;
      if(a<=0)continue;
      dd[i]=Math.round(clamp01(a*1500-1500*k)*255);
    }
    x.putImageData(im,0,0);
  }
}

/* ---------- yığını uygula ---------- */
/* ÖNCE: ham çizim üstünde. canvas yerinde değişir. */
function pre(canvas,p,r,inkColor){
  const L=layers(p);
  if(!L.length)return;
  const x=reset(canvas),w=canvas.width,h=canvas.height;
  for(const o of of_(p,'pixelate'))pixelate(x,w,h,o,r);
  for(const o of of_(p,'halftone'))halftone(x,w,h,o,r,inkColor);
}
/* SONRA: renklendirilmiş katman üstünde. */
function post(canvas,p,r,inkColor){
  const L=layers(p).filter(f=>f.type!=='pixelate'&&f.type!=='halftone')
    .sort((a,b)=>(ORDER[a.type]??99)-(ORDER[b.type]??99));
  if(!L.length)return;
  const x=reset(canvas),w=canvas.width,h=canvas.height;
  /* dokular katmanın dikdörtgenini boyamasın: kapsamayı saklıyoruz */
  let shape=null;
  if(L.some(f=>f.type==='paper'||f.type==='ink'||f.type==='grain')){
    shape=cv(w,h);shape.getContext('2d').drawImage(canvas,0,0);
  }
  for(const o of L){
    if(o.type==='offset')outline(x,w,h,o,r,inkColor);
    else if(o.type==='glow')glow(x,w,h,o,r,inkColor);
    else if(o.type==='mask'){
      const im=Bleed.asset('disp',o.index);
      if(!im)continue;
      const m=fitTex(im,o,w,h,true);
      x.save();x.globalCompositeOperation='destination-in';x.drawImage(m,0,0);x.restore();
    }
    else if(o.type==='blur'){
      if(!(o.blur>0)||!(o.opacity>0))continue;
      const t=cv(w,h);t.getContext('2d').drawImage(canvas,0,0);
      x.clearRect(0,0,w,h);
      x.filter='blur('+(o.blur*r)+'px)';x.drawImage(t,0,0);x.filter='none';
      /* opaklık 1'in altındaysa keskin kopya geri karıştırılıyor */
      if(o.opacity<1){x.globalAlpha=1-o.opacity;x.drawImage(t,0,0);x.globalAlpha=1;}
    }
    else if(o.type==='inkDensity')density(x,w,h,o.amount,o.contrast,r);
    else if(o.type==='grain'){
      const g=grainTex({size:(o.size||1)*r,roughness:o.roughness,seed:o.seed||1},w,h);
      x.save();x.globalCompositeOperation='overlay';x.globalAlpha=clamp01(o.amount);
      x.drawImage(g,0,0,w,h);x.restore();
    }
    else if(o.type==='paper'||o.type==='ink'){
      const im=Bleed.asset(o.type,o.index);
      if(!im||!(o.opacity>0))continue;
      const t=fitTex(im,o,w,h,false);
      x.save();
      x.globalCompositeOperation=o.type==='ink'?'screen':'multiply';
      x.globalAlpha=clamp01(o.opacity);
      x.drawImage(t,0,0);x.restore();
    }
    else if(o.type==='fisheye')fisheye(x,w,h,o.intensity==null?100:o.intensity);
  }
  if(shape){x.save();x.globalCompositeOperation='destination-in';x.drawImage(shape,0,0);x.restore();}
}

/* efektlerin taşırdığı ek pay (1000 px'e göre) */
function pad(p){
  let m=0;
  for(const o of layers(p)){
    if(o.type==='offset')m=Math.max(m,Math.abs(o.amount||0)*1.2);
    else if(o.type==='glow')m=Math.max(m,(o.spread||0)*2.5);
    else if(o.type==='blur')m=Math.max(m,(o.blur||0)*2.5);
    else if(o.type==='halftone')m=Math.max(m,((o.dotSize||12)+(o.gap||0))/2*2+(o.bleed||0)*2.5);
    else if(o.type==='fisheye')m=Math.max(m,40);
  }
  return m;
}
/* tram varsa yayılma/eşik/renklendirme hiç çalışmaz — özgün motor da böyle */
const htOnly=p=>has(p,'halftone');

window.BleedFX={TYPES,NAME,DEF,ORDER,make,layers,has,of:of_,pre,post,pad,htOnly,
  _grainTex:grainTex,_fitTex:fitTex,_fisheye:fisheye,_halftone:halftone,_pixelate:pixelate,
  _glow:glow,_outline:outline,_boost:boost,_chokeA:chokeA,_rng:rng};
})();
