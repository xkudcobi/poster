/* POSTER — mürekkep yayılması (ink bleed): katmanın kapsama kanalını bozup yeniden keser.
   Dokular ve displacement görselleri: assets/ink, assets/paper, assets/disp.

   İşin özü iki geçiş: kapsama alanı önce ağır bulanıklaştırılır, sonra neredeyse ikili bir
   eşikle yeniden kesilir. İnce bölgeler kopar, yakın darbeler birleşir, köşeler yuvarlanır —
   mürekkebin kâğıtta yayılması böyle görünür. Eşik sabit genişlikte değil: yerel eğime göre
   ölçülür, böylece 25 px bulanıklıktan sonra bile kenar keskin ve pürüzsüz kalır.

   Sıra: bulanıklaştır → türbülans (grunge) → eşikle → yıprat (distress) → harita ile ötele
         → renklendir (+ mürekkep dokusu) */
(function(){
const DEF={on:false,
  blur:3,thick:0,                                   /* yayılma ve eşik */
  grunge:true,rough:5,freq:.04,oct:6,disp:3,seed:1234,
  uneven:false,unAmt:6,unScale:8.01,unCov:.5,unSeed:1337,  /* düzensiz yayılma */
  dist:false,distAmt:40,distMix:1,distSize:1,distBlur:.5,distSeed:77,choke:0,
  dist2:false,dist2Amt:.7,dist2Size:8.01,dist2Mix:.5,dist2Seed:0, /* ikinci yıpratma alanı */
  map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,
  tex:-1,texOp:.8};
const MAXW=1400;                    /* çalışma çözünürlüğü tavanı (ekran önizlemesi) */
const COUNT={disp:85,ink:20,paper:20};
const DISP_N=COUNT.disp,TEX_N=COUNT.ink;

/* "boyut" kaydırıcısını gürültü frekansına çeviren eşleme (özgün `ru`).
   t = 1000/3000·r = r/3; referans hücre NU'dan küçük istenirse frekans 1'e sabitlenip
   fark tohuma kaydırılıyor — yoksa çok küçük ölçeklerde desen tekrar etmeye başlıyor. */
const NU=.0267;
const spacing=(scale,t)=>{const n=Math.max(.000267,scale||1);return (n<NU?1:NU/n)/t;};
const subSeed=scale=>{const n=Math.max(.000267,scale||1);return n<NU?(NU/n-1)*.37:0;};

const clamp01=v=>v<0?0:v>1?1:v;
/* yalnız efekt yığını açıkken de (yayılma kapalı) katmanı kendi tamponuna almamız gerekiyor */
const active=L=>!!(L&&L.ink&&(L.ink.on||(L.ink.fx||[]).some(f=>f&&f.on)));
function par(L){return Object.assign({},DEF,L.ink||{});}

/* ---------- gürültü: 2B değer gürültüsü + fBm (hash'e tohum girer) ---------- */
function hash12(x,y,s){
  let px=(x+s)%1,py=(y+s)%1,pz=(x*.3172+y*.7231+s)%1;
  if(px<0)px+=1;if(py<0)py+=1;if(pz<0)pz+=1;
  const d=px*(py+19.19)+py*(pz+19.19)+pz*(px+19.19);
  px+=d;py+=d;pz+=d;
  const v=(px+py)*pz;
  return v-Math.floor(v);
}
function vnoise(x,y,s){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);
  const a=hash12(ix,iy,s),b=hash12(ix+1,iy,s),c=hash12(ix,iy+1,s),d=hash12(ix+1,iy+1,s);
  return (a+(b-a)*ux)+((c+(d-c)*ux)-(a+(b-a)*ux))*uy;
}
/* tohum hash'in içine kesirli girmeli: hash fract(p+s) ile başladığı için tam sayı bir
   tohum alanı hiç değiştirmiyor (özgün shader'da da öyle). Altın oranla kesire taşıyoruz. */
const frac=v=>v-Math.floor(v);
const seedOf=(seed,i)=>frac(seed*.6180339887498949+i*.7548776662466927);
function fbm(x,y,seed,oct){
  let total=0,amp=1,norm=0,f=1;
  const n=Math.max(1,Math.min(8,oct|0));
  for(let i=0;i<n;i++){
    total+=(vnoise(x*f,y*f,seedOf(seed,i))*2-1)*amp;
    norm+=amp;amp*=.5;f*=2;
  }
  return total/Math.max(norm,1e-4);
}

/* ---------- ayrılabilir kutu bulanıklığı, üç geçiş ≈ gauss ---------- */
function boxHalf(std){return Math.max(1,Math.round(std*1.3)); }
function boxPass(src,dst,w,h,half,horiz){
  const n=2*half+1;
  if(horiz){
    for(let y=0;y<h;y++){
      const row=y*w;let sum=0;
      for(let i=-half;i<=half;i++)sum+=src[row+Math.min(w-1,Math.max(0,i))];
      for(let x=0;x<w;x++){
        dst[row+x]=sum/n;
        sum-=src[row+Math.min(w-1,Math.max(0,x-half))];
        sum+=src[row+Math.min(w-1,Math.max(0,x+half+1))];
      }
    }
  }else{
    for(let x=0;x<w;x++){
      let sum=0;
      for(let i=-half;i<=half;i++)sum+=src[Math.min(h-1,Math.max(0,i))*w+x];
      for(let y=0;y<h;y++){
        dst[y*w+x]=sum/n;
        sum-=src[Math.min(h-1,Math.max(0,y-half))*w+x];
        sum+=src[Math.min(h-1,Math.max(0,y+half+1))*w+x];
      }
    }
  }
}
function blurBuf(buf,w,h,std){
  if(std<=.05)return buf;
  const half=boxHalf(std),tmp=new Float32Array(buf.length);
  for(let p=0;p<3;p++){boxPass(buf,tmp,w,h,half,true);boxPass(tmp,buf,w,h,half,false);}
  return buf;
}

/* ---------- çift doğrusal örnekleme ---------- */
function sample(buf,w,h,x,y){
  if(x<0)x=0;else if(x>w-1)x=w-1;
  if(y<0)y=0;else if(y>h-1)y=h-1;
  const x0=x|0,y0=y|0,x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1);
  const fx=x-x0,fy=y-y0,r0=y0*w,r1=y1*w;
  const a=buf[r0+x0],b=buf[r0+x1],c=buf[r1+x0],d=buf[r1+x1];
  return (a+(b-a)*fx)+((c+(d-c)*fx)-(a+(b-a)*fx))*fy;
}

/* ---------- türbülans: fBm ile yerel öteleme ---------- */
function turbulence(buf,w,h,scale,freq,oct,seed){
  if(scale<=.05)return buf;
  const src=Float32Array.from(buf),sx=seed,sy=seed+11.37;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const nx=fbm(x*freq,y*freq,sx,oct)*.5+.5,ny=fbm(x*freq,y*freq,sy,oct)*.5+.5;
    buf[y*w+x]=sample(src,w,h,x+(nx-.5)*scale,y+(ny-.5)*scale);
  }
  return buf;
}

/* ---------- eşik: ramp genişliği yerel eğimden türer ----------
   sabit genişlikli bir smoothstep bulanık alanda ya yumuşak ya basamaklı çıkıyor;
   eğime bağlayınca geçiş hep ~1 piksellik gerçek kapsamaya denk geliyor. */
function threshold(buf,w,h,gain,offset,ramp){
  const src=Float32Array.from(buf);
  const t=clamp01(-offset/gain);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,a=src[i];
    if(ramp<=1e-4){buf[i]=clamp01(a*gain+offset);continue;}
    const xl=src[i-(x>0?1:0)],xr=src[i+(x<w-1?1:0)];
    const yu=src[i-(y>0?w:0)],yd=src[i+(y<h-1?w:0)];
    const g=Math.max(.5*(Math.abs(xr-xl)+Math.abs(yd-yu)),1/255);
    const hw=Math.max(.5*g*ramp,.5/255);
    const e0=t-hw,e1=t+hw;
    const u=clamp01((a-e0)/Math.max(e1-e0,1e-6));
    buf[i]=u*u*(3-2*u);
  }
  return buf;
}
/* kalınlık (−200..200) eşik noktasını taşır; üs ince uçta daha ince ayar verir */
const cutFor=thick=>Math.pow(clamp01((200-thick)/400),1.5);

/* ---------- gürültü alanı (yıpratma için) ---------- */
function noiseField(w,h,freq,oct,seed){
  const f=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)f[y*w+x]=fbm(x*freq,y*freq,seed,oct)*.5+.5;
  return f;
}

/* ---------- ayrılabilir min/max morfoloji ---------- */
function morph(buf,w,h,half,grow){
  if(half<1)return buf;
  const tmp=new Float32Array(buf.length);
  const run=(src,dst,horiz)=>{
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let acc=grow?0:1;
      for(let i=-half;i<=half;i++){
        const xx=horiz?Math.min(w-1,Math.max(0,x+i)):x;
        const yy=horiz?y:Math.min(h-1,Math.max(0,y+i));
        const v=src[yy*w+xx];
        acc=grow?(v>acc?v:acc):(v<acc?v:acc);
      }
      dst[y*w+x]=acc;
    }
  };
  run(buf,tmp,true);run(tmp,buf,false);
  return buf;
}

/* ---------- görsel varlıklar: istenince yüklenir ---------- */
const imgs=new Map();let onLoad=null,gen=0;
function asset(kind,i){
  if(i==null||i<0)return null;
  const n=COUNT[kind]||TEX_N;
  const k=kind+'-'+String(((i%n)+n)%n).padStart(2,'0');
  let e=imgs.get(k);
  if(e===undefined){
    const im=new Image();
    imgs.set(k,null);
    im.onload=()=>{imgs.set(k,im);gen++;if(onLoad)onLoad();};
    im.onerror=()=>{imgs.set(k,false);gen++;};
    im.src='assets/'+kind+'/'+k+'.webp';
    return null;
  }
  return e||null;
}
/* bir görseli w×h gri tampona indir */
function grayOf(img,w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.imageSmoothingQuality='high';
  x.drawImage(img,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,out=new Float32Array(w*h);
  for(let i=0,p=0;i<d.length;i+=4,p++)out[p]=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;
  return out;
}

/* ---------- harita ile öteleme ---------- */
function displaceMap(buf,w,h,mapBuf,sx,sy,contrast,invert){
  if(!mapBuf||(Math.abs(sx)<=.05&&Math.abs(sy)<=.05))return buf;
  const src=Float32Array.from(buf);
  /* haritaların ortalaması 1'e yakın; kontrastı ortalamaya göre uygulamazsak
     slider hemen beyaza kırpıp öteleme yok oluyor */
  let mean=0;for(let i=0;i<mapBuf.length;i++)mean+=mapBuf[i];mean/=mapBuf.length;
  const pivot=invert?1-mean:mean;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let v=mapBuf[y*w+x];if(invert)v=1-v;
    v=clamp01(pivot+(v-pivot)*contrast);
    buf[y*w+x]=sample(src,w,h,x+(v-.5)*sx,y+(v-.5)*sy);
  }
  return buf;
}

/* ---------- ana boru hattı ---------- */
/* srcCanvas: katmanın ham çizimi (alfa = kapsama). Sonuç: renklendirilmiş yeni canvas. */
function process(srcCanvas,p,color,rIn,luma){
  const w=srcCanvas.width,h=srcCanvas.height;
  /* yayılma kapalı, yalnız efekt yığını açık: kapsamaya dokunmuyoruz, katmanın kendi
     renkleri (ör. split'in iki rengi) korunsun diye ham çizimi olduğu gibi geçiriyoruz */
  if(!p.on){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    c.getContext('2d').drawImage(srcCanvas,0,0);
    return c;
  }
  const sx=srcCanvas.getContext('2d'),img=sx.getImageData(0,0,w,h),d=img.data;
  let a=new Float32Array(w*h);
  /* görselde alfa hep dolu olduğu için kapsamayı koyuluktan türetiyoruz */
  if(luma)for(let i=0,q=0;i<d.length;i+=4,q++)
    a[q]=(d[i+3]/255)*clamp01(1-(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255);
  else for(let i=0,q=0;i<d.length;i+=4,q++)a[q]=d[i+3]/255;

  const r=rIn||Math.max(w,h)/1000;         /* parametreler 1000 px'e göre tanımlı */
  const t3=r/3;                            /* özgün motorun ikinci ölçeği: 1000/3000·r */
  const oct=Math.max(1,Math.min(8,p.oct|0));
  const blurStd=p.blur*r;
  blurBuf(a,w,h,blurStd);
  /* gürültü frekansı piksel başınadır ve r/3 ile bölünür — freq büyükse desen incelir */
  if(p.grunge)turbulence(a,w,h,Math.max(0,p.rough+p.disp)*r,
    Math.max(.001,p.freq/Math.max(.0033,t3)),oct,p.seed);

  /* düzensiz yayılma: mürekkep her yerde aynı taşmıyor. şişirilip bulanıklaştırılmış
     bir kopya, gürültüden gelen maskeyle aslın üstüne karışıyor */
  if(p.uneven){
    const m=p.unAmt*r;
    const d=Math.sqrt(Math.max(0,(blurStd+m)*(blurStd+m)-blurStd*blurStd));
    if(d>.05){
      const orig=Float32Array.from(a);
      morph(a,w,h,Math.min(32,Math.max(1,Math.round(d*.6))),true);
      blurBuf(a,w,h,d);
      const n=noiseField(w,h,Math.max(1e-4,spacing(p.unScale,t3)),2,p.unSeed+subSeed(p.unScale));
      const gain=3.5*p.unCov,off=-1.75*p.unCov;
      for(let i=0;i<a.length;i++){
        const mk=clamp01(n[i]*gain+off);
        a[i]=orig[i]+(a[i]-orig[i])*mk;
      }
    }
  }

  threshold(a,w,h,1500,-1500*cutFor(p.thick),1);

  if(p.dist&&p.distAmt>0){
    /* yıpratma gürültüsünün sıklığı yalnız benek boyutundan gelir (grunge frekansından değil) */
    const f=Math.max(1e-4,spacing(p.distSize,t3));
    const n=noiseField(w,h,f,oct,p.distSeed+subSeed(p.distSize));
    blurBuf(n,w,h,Math.max(.1,p.distBlur*t3));
    /* ikinci, daha iri alan birinciyi çarparak beneği öbekler */
    if(p.dist2){
      const n2=noiseField(w,h,Math.max(1e-4,spacing(p.dist2Size,t3)),2,p.dist2Seed);
      const amt=clamp01(p.dist2Amt)*clamp01(p.dist2Mix);
      for(let i=0;i<n.length;i++)n[i]*=clamp01(n2[i]*amt+(1-amt));
    }
    /* karışım eşiği yükseltir (beneği seyreltir), şiddeti düşürmez — özgünü böyle */
    const T=1+4*clamp01(p.distMix);
    threshold(n,w,h,T,-T*(100-p.distAmt)/100-.8,1);
    /* boğma: aşınma mürekkebin içine çekiliyor, kenarda bir pay bırakılıyor */
    const ch=p.choke*r*.3;
    if(ch>.5){
      const band=Float32Array.from(a);
      morph(band,w,h,Math.min(32,Math.max(1,Math.round(ch))),false);
      for(let i=0;i<n.length;i++)n[i]*=band[i];
    }
    /* çıkarma çarpımsaldır: a·(1−n) */
    for(let i=0;i<a.length;i++)a[i]*=1-n[i];
  }

  if(p.map>=0){
    const mi=asset('disp',p.map);
    if(mi)displaceMap(a,w,h,grayOf(mi,w,h),p.mapX*r,p.mapY*r,p.mapCon,p.mapInv);
  }

  /* renklendir: kapsama alanı mürekkep rengiyle dolar */
  let texBuf=null;
  if(p.tex>=0){const ti=asset('ink',p.tex);if(ti)texBuf=grayOf(ti,w,h);}
  const out=document.createElement('canvas');out.width=w;out.height=h;
  const ox=out.getContext('2d'),oi=ox.createImageData(w,h),od=oi.data;
  const col=(color||'#000000').replace('#','');
  const cr=parseInt(col.slice(0,2),16)||0,cg=parseInt(col.slice(2,4),16)||0,cb=parseInt(col.slice(4,6),16)||0;
  const top=clamp01(p.texOp);
  for(let i=0,q=0;q<a.length;i+=4,q++){
    let v=a[q];
    if(texBuf)v*=1-top*(1-texBuf[q]);   /* doku mürekkebi seyreltir */
    od[i]=cr;od[i+1]=cg;od[i+2]=cb;od[i+3]=Math.round(clamp01(v)*255);
  }
  ox.putImageData(oi,0,0);
  return out;
}

/* efektin taşırdığı pay (px, çalışma ölçeğinde) */
function pad(p,r){
  if(!p.on)return 0;
  let m=p.blur*2.5;
  if(p.grunge)m+=Math.max(0,p.rough+p.disp);
  if(p.uneven)m+=Math.max(0,p.unAmt)*2;
  if(p.map>=0)m+=Math.max(Math.abs(p.mapX),Math.abs(p.mapY))*.5;
  if(window.BleedFX)m+=BleedFX.pad(p);
  return Math.ceil(Math.max(4,m)*r);
}
function capScale(w,h,s){
  const k=Math.max(w,h)*s;
  return k>MAXW?s*MAXW/k:s;
}

window.Bleed={DEF,active,par,process,pad,capScale,MAXW,DISP_N,TEX_N,COUNT,
  asset,grayOf,spacing,subSeed,       /* efekt yığını da aynı varlık havuzunu kullanıyor */
  onAssetLoad(fn){onLoad=fn;},
  gen(){return gen;},   /* görsel sonradan yüklenince önbellek anahtarı değişsin */
  /* test ve ince ayar için */
  _fbm:fbm,_blur:blurBuf,_threshold:threshold,_cutFor:cutFor,_morph:morph,_noiseField:noiseField};
})();
