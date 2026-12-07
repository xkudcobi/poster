/* POSTER — OTF (CFF tabanlı OpenType) yazıcısı.

   NEDEN KENDİMİZ YAZDIK. Özgün molten, OTF çıkışını cdnjs'ten çektiği
   opentype.js 1.3.4 ile yapıyor. Taşıma ortamında ağ kısıtlı: Google Fonts
   açık, cdnjs/unpkg/jsdelivr/raw.githubusercontent kapalı — kitaplık
   indirilemiyor. Üstelik özgün de aynı sebeple o ortamda OTF üretemiyor,
   yani karşılaştırılacak referans bayt zaten yok. POSTER'ın kendi WebM
   muxer'ını ve kendi GIF yazıcısını yazma geleneği var; bu da öyle.
   Gerekçe ve doğrulama planı: tools/marfo/molten/ANALIZ.md bölüm 5.

   İŞİ KOLAYLAŞTIRAN ŞEY: molten'ın glif yolları yalnız DÜZ ÇİZGİ
   (moveTo/lineTo/close) — motor marching squares + Chaikin + Douglas-Peucker
   zincirinden poligon çıkarıyor, hiç eğri yok. Type 2 charstring'de bu yüzden
   sadece rmoveto ve rlineto gerekiyor; eğri kodlaması (vvcurveto, flex, hint
   işleri) hiç girmiyor.

   ÜRETİLEN TABLOLAR: CFF, OS/2, cmap (biçim 4), head, hhea, hmtx, maxp,
   name, post. sfnt etiketi 'OTTO'.

   KULLANIM
     const buf = OTF.build({
       familyName:'Ooze', styleName:'Liquid', unitsPerEm:1000,
       ascender:920, descender:-220,
       glyphs:[ {name:'.notdef', unicode:0,  advanceWidth:600, rings:[]},
                {name:'space',   unicode:32, advanceWidth:300, rings:[]},
                {name:'A',       unicode:65, advanceWidth:812,
                  rings:[ [[x,y],[x,y],…], … ] } ]
     });                                   // → ArrayBuffer
   Halkalar yazı tipi birimindedir ve y YUKARI bakar (taban çizgisi y=0);
   çağıran ölçekleyip çevirmiş olmalı. Koordinatlar tam sayıya yuvarlanıyor —
   charstring tam sayı kodluyor. */
(function(){
'use strict';

/* ------------------------------------------------------------ bayt yazıcı */
function Writer(){ this.b=[]; }
Writer.prototype.u8=function(v){ this.b.push(v&0xff); return this; };
Writer.prototype.u16=function(v){ this.b.push((v>>8)&0xff,v&0xff); return this; };
Writer.prototype.i16=function(v){ if(v<0)v+=0x10000; return this.u16(v); };
Writer.prototype.u24=function(v){ this.b.push((v>>16)&0xff,(v>>8)&0xff,v&0xff); return this; };
Writer.prototype.u32=function(v){
  this.b.push((v>>>24)&0xff,(v>>>16)&0xff,(v>>>8)&0xff,v&0xff); return this;
};
Writer.prototype.tag=function(s){
  for(var i=0;i<4;i++)this.b.push(s.charCodeAt(i)&0xff); return this;
};
Writer.prototype.bytes=function(a){
  for(var i=0;i<a.length;i++)this.b.push(a[i]&0xff); return this;
};
Writer.prototype.ascii=function(s){
  for(var i=0;i<s.length;i++)this.b.push(s.charCodeAt(i)&0xff); return this;
};
/* name tablosu UTF-16BE istiyor (platform 3) */
Writer.prototype.utf16=function(s){
  for(var i=0;i<s.length;i++)this.u16(s.charCodeAt(i)); return this;
};
Writer.prototype.pad4=function(){
  while(this.b.length%4)this.b.push(0); return this;
};
Writer.prototype.out=function(){ return this.b; };

function pad4(a){ var o=a.slice(); while(o.length%4)o.push(0); return o; }

/* ----------------------------------------------------------- CFF sayıları */
/* Type 2 charstring tam sayı kodlaması. Aralıklar şartnameden:
     -107..107        → 1 bayt  (v+139)
      108..1131       → 2 bayt  ((v-108)>>8)+247, (v-108)&0xff
     -1131..-108      → 2 bayt  ((-v-108)>>8)+251, (-v-108)&0xff
     öteki (16 bit)   → 3 bayt  28, int16
   Yazı tipi birimi 1000 upm olduğu için 16 bit her zaman yetiyor; yine de
   taşma olursa sessizce kırpmak yerine kırpıp uyarmayı seçtik (aşağıda). */
function csNum(w,v){
  v=Math.round(v);
  if(v>=-107&&v<=107){ w.u8(v+139); return; }
  if(v>=108&&v<=1131){ var d=v-108; w.u8((d>>8)+247).u8(d&0xff); return; }
  if(v>=-1131&&v<=-108){ var e=-v-108; w.u8((e>>8)+251).u8(e&0xff); return; }
  if(v<-32768||v>32767){
    console.warn('OTF: koordinat 16 bite sigmadi, kirpildi:',v);
    v=v<0?-32768:32767;
  }
  w.u8(28).i16(v);
}

/* DICT sayısı (charstring'den FARKLI: 29 + int32 dalı var, 255 ise 16.16) */
function dictNum(w,v){
  if(v===Math.round(v)){
    v=Math.round(v);
    if(v>=-107&&v<=107){ w.u8(v+139); return; }
    if(v>=108&&v<=1131){ var d=v-108; w.u8((d>>8)+247).u8(d&0xff); return; }
    if(v>=-1131&&v<=-108){ var e=-v-108; w.u8((e>>8)+251).u8(e&0xff); return; }
    if(v>=-32768&&v<=32767){ w.u8(28).i16(v); return; }
    w.u8(29).u32(v<0?v+0x100000000:v); return;
  }
  /* 16.16 sabit nokta */
  w.u8(255).u32(Math.round(v*65536));
}
function dictOp(w,op){
  if(op>=1200){ w.u8(12).u8(op-1200); } else { w.u8(op); }
}
function dictEntry(w,vals,op){
  for(var i=0;i<vals.length;i++)dictNum(w,vals[i]);
  dictOp(w,op);
}

/* ------------------------------------------------------------- CFF INDEX */
/* INDEX: count(u16), offSize(u8), offsets[(count+1) × offSize], data.
   count=0 ise yalnız u16 sıfır yazılıyor — şartnamenin özel durumu. */
function cffIndex(items){
  var w=new Writer();
  if(!items.length){ w.u16(0); return w.out(); }
  var total=1;
  for(var i=0;i<items.length;i++)total+=items[i].length;
  var offSize=total<0x100?1:total<0x10000?2:total<0x1000000?3:4;
  w.u16(items.length).u8(offSize);
  var off=1;
  function putOff(v){
    if(offSize===1)w.u8(v);
    else if(offSize===2)w.u16(v);
    else if(offSize===3)w.u24(v);
    else w.u32(v);
  }
  putOff(off);
  for(var j=0;j<items.length;j++){ off+=items[j].length; putOff(off); }
  for(var k=0;k<items.length;k++)w.bytes(items[k]);
  return w.out();
}

/* ------------------------------------------------- standart dize kimlikleri */
/* CFF'in ilk 391 dizesi gömülü (SID 0..390). Charset'te glif adları bunlara
   işaret ediyor; listede olmayan ad için String INDEX'e ekleyip SID 391+
   veriyoruz. Burada yalnız molten'ın kullandığı adlar var — A-Z, 0-9 ve altı
   noktalama — hepsi standart listede. */
var STD_STRINGS=('.notdef space exclam quotedbl numbersign dollar percent ampersand quoteright '+
'parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six '+
'seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P '+
'Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d '+
'e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde exclamdown cent '+
'sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft '+
'guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet quotesinglbase '+
'quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex '+
'tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash').split(' ');

/* Karakterden standart CFF glif adı. molten'ın karakter kümesi kadarı. */
var GLYPH_NAME={
  ' ':'space','!':'exclam','"':'quotedbl','#':'numbersign','$':'dollar','%':'percent',
  '&':'ampersand',"'":'quoteright','(':'parenleft',')':'parenright','*':'asterisk',
  '+':'plus',',':'comma','-':'hyphen','.':'period','/':'slash',':':'colon',';':'semicolon',
  '<':'less','=':'equal','>':'greater','?':'question','@':'at',
  '0':'zero','1':'one','2':'two','3':'three','4':'four','5':'five','6':'six','7':'seven',
  '8':'eight','9':'nine'
};
function glyphNameFor(ch){
  if(GLYPH_NAME[ch])return GLYPH_NAME[ch];
  if(/^[A-Za-z]$/.test(ch))return ch;
  return null;
}

/* --------------------------------------------------------- charstring'ler */
/* Type 2, yalnız düz çizgi. Sıra: [genişlik] rmoveto (rlineto…) … endchar.
   Genişlik Private DICT'teki defaultWidthX'ten farklıysa ilk işlemcinin
   önüne tek sayı olarak konuyor; defaultWidthX=0 verdiğimiz için her glifte
   yazılıyor (0 genişlikli glif yok). */
function charstring(rings,advanceWidth){
  var w=new Writer();
  csNum(w,advanceWidth);
  var cx=0,cy=0,wrote=false;
  for(var i=0;i<rings.length;i++){
    var r=rings[i];
    if(!r||r.length<3)continue;
    /* Kapalı halka: son nokta ilkiyle aynıysa düşür, charstring kapanışı
       örtük (endchar / sonraki rmoveto halkayı kapatıyor). */
    var pts=r.slice();
    var a=pts[0],b=pts[pts.length-1];
    if(Math.round(a[0])===Math.round(b[0])&&Math.round(a[1])===Math.round(b[1]))pts.pop();
    if(pts.length<3)continue;

    var x0=Math.round(pts[0][0]),y0=Math.round(pts[0][1]);
    csNum(w,x0-cx); csNum(w,y0-cy); w.u8(21);   /* rmoveto */
    cx=x0; cy=y0;

    /* rlineto birden çok çifti tek işlemcide taşıyabiliyor; argüman yığını
       48 değerle sınırlı, o yüzden 20 çiftte bir boşaltıyoruz. */
    var run=[];
    function flush(){
      if(!run.length)return;
      for(var k=0;k<run.length;k++)csNum(w,run[k]);
      w.u8(5);                                  /* rlineto */
      run=[];
    }
    for(var j=1;j<pts.length;j++){
      var nx=Math.round(pts[j][0]),ny=Math.round(pts[j][1]);
      var dx=nx-cx,dy=ny-cy;
      cx=nx; cy=ny;
      if(dx===0&&dy===0)continue;               /* yinelenen nokta */
      run.push(dx,dy);
      if(run.length>=40)flush();
    }
    flush();
    wrote=true;
  }
  if(!wrote&&rings.length)console.warn('OTF: glif bos cikti');
  w.u8(14);                                     /* endchar */
  return w.out();
}

/* ------------------------------------------------------------------ CFF  */
function buildCFF(o){
  var glyphs=o.glyphs;
  var psName=(o.familyName+'-'+o.styleName).replace(/[^A-Za-z0-9\-]/g,'');
  if(!psName)psName='Untitled-Regular';

  /* Gömülü listede olmayan adlar String INDEX'e; SID 391'den başlıyor. */
  var strings=[],stdIdx={};
  for(var i=0;i<STD_STRINGS.length;i++)stdIdx[STD_STRINGS[i]]=i;
  function sidOf(name){
    if(stdIdx[name]!=null)return stdIdx[name];
    var at=strings.indexOf(name);
    if(at<0){ strings.push(name); at=strings.length-1; }
    return 391+at;
  }

  /* Top DICT'in gösterdiği dizeler de String INDEX'ten geçiyor. */
  var sidVersion=sidOf('001.000');
  var sidFamily=sidOf(o.familyName||'Untitled');
  var sidFull=sidOf((o.familyName||'Untitled')+' '+(o.styleName||'Regular'));
  var sidWeight=sidOf(o.styleName||'Regular');

  /* charset: biçim 0, .notdef hariç her glif için SID */
  var cs=new Writer();
  cs.u8(0);
  for(var g=1;g<glyphs.length;g++)cs.u16(sidOf(glyphs[g].name));
  var charsetData=cs.out();

  var charStrings=glyphs.map(function(gl){
    return charstring(gl.rings||[],gl.advanceWidth||0);
  });
  var charStringsData=cffIndex(charStrings);

  /* Private DICT: defaultWidthX=0, nominalWidthX=0, boş yerel subr.
     Genişlikler charstring'de açıkça yazıldığı için ikisi de sıfır. */
  var priv=new Writer();
  dictEntry(priv,[0],20);   /* defaultWidthX */
  dictEntry(priv,[0],21);   /* nominalWidthX */
  var privData=priv.out();

  /* FontBBox: bütün halkaların birleşimi */
  var x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  glyphs.forEach(function(gl){
    (gl.rings||[]).forEach(function(r){ r.forEach(function(p){
      if(p[0]<x0)x0=p[0]; if(p[0]>x1)x1=p[0];
      if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1];
    });});
  });
  if(x0>x1){ x0=0;y0=0;x1=o.unitsPerEm;y1=o.unitsPerEm; }
  var bbox=[Math.floor(x0),Math.floor(y0),Math.ceil(x1),Math.ceil(y1)];

  var nameIndex=cffIndex([toBytes(psName)]);
  var stringIndex=cffIndex(strings.map(toBytes));
  var gsubrIndex=cffIndex([]);

  /* Top DICT'in içinde charset/CharStrings/Private OFSETLERİ var, ama ofsetler
     DICT'in kendi uzunluğuna bağlı — klasik tavuk-yumurta. Çözüm: ofsetleri
     her zaman 5 baytlık (29 + int32) biçimde yazıp DICT uzunluğunu sabitlemek,
     sonra iki geçişte doldurmak. İkinci geçiş aynı uzunluğu üretiyor. */
  function topDict(offCharset,offCharStrings,offPrivate){
    var w=new Writer();
    dictEntry(w,[sidVersion],0);                /* version */
    dictEntry(w,[sidFull],2);                   /* FullName */
    dictEntry(w,[sidFamily],3);                 /* FamilyName */
    dictEntry(w,[sidWeight],4);                 /* Weight */
    dictEntry(w,bbox,5);                        /* FontBBox */
    w.u8(29).u32(offCharset);   dictOp(w,15);   /* charset */
    w.u8(29).u32(offCharStrings);dictOp(w,17);  /* CharStrings */
    w.u8(29).u32(privData.length);
    w.u8(29).u32(offPrivate);   dictOp(w,18);   /* Private [size offset] */
    return w.out();
  }

  var hdr=[1,0,4,4];                            /* major, minor, hdrSize, offSize */
  var probe=topDict(0,0,0);
  var fixed=cffIndex([probe]).length;           /* Top DICT INDEX uzunluğu sabit */
  var base=hdr.length+nameIndex.length+fixed+stringIndex.length+gsubrIndex.length;
  var offCharset=base;
  var offCharStrings=offCharset+charsetData.length;
  var offPrivate=offCharStrings+charStringsData.length;
  var top=cffIndex([topDict(offCharset,offCharStrings,offPrivate)]);
  if(top.length!==fixed)throw new Error('CFF Top DICT uzunlugu oynadi');

  var w2=new Writer();
  w2.bytes(hdr).bytes(nameIndex).bytes(top).bytes(stringIndex).bytes(gsubrIndex)
    .bytes(charsetData).bytes(charStringsData).bytes(privData);
  return w2.out();
}
function toBytes(s){
  var a=[];
  for(var i=0;i<s.length;i++)a.push(s.charCodeAt(i)&0xff);
  return a;
}

/* ------------------------------------------------------------ cmap biçim 4 */
/* Kod noktaları bitişik parçalara bölünüyor; her parça için idDelta yetiyor
   (glif kimlikleri parça içinde de artan, çünkü glif sırası kod sırasından
   bağımsız olabiliyor — o durumda parça tek karakterde kesiliyor). */
function buildCmap(glyphs){
  var pairs=[];
  for(var i=0;i<glyphs.length;i++){
    var u=glyphs[i].unicode;
    if(u>0&&u<=0xffff)pairs.push([u,i]);
  }
  pairs.sort(function(a,b){ return a[0]-b[0]; });

  var segs=[];
  for(var j=0;j<pairs.length;j++){
    var last=segs[segs.length-1];
    if(last&&pairs[j][0]===last.end+1&&pairs[j][1]===last.startGid+(pairs[j][0]-last.start)){
      last.end=pairs[j][0];
    }else{
      segs.push({start:pairs[j][0],end:pairs[j][0],startGid:pairs[j][1]});
    }
  }
  segs.push({start:0xffff,end:0xffff,startGid:0});   /* şartname gereği kapanış */

  var segCount=segs.length;
  var sub=new Writer();
  var len=16+segCount*8;
  sub.u16(4).u16(len).u16(0);
  sub.u16(segCount*2);
  var sr=2*Math.pow(2,Math.floor(Math.log(segCount)/Math.LN2));
  sub.u16(sr).u16(Math.round(Math.log(sr/2)/Math.LN2)).u16(segCount*2-sr);
  segs.forEach(function(s){ sub.u16(s.end); });
  sub.u16(0);                                        /* reservedPad */
  segs.forEach(function(s){ sub.u16(s.start); });
  /* idDelta 16 bit modulo: gid = (kod + delta) & 0xffff. Kapanis parcasinda
     delta=1, boylece 0xffff kodu gid 0'a (.notdef) dusuyor. */
  segs.forEach(function(s){
    var d=s.start===0xffff?1:(s.startGid-s.start);
    sub.u16(((d%65536)+65536)%65536);
  });
  segs.forEach(function(){ sub.u16(0); });           /* idRangeOffset */
  var subData=sub.out();

  /* iki kodlama kaydı aynı alt tabloyu gösteriyor: (3,1) Windows Unicode BMP
     ve (0,3) Unicode. Yalnız birini vermek bazı eski yükleyicilerde yazı
     tipini görünmez yapıyor. */
  var w=new Writer();
  w.u16(0).u16(2);
  var off=4+2*8;
  w.u16(3).u16(1).u32(off);
  w.u16(0).u16(3).u32(off);
  w.bytes(subData);
  return w.out();
}

/* ------------------------------------------------------------- öteki tablolar */
function buildHead(o,bbox,created){
  var w=new Writer();
  w.u32(0x00010000);            /* version 1.0 */
  w.u32(0x00010000);            /* fontRevision */
  w.u32(0);                     /* checkSumAdjustment — en sonda dolduruluyor */
  w.u32(0x5f0f3cf5);            /* magicNumber */
  w.u16(0x0003);                /* flags: baseline y=0, lsb x=0 */
  w.u16(o.unitsPerEm);
  w.u32(0).u32(created);        /* created (64 bit, üst yarısı 0) */
  w.u32(0).u32(created);        /* modified */
  w.i16(bbox[0]).i16(bbox[1]).i16(bbox[2]).i16(bbox[3]);
  w.u16(0);                     /* macStyle */
  w.u16(8);                     /* lowestRecPPEM */
  w.i16(2);                     /* fontDirectionHint */
  w.i16(0);                     /* indexToLocFormat */
  w.i16(0);                     /* glyphDataFormat */
  return w.out();
}
function buildHhea(o,metrics){
  var maxAdv=0,minLsb=0,minRsb=0,maxExt=0;
  metrics.forEach(function(m){
    if(m.adv>maxAdv)maxAdv=m.adv;
    if(m.lsb<minLsb)minLsb=m.lsb;
    var rsb=m.adv-m.xmax;
    if(rsb<minRsb)minRsb=rsb;
    if(m.xmax>maxExt)maxExt=m.xmax;
  });
  var w=new Writer();
  w.u32(0x00010000);
  w.i16(o.ascender).i16(o.descender).i16(Math.round(o.unitsPerEm*0.09)); /* lineGap */
  w.u16(maxAdv).i16(minLsb).i16(minRsb).i16(maxExt);
  w.i16(1).i16(0).i16(0);       /* caretSlopeRise/Run/Offset */
  w.i16(0).i16(0).i16(0).i16(0);/* reserved */
  w.i16(0);                     /* metricDataFormat */
  w.u16(metrics.length);        /* numberOfHMetrics */
  return w.out();
}
function buildHmtx(metrics){
  var w=new Writer();
  metrics.forEach(function(m){ w.u16(m.adv).i16(m.lsb); });
  return w.out();
}
function buildMaxp(n){
  var w=new Writer();
  w.u32(0x00005000);            /* 0.5 — CFF dış çizgili yazı tipi */
  w.u16(n);
  return w.out();
}
function buildOS2(o,glyphs,metrics){
  var w=new Writer();
  var avg=0,cnt=0;
  metrics.forEach(function(m){ if(m.adv){ avg+=m.adv; cnt++; } });
  avg=cnt?Math.round(avg/cnt):Math.round(o.unitsPerEm/2);

  /* ulUnicodeRange ve ulCodePageRange: latin temel + latin-1 */
  w.u16(4);                     /* version 4 */
  w.i16(avg);                   /* xAvgCharWidth */
  w.u16(400);                   /* usWeightClass */
  w.u16(5);                     /* usWidthClass */
  w.u16(0);                     /* fsType: gömmeye izin */
  w.i16(Math.round(o.unitsPerEm*0.65));  /* ySubscriptXSize */
  w.i16(Math.round(o.unitsPerEm*0.60));
  w.i16(0);
  w.i16(Math.round(o.unitsPerEm*0.08));
  w.i16(Math.round(o.unitsPerEm*0.65));  /* ySuperscriptXSize */
  w.i16(Math.round(o.unitsPerEm*0.60));
  w.i16(0);
  w.i16(Math.round(o.unitsPerEm*0.48));
  w.i16(Math.round(o.unitsPerEm*0.05));  /* yStrikeoutSize */
  w.i16(Math.round(o.unitsPerEm*0.26));  /* yStrikeoutPosition */
  w.i16(0);                     /* sFamilyClass */
  /* panose: 2 = latin text, gerisi belirtilmemiş */
  w.bytes([2,0,0,0,0,0,0,0,0,0]);
  w.u32(1).u32(0).u32(0).u32(0);/* ulUnicodeRange1-4: basic latin */
  w.tag('PSTR');                /* achVendID */
  w.u16(0x0040);                /* fsSelection: REGULAR */
  var first=0xffff,lastc=0;
  glyphs.forEach(function(g){
    if(g.unicode>0&&g.unicode<=0xffff){
      if(g.unicode<first)first=g.unicode;
      if(g.unicode>lastc)lastc=g.unicode;
    }
  });
  w.u16(first===0xffff?32:first).u16(lastc||32);
  w.i16(o.ascender).i16(o.descender).i16(Math.round(o.unitsPerEm*0.09));
  w.u16(o.ascender).u16(-o.descender);   /* usWinAscent/Descent */
  w.u32(1).u32(0);              /* ulCodePageRange: latin-1 */
  w.i16(Math.round(o.unitsPerEm*0.52)); /* sxHeight */
  w.i16(Math.round(o.unitsPerEm*0.72)); /* sCapHeight */
  w.u16(0).u16(32).u16(2);      /* usDefaultChar, usBreakChar, usMaxContext */
  return w.out();
}
function buildName(o){
  var full=(o.familyName||'Untitled')+' '+(o.styleName||'Regular');
  var ps=(o.familyName+'-'+o.styleName).replace(/[^A-Za-z0-9\-]/g,'')||'Untitled-Regular';
  var recs=[
    [0,'POSTER ile üretildi · ' + (o.familyName||'Untitled')],
    [1,o.familyName||'Untitled'],
    [2,o.styleName||'Regular'],
    [3,'POSTER:'+full],
    [4,full],
    [5,'Version 1.000'],
    [6,ps]
  ];
  /* yalnız platform 3 / kodlama 1 / dil 0x409 (Windows Unicode BMP, en-US).
     Mac kayıtları (platform 1) modern sistemlerde gerekmiyor ve latin dışı
     karakterde MacRoman'a çevirmek gerekirdi. */
  var w=new Writer();
  w.u16(0).u16(recs.length).u16(6+recs.length*12);
  var data=new Writer(),offs=[];
  recs.forEach(function(r){
    var start=data.out().length;
    data.utf16(r[1]);
    offs.push([start,data.out().length-start]);
  });
  recs.forEach(function(r,i){
    w.u16(3).u16(1).u16(0x0409).u16(r[0]).u16(offs[i][1]).u16(offs[i][0]);
  });
  w.bytes(data.out());
  return w.out();
}
function buildPost(){
  var w=new Writer();
  w.u32(0x00030000);            /* version 3.0 — glif adı yok */
  w.u32(0);                     /* italicAngle */
  w.i16(0).i16(0);              /* underlinePosition/Thickness */
  w.u32(0);                     /* isFixedPitch */
  w.u32(0).u32(0).u32(0).u32(0);/* min/maxMem */
  return w.out();
}

/* ------------------------------------------------------- sfnt ve sağlama */
function checksum(bytes){
  var sum=0;
  for(var i=0;i<bytes.length;i+=4){
    var v=((bytes[i]||0)<<24)|((bytes[i+1]||0)<<16)|((bytes[i+2]||0)<<8)|(bytes[i+3]||0);
    sum=(sum+(v>>>0))>>>0;
  }
  return sum>>>0;
}

function build(o){
  o=Object.assign({unitsPerEm:1000,familyName:'Untitled',styleName:'Regular'},o||{});
  if(o.ascender==null)o.ascender=Math.round(o.unitsPerEm*0.92);
  if(o.descender==null)o.descender=-Math.round(o.unitsPerEm*0.22);
  var glyphs=o.glyphs||[];
  if(!glyphs.length)throw new Error('OTF: glif yok');
  if(glyphs[0].name!=='.notdef')console.warn('OTF: ilk glif .notdef olmali');

  /* her glifin yatay ölçüsü: ilerleme + sol yan boşluk */
  var metrics=glyphs.map(function(g){
    var x0=1e9,x1=-1e9;
    (g.rings||[]).forEach(function(r){ r.forEach(function(p){
      if(p[0]<x0)x0=p[0]; if(p[0]>x1)x1=p[0];
    });});
    if(x0>x1){ x0=0; x1=0; }
    return {adv:Math.round(g.advanceWidth||0),lsb:Math.round(x0),xmax:Math.round(x1)};
  });

  var cff=buildCFF(o);
  var y0=1e9,y1=-1e9,bx0=1e9,bx1=-1e9;
  glyphs.forEach(function(g){
    (g.rings||[]).forEach(function(r){ r.forEach(function(p){
      if(p[0]<bx0)bx0=p[0]; if(p[0]>bx1)bx1=p[0];
      if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1];
    });});
  });
  if(bx0>bx1){ bx0=0;bx1=o.unitsPerEm;y0=0;y1=o.unitsPerEm; }
  var bbox=[Math.floor(bx0),Math.floor(y0),Math.ceil(bx1),Math.ceil(y1)];

  /* 1904 çağ saniyesi: Mac epoch'u 1904-01-01, Unix'ten 2082844800 s önce */
  var created=Math.floor(Date.now()/1000)+2082844800;

  var tables=[
    ['CFF ',cff],
    ['OS/2',buildOS2(o,glyphs,metrics)],
    ['cmap',buildCmap(glyphs)],
    ['head',buildHead(o,bbox,created)],
    ['hhea',buildHhea(o,metrics)],
    ['hmtx',buildHmtx(metrics)],
    ['maxp',buildMaxp(glyphs.length)],
    ['name',buildName(o)],
    ['post',buildPost()]
  ];
  /* sfnt tablo dizini etikete göre sıralı olmak zorunda */
  tables.sort(function(a,b){ return a[0]<b[0]?-1:a[0]>b[0]?1:0; });

  var numTables=tables.length;
  var sr=16*Math.pow(2,Math.floor(Math.log(numTables)/Math.LN2));
  var head=new Writer();
  head.tag('OTTO').u16(numTables).u16(sr)
      .u16(Math.round(Math.log(sr/16)/Math.LN2)).u16(numTables*16-sr);

  var offset=12+numTables*16;
  var dir=new Writer(),body=[];
  tables.forEach(function(t){
    var data=t[1];
    dir.tag(t[0]).u32(checksum(pad4(data))).u32(offset).u32(data.length);
    body.push(pad4(data));
    offset+=pad4(data).length;
  });

  var all=head.out().concat(dir.out());
  body.forEach(function(b){ all=all.concat(b); });

  /* checkSumAdjustment: 0xB1B0AFBA − bütün dosyanın sağlaması.
     head tablosunun 8. baytında duruyor, o yüzden dosya kurulduktan sonra
     yazılıyor (ve yazarken kendi alanı sıfır sayılıyor — yukarıda öyle kuruldu). */
  var headEntry=null;
  for(var i=0;i<tables.length;i++)if(tables[i][0]==='head')headEntry=i;
  if(headEntry!=null){
    var headOff=12+numTables*16;
    for(var k=0;k<headEntry;k++)headOff+=pad4(tables[k][1]).length;
    var adj=(0xb1b0afba-checksum(all))>>>0;
    all[headOff+8]=(adj>>>24)&0xff;
    all[headOff+9]=(adj>>>16)&0xff;
    all[headOff+10]=(adj>>>8)&0xff;
    all[headOff+11]=adj&0xff;
  }

  return new Uint8Array(all).buffer;
}

window.OTF={
  build:build,
  glyphNameFor:glyphNameFor,
  /* test kapıları */
  _charstring:charstring,_cmap:buildCmap,_index:cffIndex,_checksum:checksum,
  _csNum:function(v){ var w=new Writer(); csNum(w,v); return w.out(); },
  _dictNum:function(v){ var w=new Writer(); dictNum(w,v); return w.out(); }
};
})();
