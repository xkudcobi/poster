/* POSTER — ortak GIF yazıcısı (GIF89a, döngülü, 255 renk + 1 şeffaf).
   webm.js videoyu paketliyor, bu dosya da GIF'i: kendi nicemleyicisi ve kendi LZW'si var,
   dışarıdan kitaplık çekmiyoruz.

   İki ayrı kullanım biçimini birlikte karşılıyor:
   · Taş işi — her karenin kendi yerel paleti, yalnız değişen dikdörtgen yazılıyor,
     şeffaf indis "olduğu gibi bırak" demek (bekleme kipi 1). Oturmuş taşlar bir daha kodlanmıyor.
   · Glitter — tüm karelerden tek ortak palet (renkler kareler arasında zıplamasın),
     kareler tam boy; şeffaf çıktıda her kare öncesi siliniyor (bekleme kipi 2).

   Ölçü birimleri: gecikme milisaniye verilir, dosyaya santisaniye yazılır (en az 2 cs —
   tarayıcılar 1 cs'yi "elinden geldiğince hızlı" sayıp döngüyü bozuyor). */
(function(){

/* ---------------- renk uzaklığı ---------------- */
/* göze göre ağırlıklı kare uzaklık: yeşildeki sapma en çok, kırmızıdaki en az rahatsız ediyor */
const cdist=(p,r,g,b)=>{const dr=p[0]-r,dg=p[1]-g,db=p[2]-b;return 2*dr*dr+4*dg*dg+3*db*db;};

/* ---------------- nicemleme ---------------- */
/* Paketlenmiş RGB dizisinden (r,g,b,r,g,b…) en çok nColors renklik palet.
   5 bitlik histogram üstünde medyan kesim, ardından birkaç k-ortalama turu ile renkler oturuyor. */
function quantize(rgb,nColors){
  const hist=new Map();
  for(let i=0;i<rgb.length;i+=3){
    const k=(rgb[i]>>3)<<10|(rgb[i+1]>>3)<<5|(rgb[i+2]>>3);
    let h=hist.get(k);if(!h){h=[0,0,0,0];hist.set(k,h);}
    h[0]++;h[1]+=rgb[i];h[2]+=rgb[i+1];h[3]+=rgb[i+2];
  }
  const bins=[...hist.values()].map(h=>({n:h[0],c:[h[1]/h[0],h[2]/h[0],h[3]/h[0]]}));
  if(bins.length<=nColors)return bins.map(x=>x.c.map(Math.round));
  /* bir kutunun künyesi: toplam piksel, en geniş kanal ve bölünme puanı */
  const boxInfo=bx=>{
    let lo=[255,255,255],hi=[0,0,0],n=0;
    for(const x of bx){n+=x.n;for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],x.c[j]);hi[j]=Math.max(hi[j],x.c[j]);}}
    const r=hi.map((v,j)=>v-lo[j]),ch=r.indexOf(Math.max(...r));
    return{b:bx,n,ch,score:r[ch]*Math.sqrt(n)};
  };
  let boxes=[boxInfo(bins)];
  while(boxes.length<nColors){
    let bi=-1,best=0;
    boxes.forEach((x,i)=>{if(x.b.length>1&&x.score>best){best=x.score;bi=i;}});
    if(bi<0)break;
    const{b:bx,ch,n}=boxes[bi];
    bx.sort((p,q)=>p.c[ch]-q.c[ch]);
    /* medyan: ağırlığın yarısını geçtiğimiz yerden kes */
    let acc=0,cut=1;
    for(let i=0;i<bx.length-1;i++){acc+=bx[i].n;if(acc>=n/2){cut=i+1;break;}}
    boxes.splice(bi,1,boxInfo(bx.slice(0,cut)),boxInfo(bx.slice(cut)));
  }
  let pal=boxes.map(x=>{const s=[0,0,0];for(const y of x.b)for(let j=0;j<3;j++)s[j]+=y.c[j]*y.n;return s.map(v=>v/x.n);});
  const iters=bins.length>6000?1:3; /* çok renkli kareyi 3 tur döndürmek pahalı, 1 tur yetiyor */
  for(let it=0;it<iters;it++){
    const acc=pal.map(()=>[0,0,0,0]);
    for(const x of bins){
      let bj=0,bd=1e12;
      for(let j=0;j<pal.length;j++){const d=cdist(pal[j],x.c[0],x.c[1],x.c[2]);if(d<bd){bd=d;bj=j;}}
      const A=acc[bj];A[0]+=x.n;A[1]+=x.c[0]*x.n;A[2]+=x.c[1]*x.n;A[3]+=x.c[2]*x.n;
    }
    pal=pal.map((p,j)=>acc[j][0]?[acc[j][1]/acc[j][0],acc[j][2]/acc[j][0],acc[j][3]/acc[j][0]]:p);
  }
  return pal.map(p=>p.map(Math.round));
}

/* Palete en yakın indisi bulan, önbellekli arayıcı.
   Anahtar 6+6+6 bitlik kaba renk: aynı tondaki binlerce piksel için tek arama yapılıyor. */
function nearest(pal){
  const near=new Int16Array(1<<18).fill(-1);
  return function(r,g,b){
    const key=(r>>2)<<12|(g>>2)<<6|(b>>2);
    let v=near[key];
    if(v<0){let bd=1e12;for(let q=0;q<pal.length;q++){const dd=cdist(pal[q],r,g,b);if(dd<bd){bd=dd;v=q;}}near[key]=v;}
    return v;
  };
}

/* ---------------- büyüyen bayt tamponu ---------------- */
class ByteOut{
  constructor(cap){this.a=new Uint8Array(cap||1<<20);this.n=0;}
  push(...v){
    if(this.n+v.length>this.a.length){
      const b=new Uint8Array(Math.max(this.a.length*2,this.n+v.length+1024));
      b.set(this.a);this.a=b;
    }
    for(const x of v)this.a[this.n++]=x;
  }
  u16(v){this.push(v&255,v>>8&255);}
  str(s){for(let i=0;i<s.length;i++)this.push(s.charCodeAt(i));}
  bytes(){return this.a.subarray(0,this.n);}
}

/* ---------------- LZW ---------------- */
/* Olağan GIF LZW: 8 bitlik en küçük kod boyu, bitler LSB-first paketleniyor,
   çıktı 255 baytlık alt bloklara bölünüp sonuna 0 uzunluklu blok konuyor.
   Sözlük 4096'ya dolunca CLEAR basıp sıfırdan başlıyoruz; `stamp` turu
   tutarak sözlüğü gerçekten temizlemeye gerek kalmıyor. */
function lzw(px,out){
  const MIN=8,CLEAR=256,EOI=257;
  const codes=new Int16Array(1<<20),stamp=new Int32Array(1<<20);
  let gen=1,next=EOI+1,size=MIN+1;
  let cur=0,bits=0;const block=[];
  const flushBlock=()=>{out.push(block.length,...block);block.length=0;};
  const emit=c=>{
    cur|=c<<bits;bits+=size;
    while(bits>=8){block.push(cur&255);cur>>>=8;bits-=8;if(block.length===255)flushBlock();}
  };
  out.push(MIN);
  emit(CLEAR);
  let prefix=px[0];
  for(let i=1;i<px.length;i++){
    const k=px[i],key=prefix<<8|k;
    if(stamp[key]===gen){prefix=codes[key];continue;}
    emit(prefix);
    if(next===4096){emit(CLEAR);gen++;next=EOI+1;size=MIN+1;}
    else{if(next>=1<<size)size++;codes[key]=next++;stamp[key]=gen;}
    prefix=k;
  }
  emit(prefix);emit(EOI);
  if(bits>0){block.push(cur&255);if(block.length===255)flushBlock();}
  if(block.length)flushBlock();
  out.push(0);
}

/* ---------------- dosya yazıcısı ---------------- */
/* Writer({width,height,palette,bgIndex,loop})
     palette — 256'ya kadar [r,g,b]; eksikler siyaha tamamlanıyor. Kareler kendi paletini
               getirecekse buraya yalnız zemin rengini koymak yeterli.
     bgIndex  — genel palette zemin renginin indisi (öntanımlı 0)
     loop     — kaç tur; 0 = sonsuz (öntanımlı)

   frame({x,y,w,h,px,palette,delayMs,dispose,transparent})
     px        — w*h indis dizisi
     palette   — verilirse bu kareye özel yerel palet
     dispose   — 1: bıraktığı gibi kalsın (öntanımlı) · 2: kareden önce silinsin
     transparent — şeffaf sayılacak indis, yoksa null/undefined

   finish() → Blob */
function Writer(o){
  const W=o.width,H=o.height,out=new ByteOut();
  const put256=pal=>{for(let i=0;i<256;i++){const p=(pal&&pal[i])||[0,0,0];out.push(p[0],p[1],p[2]);}};
  out.str('GIF89a');
  out.u16(W);out.u16(H);
  /* 0xF7: genel renk tablosu var, 256 girdi, 8 bit/piksel */
  out.push(0xF7,o.bgIndex|0,0);
  put256(o.palette);
  /* NETSCAPE2.0 uzantısı — döngü sayısı */
  out.push(0x21,0xFF,0x0B);out.str('NETSCAPE2.0');out.push(3,1);out.u16(o.loop|0);out.push(0);
  let count=0;
  return{
    frame(f){
      const cs=Math.max(2,Math.round((f.delayMs||0)/10));
      const tr=f.transparent;
      const hasTr=tr!==null&&tr!==undefined;
      const dispose=f.dispose||1;
      /* grafik denetim bloğu: bayraklar = bekleme kipi<<2 | şeffaflık bayrağı */
      out.push(0x21,0xF9,4,(dispose<<2)|(hasTr?1:0));
      out.u16(cs);
      out.push(hasTr?tr:0,0);
      /* görüntü tanımlayıcı */
      out.push(0x2C);
      out.u16(f.x|0);out.u16(f.y|0);out.u16(f.w);out.u16(f.h);
      /* 0x87: yerel renk tablosu var, 256 girdi */
      if(f.palette){out.push(0x87);put256(f.palette);}
      else out.push(0);
      lzw(f.px,out);
      count++;
    },
    get frames(){return count;},
    finish(){out.push(0x3B);return new Blob([out.bytes()],{type:'image/gif'});}
  };
}

window.GIF={cdist,quantize,nearest,lzw,ByteOut,Writer};
})();
