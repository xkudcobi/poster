/* POSTER — küçük WebM (Matroska) paketleyici.
   WebCodecs'in ürettiği VP9/VP8 karelerini kare-tam zaman damgalarıyla bir .webm dosyasına yazar.
   MediaRecorder duvar saatine göre damgaladığı için ağır karelerde yavaş çekim üretir; burada
   zaman damgasını biz veriyoruz, render ne kadar sürerse sürsün süre doğru çıkıyor. */
(function(){
const ID={
  EBML:[0x1A,0x45,0xDF,0xA3],EBMLVersion:[0x42,0x86],EBMLReadVersion:[0x42,0xF7],
  EBMLMaxIDLength:[0x42,0xF2],EBMLMaxSizeLength:[0x42,0xF3],
  DocType:[0x42,0x82],DocTypeVersion:[0x42,0x87],DocTypeReadVersion:[0x42,0x85],
  Segment:[0x18,0x53,0x80,0x67],
  Info:[0x15,0x49,0xA9,0x66],TimecodeScale:[0x2A,0xD7,0xB1],Duration:[0x44,0x89],
  MuxingApp:[0x4D,0x80],WritingApp:[0x57,0x41],
  Tracks:[0x16,0x54,0xAE,0x6B],TrackEntry:[0xAE],TrackNumber:[0xD7],TrackUID:[0x73,0xC5],
  TrackType:[0x83],FlagLacing:[0x9C],CodecID:[0x86],DefaultDuration:[0x23,0xE3,0x83],
  Video:[0xE0],PixelWidth:[0xB0],PixelHeight:[0xBA],
  Cluster:[0x1F,0x43,0xB6,0x75],Timecode:[0xE7],SimpleBlock:[0xA3]
};

/* EBML değişken uzunluklu boyut */
function vint(n){
  let len=1,max=127;
  while(n>=max&&len<8){len++;max=Math.pow(2,7*len)-1;}
  const out=new Uint8Array(len);
  let v=n+Math.pow(2,7*len);
  for(let i=len-1;i>=0;i--){out[i]=v%256;v=Math.floor(v/256);}
  return out;
}
function uint(n){
  const b=[];let v=Math.max(0,Math.round(n));
  do{b.unshift(v%256);v=Math.floor(v/256);}while(v>0);
  return new Uint8Array(b);
}
function f64(n){const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,n,false);return b;}
function str(s){return new TextEncoder().encode(s);}
function cat(parts){
  let n=0;for(const p of parts)n+=p.length;
  const out=new Uint8Array(n);let o=0;
  for(const p of parts){out.set(p,o);o+=p.length;}
  return out;
}
/* bir eleman: id + boyut + içerik */
function el(id,data){return cat([new Uint8Array(id),vint(data.length),data]);}
function elu(id,n){return el(id,uint(n));}

function header(){
  return el(ID.EBML,cat([
    elu(ID.EBMLVersion,1),elu(ID.EBMLReadVersion,1),
    elu(ID.EBMLMaxIDLength,4),elu(ID.EBMLMaxSizeLength,8),
    el(ID.DocType,str('webm')),elu(ID.DocTypeVersion,2),elu(ID.DocTypeReadVersion,2)
  ]));
}
function info(durMs){
  return el(ID.Info,cat([
    elu(ID.TimecodeScale,1e6), /* 1 birim = 1 ms */
    el(ID.Duration,f64(durMs)),
    el(ID.MuxingApp,str('POSTER')),el(ID.WritingApp,str('POSTER'))
  ]));
}
function tracks(codec,w,h,frameDurNs){
  return el(ID.Tracks,el(ID.TrackEntry,cat([
    elu(ID.TrackNumber,1),elu(ID.TrackUID,1),elu(ID.TrackType,1),elu(ID.FlagLacing,0),
    el(ID.CodecID,str(codec)),elu(ID.DefaultDuration,frameDurNs),
    el(ID.Video,cat([elu(ID.PixelWidth,w),elu(ID.PixelHeight,h)]))
  ])));
}
function simpleBlock(rel,key,payload){
  const head=new Uint8Array(4);
  head[0]=0x81;                       /* iz 1 (vint) */
  head[1]=(rel>>8)&0xFF;head[2]=rel&0xFF; /* göreli zaman, işaretli 16 bit */
  head[3]=key?0x80:0x00;              /* anahtar kare bayrağı */
  return el(ID.SimpleBlock,cat([head,payload]));
}

/* Muxer: addFrame(bytes, timestampUs, isKey) → finish() → Blob */
function Muxer(o){
  const codec=o.codec==='vp8'?'V_VP8':'V_VP9';
  const clusters=[];
  let cur=null,curTC=0,maxMs=0;
  const frameDurNs=Math.round(1e9/(o.fps||30));
  function flush(){if(cur&&cur.blocks.length)clusters.push(el(ID.Cluster,cat([elu(ID.Timecode,cur.tc)].concat(cur.blocks))));cur=null;}
  return{
    addFrame(data,tsUs,key){
      const ms=Math.round(tsUs/1000);
      if(!cur||key||ms-cur.tc>30000){flush();cur={tc:ms,blocks:[]};}
      cur.blocks.push(simpleBlock(ms-cur.tc,key,data));
      maxMs=Math.max(maxMs,ms);
    },
    finish(){
      flush();
      const durMs=maxMs+Math.round(1000/(o.fps||30));
      const body=cat([info(durMs),tracks(codec,o.width,o.height,frameDurNs)].concat(clusters));
      return new Blob([cat([header(),el(ID.Segment,body)])],{type:'video/webm'});
    }
  };
}
window.WebM={Muxer};
})();
