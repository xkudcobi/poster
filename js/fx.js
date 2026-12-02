/* POSTER — görüntü efektleri (canvas tabanlı) */
(function(){
const FX={};
FX.rng=function(seed){let a=(seed*2654435761)>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
FX.hex=function(h){h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16);return[(n>>16)&255,(n>>8)&255,n&255];};
FX.mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const lum=(d,i)=>.299*d[i]+.587*d[i+1]+.114*d[i+2];
FX.lum=lum;

/* koyu → c1 (mürekkep), açık → c2 (vurgu/zemin) */
FX.duotone=function(img,c1,c2,contrast){
  const d=img.data,k=1+contrast*2.5;
  for(let i=0;i<d.length;i+=4){
    let l=lum(d,i)/255;l=Math.max(0,Math.min(1,(l-.5)*k+.5));
    d[i]=c1[0]+(c2[0]-c1[0])*l;d[i+1]=c1[1]+(c2[1]-c1[1])*l;d[i+2]=c1[2]+(c2[2]-c1[2])*l;
  }
  return img;
};
FX.threshold=function(img,c1,c2,level){
  const d=img.data,th=255*(.2+level*.6);
  for(let i=0;i<d.length;i+=4){const c=lum(d,i)<th?c1:c2;d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];}
  return img;
};
/* ton basamakları: koyu→mürekkep, orta→vurgu, açık→zemin */
FX.posterize=function(img,levels,pal){
  const d=img.data,n=Math.max(2,levels);
  const steps=[];for(let s=0;s<n;s++){const t=s/(n-1);steps.push(t<.5?FX.mix(pal[0],pal[1],t*2):FX.mix(pal[1],pal[2],(t-.5)*2));}
  for(let i=0;i<d.length;i+=4){const q=Math.min(n-1,Math.floor(lum(d,i)/256*n)),c=steps[q];d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];}
  return img;
};
const BAYER=[0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
/* dither: küçük ızgarada hesapla, en yakın komşuyla büyüt */
FX.dither=function(srcCanvas,cell,type,c1,c2){
  const W=srcCanvas.width,H=srcCanvas.height,w=Math.max(1,Math.round(W/cell)),h=Math.max(1,Math.round(H/cell));
  const s=document.createElement('canvas');s.width=w;s.height=h;const sx=s.getContext('2d');
  sx.drawImage(srcCanvas,0,0,w,h);
  const img=sx.getImageData(0,0,w,h),d=img.data,L=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)L[i]=lum(d,i*4);
  if(type==='bayer'){
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;L[i]=L[i]>(BAYER[(y&7)*8+(x&7)]+.5)*4?255:0;}
  }else{ /* Atkinson */
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,o=L[i],n=o<128?0:255,e=(o-n)/8;L[i]=n;
      if(x+1<w)L[i+1]+=e;if(x+2<w)L[i+2]+=e;
      if(y+1<h){if(x>0)L[i+w-1]+=e;L[i+w]+=e;if(x+1<w)L[i+w+1]+=e;}
      if(y+2<h)L[i+2*w]+=e;
    }
  }
  for(let i=0;i<w*h;i++){const c=L[i]<128?c1:c2;d[i*4]=c[0];d[i*4+1]=c[1];d[i*4+2]=c[2];d[i*4+3]=255;}
  sx.putImageData(img,0,0);
  const out=document.createElement('canvas');out.width=W;out.height=H;const ox=out.getContext('2d');
  ox.imageSmoothingEnabled=false;ox.drawImage(s,0,0,W,H);
  return out;
};
/* raster (halftone): döndürülmüş ızgarada koyuluğa göre nokta */
FX.halftone=function(srcCanvas,cell,angle,ink,bg){
  const W=srcCanvas.width,H=srcCanvas.height;
  const sx=srcCanvas.getContext('2d'),d=sx.getImageData(0,0,W,H).data;
  const out=document.createElement('canvas');out.width=W;out.height=H;const o=out.getContext('2d');
  o.fillStyle=bg;o.fillRect(0,0,W,H);o.fillStyle=ink;
  const ca=Math.cos(angle),sa=Math.sin(angle),R=Math.hypot(W,H);
  o.beginPath();
  for(let v=-R;v<R;v+=cell)for(let u=-R;u<R;u+=cell){
    const x=W/2+u*ca-v*sa,y=H/2+u*sa+v*ca;
    if(x<-cell||y<-cell||x>W+cell||y>H+cell)continue;
    const px=Math.max(0,Math.min(W-1,x|0)),py=Math.max(0,Math.min(H-1,y|0)),i=(py*W+px)*4;
    const dark=1-lum(d,i)/255,r=cell*.72*Math.sqrt(dark);
    if(r<.3)continue;
    o.moveTo(x+r,y);o.arc(x,y,r,0,Math.PI*2);
  }
  o.fill();
  return out;
};
/* glitch: yatay dilim kaydırma + RGB ayrışması */
FX.glitch=function(ctx,W,H,amount,seed){
  if(amount<=0)return;
  const rnd=FX.rng(seed*7+3),t=amount/100;
  const img=ctx.getImageData(0,0,W,H),d=img.data,src=new Uint8ClampedArray(d);
  const shift=Math.round(W*.012*t+1);
  for(let i=0;i<d.length;i+=4){
    const x=(i/4)%W;
    const ri=i+Math.min(W-1-x,shift)*4,bi=i-Math.min(x,shift)*4;
    d[i]=src[ri];d[i+2]=src[bi+2];
  }
  const n=Math.round(4+t*26);
  for(let k=0;k<n;k++){
    const y0=Math.floor(rnd()*H),hh=Math.max(1,Math.floor(rnd()*H*.06*t+2)),off=Math.round((rnd()-.5)*W*.25*t);
    for(let y=y0;y<Math.min(H,y0+hh);y++){
      const row=y*W*4;
      for(let x=0;x<W;x++){const sxp=((x-off)%W+W)%W,a=row+x*4,b=row+sxp*4;d[a]=src[b];d[a+1]=src[b+1];d[a+2]=src[b+2];}
    }
  }
  ctx.putImageData(img,0,0);
};
/* gren: önbellekli gürültü dokusu, bindirme ile */
let grainTile=null;
FX.grain=function(ctx,W,H,amount){
  if(amount<=0)return;
  if(!grainTile){
    const S=384;grainTile=document.createElement('canvas');grainTile.width=grainTile.height=S;
    const x=grainTile.getContext('2d'),img=x.createImageData(S,S),d=img.data,rnd=FX.rng(11);
    for(let i=0;i<d.length;i+=4){const n=(rnd()+rnd()-1);const v=n>0?255:0;d[i]=d[i+1]=d[i+2]=v;d[i+3]=Math.abs(n)*150;}
    x.putImageData(img,0,0);
  }
  /* tam boy doku bir kez üretilir, sonra tek drawImage */
  const key=W+'x'+H;
  if(!FX._gfull||FX._gfull.key!==key){
    const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
    const sc=Math.max(1,W/1600);x.scale(sc,sc);x.fillStyle=x.createPattern(grainTile,'repeat');x.fillRect(0,0,W/sc,H/sc);
    FX._gfull={key,c};
  }
  ctx.save();
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=Math.min(1,amount/45);
  ctx.drawImage(FX._gfull.c,0,0);
  ctx.restore();
};
window.FX=FX;
})();
