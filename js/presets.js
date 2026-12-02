/* POSTER — hazır görünümler.
   Bir şablon tam bir durum fotoğrafıdır: tipografi (metin, yüz, punto,
   harf aralığı, satır, hiza, esnetme, eğim, konum), sayfa oranı, renkler, mürekkep, efekt yığını.
   Şablona basmak boş sayfada bitmiş bir tasarım kurar — `Presets.build`.

   Ölü alanlar (hiç okunmuyorlar, uygulamadık): `sharpness`, `variantBlur`.
   Yıpratma gürültüsünün bulanıklığı `distressFreq`ten türüyor: max(0.5, 3 − distressFreq·5).

   `autoFit` ise ÖLÜ DEĞİL — çizim fonksiyonunda okunmadığı için önce öyle sanmıştık.
   Ayrı bir zincirde (`dh`→`fh`) metin kutusunu sayfanın %`autoFitPadding`ine sığdıran
   bir ölçek üretip puntoyu küçültüyor; `dynamicEffectMode` de esnetmeyi sayfadan türetiyor.
   `Presets.fit` bunu birebir uyguluyor. Olmadan pixel/blurry gibi ağır esnetmeli
   şablonlar sayfanın dışına taşıyordu. Punto tabanı 1080 = orijinalin exportWidth'i.

   Uyarlamalar:
   · Yazı tipi: Helvetica Neue / ABC Areal / Sultan Display ticari, bizde yok — en yakın
     Google yüzüne eşlendi (`typo.fontApprox` hangisinin yerine geçtiğini yazar).
     Merriweather, UnifrakturMaguntia, Great Vibes, Roboto Mono, Playfair, Zain birebir.
   · Hizalama: orijinalin `justify`si satırları tam genişliğe yayıyor, bizde yok → ortalandı
     (4 şablon: BULLY, Lyrics, MEMORIAL, Rug).
   · `part` bizde hâlâ karşılığı olmayan katmanları sayar (arka plan görseli, arka kâğıt).  */
(function(){
const LIST=[
 {k:"design",t:"“DESIGN”",color:"#fbfd5d",bg:"#b02329",w:1080,h:720,ratio:"3:2",
  typo:{text:"\"insert your text here\"",font:"Inter",weight:"700",italic:false,size:60,lead:1,track:-0.03333,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:360,fontApprox:"HelveticaNeue Bold"},
  ink:{on:false,blur:1,thick:84,grunge:false,rough:1,freq:0.035,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"ai-slop",t:"Ai slop",color:"#efcaff",bg:"#4d004d",w:1080,h:720,ratio:"3:2",
  typo:{text:"F#ck\n   AI Slop.",font:"Merriweather",weight:"700",italic:false,size:101,lead:0.85,track:-0.06931,align:"left",upper:false,sx:1,sy:1.11,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:360},
  ink:{on:true,blur:2.5,thick:51.5,grunge:true,rough:0.5,freq:0.05,oct:6,disp:3,seed:1234,uneven:false,unAmt:2.5,unScale:12.3888,unCov:0.99,unSeed:5407,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"offset",on:true,amount:63,color:"#7a219e",fill:true,fillHoles:true,smooth:20}]},
 {k:"archive",t:"archive",color:"#b8b8b8",bg:"#262626",w:1080,h:675,ratio:"16:10",
  typo:{text:"© archive",font:"Inter",weight:"700",italic:false,size:110,lead:1,track:-0.1,align:"center",upper:false,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:3,thick:44,grunge:false,rough:1,freq:0.035,oct:6,disp:4,seed:42,uneven:false,unAmt:5.5,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"barcode",t:"Barcode",color:"#1a1a1a",bg:"#ffffff",w:1080,h:1080,ratio:"1:1",
  typo:{text:"12 DÉCEMBRE 2025\n18:00 - 22:00 / 6PM - 10PM\n32 RUE PIAT, 75020 PARIS\n\n\nFREE★SHIPPING",font:"Roboto Mono",weight:"400",italic:false,size:58,lead:1.05,track:-0.03448,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:540},
  ink:{on:true,blur:0.5,thick:-8.5,grunge:true,rough:2,freq:0.185,oct:6,disp:3,seed:4314,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:true,distAmt:45,distMix:0.9,distSize:0.6268,distBlur:0.5,distSeed:4117,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:47,mapX:56,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:4.1,roughness:0.26,amount:0.75,seed:1},
   {type:"blur",on:true,blur:5,opacity:0.26},
   {type:"ink",on:true,index:0,opacity:1,contrast:0,scale:8,moveX:0,moveY:0},
   {type:"ink",on:true,index:11,opacity:0.61,contrast:44,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:16,opacity:0.51,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"bloody-hell",t:"bloody hell",color:"#d60000",bg:"#100000",w:1080,h:720,ratio:"3:2",
  typo:{text:"bloody hell",font:"UnifrakturMaguntia",weight:"400",italic:false,size:130,lead:1,track:-0.01538,align:"center",upper:false,sx:1.3,sy:1.3,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:360},
  ink:{on:true,blur:0.5,thick:0,grunge:true,rough:11.5,freq:0.02,oct:6,disp:3,seed:1234,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:true,distAmt:47,distMix:0.4,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:4,mapX:42,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.25,amount:0.5,seed:1},
   {type:"mask",on:true,index:30,opacity:1,contrast:83,scale:0,moveX:0,moveY:0}]},
 {k:"blue-print",t:"Blueprint",color:"#ffffff",bg:"#00188f",w:1080,h:675,ratio:"16:10",
  typo:{text:"blueprint\nest. 2026",font:"Bebas Neue",weight:"400",italic:false,size:179,lead:0.8,track:-0.03352,align:"left",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:108,y:607.5,fontApprox:"HelveticaNeueCondensed Bold Condensed"},
  ink:{on:true,blur:2,thick:12,grunge:true,rough:1,freq:0.075,oct:6,disp:4,seed:42,uneven:false,unAmt:5.5,unScale:17.4351,unCov:0.64,unSeed:6832,dist:true,distAmt:45,distMix:0.4,distSize:1.6,distBlur:0.5,distSeed:17,choke:10,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:75,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.25,amount:0.5,seed:1},
   {type:"ink",on:true,index:11,opacity:0.53,contrast:77,scale:0,moveX:0,moveY:0},
   {type:"ink",on:true,index:6,opacity:1,contrast:46,scale:0,moveX:0,moveY:0},
   {type:"inkDensity",on:true,amount:16,contrast:72},
   {type:"paper",on:true,index:2,opacity:0.53,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"blurry",t:"Blurry",color:"#00264d",bg:"#6f29fa",w:1080,h:608,ratio:"16:9",
  typo:{text:"blurry vision",font:"Inter",weight:"700",italic:false,size:125,lead:0.7,track:0.04,align:"center",upper:true,sx:0.7,sy:4.64,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"both",dynRatio:1,rot:0,x:540,y:304,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:7,thick:-4,grunge:false,rough:0,freq:0.01,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:77,distMix:0.4,distSize:1.99,distBlur:0.5,distSeed:17,choke:14,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.1,roughness:0.1,amount:0.32,seed:1},
   {type:"inkDensity",on:true,amount:11,contrast:44},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#8a0f79",spread:8,opacity:0.16,choke:0},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#076967",spread:16,opacity:0.19,choke:0},
   {type:"glow",on:true,mode:"outer",autoColor:true,color:"#00264d",spread:16,opacity:0.5,choke:0},
   {type:"blur",on:true,blur:6.8,opacity:0.36}]},
 {k:"bold",t:"Bold",color:"#000000",bg:"#ffffff",w:1080,h:675,ratio:"16:10",
  typo:{text:"LOREM IPSUM",font:"Inter",weight:"700",italic:false,size:110,lead:1,track:0,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:3,thick:72,grunge:true,rough:2,freq:0.04,oct:6,disp:3,seed:4314,uneven:false,unAmt:13,unScale:8.4639,unCov:0.39,unSeed:1337,dist:true,distAmt:40,distMix:0.9,distSize:1.08,distBlur:0.5,distSeed:4117,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:69,mapX:38,mapY:25,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:4.1,roughness:0.26,amount:0.75,seed:1},
   {type:"ink",on:true,index:0,opacity:1,contrast:0,scale:8,moveX:0,moveY:0},
   {type:"ink",on:true,index:11,opacity:0.51,contrast:63,scale:0,moveX:0,moveY:0},
   {type:"mask",on:true,index:0,opacity:1,contrast:83,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:15,opacity:0.57,contrast:0,scale:0,moveX:0,moveY:37},
   {type:"paper",on:true,index:2,opacity:1,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"brat",t:"brat",color:"#000000",bg:"#8ace00",w:1080,h:1080,ratio:"1:1",
  typo:{text:"brat",font:"Inter",weight:"500",italic:false,size:186,lead:0.9,track:-0.04839,align:"center",upper:false,sx:0.95,sy:1.4,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:540,fontApprox:"ABCAreal Medium"},
  ink:{on:true,blur:2.5,thick:-136,grunge:false,rough:0,freq:0.01,oct:6,disp:3,seed:1234,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"blur",on:true,blur:5,opacity:1}]},
 {k:"broken-hearts",t:"broken hearts",color:"#ffffff",bg:"#ff99be",w:1080,h:720,ratio:"3:2",
  typo:{text:"br★ken\nhearts",font:"Archivo Black",weight:"400",italic:false,size:149,lead:0.85,track:-0.09396,align:"center",upper:false,sx:1,sy:1,skew:21,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:360,fontApprox:"HelveticaNeueExtended Heavy Extended"},
  ink:{on:true,blur:3,thick:-57,grunge:true,rough:5,freq:0.01,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0,mapCon:1,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"bully",t:"BULLY",color:"#1a1a1a",bg:"#b8b8b8",w:1080,h:675,ratio:"16:10",
  typo:{text:"★ bully ★\n3.27 26\n★ ye ★",font:"Inter",weight:"900",italic:false,size:151,lead:1,track:0,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Heavy"},
  ink:{on:true,blur:1.5,thick:108,grunge:false,rough:1,freq:0.035,oct:6,disp:4,seed:42,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"chromakopia",t:"CHROMAKOPIA",color:"#010101",bg:"#048d47",w:1080,h:675,ratio:"16:10",
  typo:{text:"chromakopia",font:"Inter",weight:"700",italic:false,size:86,lead:0.7,track:-0.02326,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:1.5,thick:84,grunge:true,rough:0,freq:0.015,oct:6,disp:5.5,seed:9402,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:0.4,distSize:1,distBlur:0.5,distSeed:9864,choke:37,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"encore",t:"encore",color:"#000000",bg:"#d60000",w:1080,h:675,ratio:"16:10",
  typo:{text:"encore",font:"Archivo Black",weight:"400",italic:false,size:86,lead:1,track:-0.11628,align:"center",upper:false,sx:2.34,sy:1,skew:45,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Black"},
  ink:{on:false,blur:2,thick:-11,grunge:false,rough:6,freq:0.025,oct:6,disp:5.5,seed:42,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.7,mapCon:1.9,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"pixel",t:"error",color:"#ff5400",bg:"#190600",w:1080,h:675,ratio:"16:10",
  typo:{text:">>err404\n    not_found",font:"Inter",weight:"700",italic:false,size:185,lead:0.8,track:0.08649,align:"left",upper:true,sx:1.45,sy:4.64,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:3,thick:110.5,grunge:true,rough:5.5,freq:0.12,oct:6,disp:3,seed:42,uneven:false,unAmt:13,unScale:14.0175,unCov:0.39,unSeed:1337,dist:false,distAmt:69,distMix:0.8,distSize:0.2657,distBlur:0.5,distSeed:17,choke:0,dist2:true,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.33,amount:0.68,seed:1},
   {type:"blur",on:true,blur:14.9,opacity:0.4},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#ff0000",spread:4,opacity:0.24,choke:0},
   {type:"glow",on:true,mode:"outer",autoColor:true,color:"#ff5400",spread:26,opacity:0.85,choke:0},
   {type:"pixelate",on:true,pixelSize:25,gap:28,threshold:-22,aspect:0.25},
   {type:"fisheye",on:true,intensity:54}]},
 {k:"flirt",t:"flirt",color:"#ffffff",bg:"#610009",w:1080,h:1080,ratio:"1:1",
  typo:{text:"I'm in love with\nmy A. ",font:"Inter",weight:"500",italic:false,size:101,lead:1,track:0,align:"left",upper:false,sx:0.99,sy:1.4,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:313.2,y:540,fontApprox:"HelveticaNeue Medium"},
  ink:{on:false,blur:2.5,thick:-136,grunge:false,rough:0,freq:0.01,oct:6,disp:3,seed:1234,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"free-palestine",t:"free palestine",color:"#000000",bg:"#aeaeae",w:1080,h:675,ratio:"16:10",
  typo:{text:"حـــــرروا\nفلسطين",font:"Zain",weight:"400",italic:false,size:151,lead:1,track:0,align:"center",upper:true,sx:2,sy:2,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:1,rot:0,x:540,y:337.5},
  ink:{on:true,blur:4.5,thick:27.5,grunge:true,rough:2,freq:0.035,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:true,distAmt:60,distMix:0.3,distSize:1.4037,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:55,mapX:57,mapY:36,mapBlur:1.2,mapCon:3,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.7,roughness:0.11,amount:0.69,seed:1},
   {type:"inkDensity",on:true,amount:9,contrast:80},
   {type:"ink",on:true,index:4,opacity:1,contrast:46,scale:11,moveX:0,moveY:0},
   {type:"mask",on:true,index:33,opacity:1,contrast:100,scale:0,moveX:0,moveY:0}]},
 {k:"fuck-ai",t:"Fuck Ai",color:"#ffac00",bg:"#000000",w:1080,h:1080,ratio:"1:1",
  typo:{text:"F*ck AI\nI made\nthis with\nmy own\nHands",font:"Merriweather",weight:"700",italic:false,size:101,lead:0.85,track:-0.06931,align:"center",upper:false,sx:1,sy:1.11,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:540},
  ink:{on:true,blur:2.5,thick:47,grunge:true,rough:0.5,freq:0.05,oct:6,disp:3,seed:1234,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#ff0000",spread:3,opacity:0.6,choke:0},
   {type:"fisheye",on:true,intensity:150}]},
 {k:"halftone",t:"Halftone",color:"#a0a0a0",bg:"#000000",w:1080,h:675,ratio:"16:10",
  typo:{text:"Harddd\nCopy™",font:"Inter",weight:"700",italic:false,size:190,lead:0.85,track:0,align:"left",upper:false,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:6.5,thick:60,grunge:true,rough:1,freq:0.125,oct:6,disp:4,seed:1234,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"blur",on:true,blur:1,opacity:0.44},
   {type:"inkDensity",on:true,amount:15,contrast:81},
   {type:"ink",on:true,index:2,opacity:1,contrast:11,scale:6,moveX:0,moveY:0},
   {type:"ink",on:true,index:18,opacity:0.39,contrast:40,scale:0,moveX:0,moveY:0},
   {type:"ink",on:true,index:6,opacity:0.8,contrast:0,scale:6,moveX:0,moveY:0},
   {type:"halftone",on:true,dotSize:11,gap:8,contrast:59,angle:23,blur:15.6,threshold:82,bleed:2.5},
   {type:"paper",on:true,index:2,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:16,opacity:1,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"stamp",t:"Heavy Stamp",color:"#000000",bg:"#ffaa00",w:1080,h:675,ratio:"16:10",
  typo:{text:"HEAVY\nSTAMP",font:"Archivo Black",weight:"400",italic:false,size:110,lead:0.8,track:-0.08182,align:"center",upper:true,sx:1.35,sy:0.9,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:-0.0524,x:540,y:337.5,fontApprox:"HelveticaNeueExtended Heavy Extended"},
  ink:{on:true,blur:5,thick:-24,grunge:true,rough:3.5,freq:0.06,oct:6,disp:3,seed:5824,uneven:true,unAmt:6.5,unScale:8.544,unCov:0.76,unSeed:4571,dist:true,distAmt:45,distMix:0.85,distSize:1.02,distBlur:0.5,distSeed:8310,choke:0,dist2:true,dist2Amt:0.32,dist2Size:17.9958,dist2Mix:0.19,dist2Seed:0,map:30,mapX:30,mapY:22,mapBlur:0.6,mapCon:3,mapInv:true,tex:-1,texOp:0.8},
  fx:[
   {type:"mask",on:true,index:16,opacity:1,contrast:63,scale:0,moveX:0,moveY:-70},
   {type:"mask",on:true,index:0,opacity:1,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"home",t:"home",color:"#b8b8b8",bg:"#000000",w:1080,h:675,ratio:"16:10",
  typo:{text:"home.",font:"Inter",weight:"900",italic:false,size:110,lead:1,track:0,align:"center",upper:false,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Heavy"},
  ink:{on:false,blur:5,thick:0,grunge:true,rough:3.5,freq:0.14,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:42,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:2.7,roughness:0.18,amount:0.8,seed:1},
   {type:"ink",on:true,index:7,opacity:0.49,contrast:27,scale:13,moveX:0,moveY:0},
   {type:"paper",on:true,index:0,opacity:1,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"liquid",t:"Liquid",color:"#6ee0f7",bg:"#00264d",w:1080,h:675,ratio:"16:10",
  typo:{text:"fluidity",font:"Inter",weight:"700",italic:false,size:130,lead:1,track:-0.01538,align:"center",upper:false,sx:1.3,sy:1.3,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:7,thick:-18,grunge:true,rough:9,freq:0.01,oct:1,disp:0,seed:1490,uneven:true,unAmt:6.5,unScale:8.544,unCov:0.76,unSeed:4571,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:655,choke:0,dist2:true,dist2Amt:0.32,dist2Size:17.9958,dist2Mix:0.19,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.7,mapCon:1.9,mapInv:true,tex:-1,texOp:0.8},fx:[]},
 {k:"longtalk",t:"Long Talk",color:"#dddddd",bg:"#0d0d0d",w:1080,h:675,ratio:"16:10",
  typo:{text:"fuck off asshole",font:"Inter",weight:"700",italic:false,size:125,lead:0.8,track:0.032,align:"center",upper:true,sx:0.7,sy:4.64,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"both",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:3,thick:128,grunge:false,rough:0,freq:0.01,oct:6,disp:3,seed:42,uneven:false,unAmt:13,unScale:8.4639,unCov:0.39,unSeed:1337,dist:false,distAmt:40,distMix:0.4,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:true,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"lyrics",t:"Lyrics",color:"#000000",bg:"#ffffff",w:1080,h:675,ratio:"16:10",
  typo:{text:"no more\nparties in LA",font:"Inter",weight:"400",italic:false,size:123,lead:0.9,track:-0.07317,align:"center",upper:false,sx:0.87,sy:1.4,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Roman"},
  ink:{on:false,blur:2.5,thick:-136,grunge:false,rough:0,freq:0.01,oct:6,disp:4,seed:1234,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:0.5,distSize:1,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"blur",on:true,blur:8.5,opacity:1},
   {type:"fisheye",on:true,intensity:68}]},
 {k:"memorial",t:"MEMORIAL",color:"#000200",bg:"#e2f2e7",w:1080,h:720,ratio:"3:2",
  typo:{text:"IN LOVING MEMORY\nVIRGIL ABLOH\n1980 - 2021\nCREATIVE DIRECTOR OF DONDA",font:"Inter",weight:"700",italic:false,size:60,lead:1,track:0,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:360,fontApprox:"HelveticaNeue Bold"},
  ink:{on:false,blur:1,thick:84,grunge:false,rough:1,freq:0.035,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"neon",t:"Neon",color:"#ffd6fa",bg:"#110014",w:1080,h:675,ratio:"16:10",
  typo:{text:"vice night",font:"Inter",weight:"400",italic:false,size:125,lead:1,track:0.056,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Roman"},
  ink:{on:true,blur:3.5,thick:60,grunge:false,rough:0,freq:0.01,oct:6,disp:4,seed:42,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:77,distMix:0.4,distSize:1.99,distBlur:0.5,distSeed:17,choke:14,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"inkDensity",on:true,amount:6,contrast:58},
   {type:"blur",on:true,blur:8.6,opacity:0.45},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#fd4988",spread:7,opacity:1,choke:0},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#ff14f7",spread:17,opacity:0.71,choke:5},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#fd7cec",spread:63,opacity:0.19,choke:0}]},
 {k:"newspaper",t:"Newspaper",color:"#0d0d0d",bg:"#ffffff",w:1080,h:675,ratio:"16:10",
  typo:{text:"الأهرام",font:"Zain",weight:"700",italic:false,size:186,lead:0.9,track:-0.04839,align:"center",upper:false,sx:1.43,sy:2.22,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"Sultan Display Regular"},
  ink:{on:true,blur:3.5,thick:26,grunge:true,rough:4,freq:0.015,oct:6,disp:3,seed:7053,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:47,distMix:0.45,distSize:0.6268,distBlur:0.5,distSeed:8580,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:51,mapX:30,mapY:22,mapBlur:1.4,mapCon:2.2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.25,amount:0.79,seed:1},
   {type:"inkDensity",on:true,amount:17,contrast:100},
   {type:"glow",on:true,mode:"outer",autoColor:true,color:"#0d0d0d",spread:7,opacity:0.55,choke:0},
   {type:"halftone",on:true,dotSize:17,gap:4,contrast:80,angle:22,blur:6.7,threshold:61,bleed:2.3},
   {type:"ink",on:true,index:9,opacity:1,contrast:18,scale:12,moveX:0,moveY:0},
   {type:"ink",on:true,index:18,opacity:0.45,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:1,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:15,opacity:0.52,contrast:57,scale:0,moveX:0,moveY:-83},
   {type:"mask",on:true,index:19,opacity:0.55,contrast:100,scale:0,moveX:0,moveY:0}]},
 {k:"quote",t:"quote",color:"#ffdde1",bg:"#642ca9",w:1080,h:675,ratio:"16:10",
  typo:{text:"What\ngoes  \naround,\nComes\naround    ",font:"Playfair Display",weight:"400",italic:false,size:124,lead:0.8,track:-0.05645,align:"right",upper:false,sx:1,sy:1.16,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5},
  ink:{on:true,blur:2,thick:-6.5,grunge:false,rough:2.5,freq:0.05,oct:6,disp:3,seed:42,uneven:false,unAmt:6,unScale:8.01,unCov:0.5,unSeed:1337,dist:false,distAmt:63,distMix:0.85,distSize:0.1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.7,dist2Size:8.01,dist2Mix:0.5,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:1.2,mapCon:3,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"signature",t:"Signature",color:"#09001f",bg:"#ffffff",w:1080,h:675,ratio:"16:10",
  typo:{text:"With best regards      \nYour Love,",font:"Great Vibes",weight:"400",italic:false,size:123,lead:1,track:-0.04065,align:"right",upper:false,sx:1.22,sy:1,skew:28.5,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:-0.3316,x:540,y:337.5},
  ink:{on:true,blur:1,thick:-51.5,grunge:true,rough:1,freq:0.095,oct:6,disp:4,seed:5228,uneven:false,unAmt:5.5,unScale:9.6921,unCov:0.73,unSeed:7890,dist:true,distAmt:57,distMix:0.4,distSize:5.34,distBlur:0.5,distSeed:2935,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:82,mapX:49,mapY:46,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.25,amount:0.75,seed:1},
   {type:"blur",on:true,blur:3.7,opacity:0.28},
   {type:"ink",on:true,index:10,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"ink",on:true,index:3,opacity:1,contrast:30,scale:14,moveX:0,moveY:0},
   {type:"mask",on:true,index:0,opacity:1,contrast:90,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:3,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:14,opacity:1,contrast:0,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:10,opacity:0.42,contrast:45,scale:0,moveX:0,moveY:0},
   {type:"paper",on:true,index:2,opacity:1,contrast:0,scale:0,moveX:0,moveY:0}]},
 {k:"spray-paint",t:"Spray Paint",color:"#fa2929",bg:"#dddddd",w:1080,h:675,ratio:"16:10",
  typo:{text:"pixelated\nkisses",font:"Inter",weight:"700",italic:false,size:110,lead:0.8,track:0,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"both",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:4.5,thick:76,grunge:true,rough:7.5,freq:0.01,oct:6,disp:4,seed:532,uneven:true,unAmt:5.5,unScale:17.4351,unCov:0.64,unSeed:6832,dist:true,distAmt:61,distMix:1,distSize:0.2815,distBlur:0.5,distSeed:6295,choke:37,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:54,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:1.8,roughness:0.58,amount:0.5,seed:1},
   {type:"inkDensity",on:true,amount:11,contrast:100},
   {type:"blur",on:true,blur:7.3,opacity:0.31},
   {type:"glow",on:true,mode:"outer",autoColor:false,color:"#dd0808",spread:7,opacity:0.51,choke:0},
   {type:"glow",on:true,mode:"outer",autoColor:true,color:"#fa2929",spread:37,opacity:0.56,choke:0}]},
 {k:"stretch",t:"Stretch",color:"#cc0000",bg:"#660000",w:1080,h:675,ratio:"16:10",
  typo:{text:"STRETCH",font:"Archivo Black",weight:"400",italic:false,size:91,lead:1,track:-0.05495,align:"center",upper:true,sx:1.95,sy:0.7,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"width",dynRatio:1,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeueExtended Bold Extended"},
  ink:{on:true,blur:3.5,thick:-5.5,grunge:true,rough:1,freq:0.055,oct:1,disp:0,seed:1234,uneven:false,unAmt:6.5,unScale:8.544,unCov:0.76,unSeed:4571,dist:false,distAmt:40,distMix:0.5,distSize:1.03,distBlur:0.5,distSeed:77,choke:0,dist2:false,dist2Amt:0.32,dist2Size:17.9958,dist2Mix:0.19,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.7,mapCon:1.9,mapInv:true,tex:-1,texOp:0.8},fx:[]},
 {k:"tlop",t:"TLOP",color:"#000000",bg:"#f58c59",w:1080,h:675,ratio:"16:10",
  typo:{text:"the life of      pablo\nthe life of pablo\nthe life of pablo\nthe life of pablo\nthe life of pablo\n\n\nthe life of      pablo\n\nwhich / one\nwhich / one\nwhich / one\nwhich / one\nwhich / one",font:"Inter",weight:"700",italic:false,size:70,lead:1,track:0,align:"left",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:621,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:false,blur:1.5,thick:108,grunge:false,rough:1,freq:0.035,oct:6,disp:5.5,seed:42,uneven:false,unAmt:1,unScale:17.4351,unCov:0.64,unSeed:6832,dist:false,distAmt:40,distMix:1,distSize:1,distBlur:0.5,distSeed:17,choke:0,dist2:false,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"trashed",t:"Trashed",color:"#ffffff",bg:"#000000",w:1080,h:675,ratio:"16:10",
  typo:{text:"trashed text",font:"Inter",weight:"700",italic:false,size:110,lead:1,track:-0.04545,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:3,thick:0,grunge:true,rough:1,freq:0.07,oct:6,disp:3,seed:7466,uneven:true,unAmt:5.5,unScale:9.6921,unCov:0.73,unSeed:7890,dist:true,distAmt:60,distMix:1,distSize:0.4023,distBlur:0.5,distSeed:2277,choke:0,dist2:true,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:55,mapX:30,mapY:22,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},fx:[]},
 {k:"rug",t:"Rug",color:"#ffffff",bg:"#000000",w:1080,h:675,ratio:"16:10",part:["background"],
  typo:{text:"\"keep off\"",font:"Inter",weight:"700",italic:false,size:107,lead:1,track:0,align:"center",upper:true,sx:1,sy:1,skew:0,lang:"en",fit:0.9,autofit:true,dyn:"off",dynRatio:0.9,rot:0,x:540,y:337.5,fontApprox:"HelveticaNeue Bold"},
  ink:{on:true,blur:2.5,thick:75,grunge:true,rough:4,freq:0.165,oct:6,disp:3,seed:4314,uneven:false,unAmt:13,unScale:14.0175,unCov:0.39,unSeed:1337,dist:true,distAmt:40,distMix:0.9,distSize:1.08,distBlur:0.5,distSeed:4117,choke:37,dist2:true,dist2Amt:0.83,dist2Size:12.8427,dist2Mix:0.47,dist2Seed:0,map:-1,mapX:12,mapY:12,mapBlur:0.6,mapCon:2,mapInv:false,tex:-1,texOp:0.8},
  fx:[
   {type:"grain",on:true,size:4.1,roughness:0.26,amount:0.75,seed:1},
   {type:"blur",on:true,blur:3.4,opacity:0.41},
   {type:"mask",on:true,index:0,opacity:0.2,contrast:83,scale:0,moveX:0,moveY:0}]}
];
const LABEL={background:'arka plan görseli',backpaper:'arka kâğıt',warp:'büküm katmanı'};
window.Presets={
  list:LIST,
  label:t=>LABEL[t]||t,
  find:k=>LIST.find(o=>o.k===k)||null,
  /* şablonun mürekkebini + efektini VAR OLAN bir katmana uygula.
     renk alanı türe göre değişir: metin→color, şekil→fill, split→c2 */
  apply(L,k,opt){
    const o=this.find(k);if(!o||!L||!window.Bleed)return null;
    L.ink=Object.assign({},window.Bleed.DEF,o.ink,{preset:k});
    L.ink.fx=(o.fx||[]).map((f,i)=>Object.assign({id:f.type+'-'+i},f));
    if((!opt||opt.color!==false)&&o.color){
      if(L.type==='text')L.color=o.color;
      else if(L.type==='shape')L.fill=o.color;
      else if(L.type==='split')L.c2=o.color;
    }
    return o;
  },
  /* şablondan TAM TASARIM kur: sayfa oranı + zemin + metin katmanı + mürekkep + efekt.
     Katmanı döndürür; belgeyi çağıran yerleştirir (Doc.applyPreset). */
  build(k){
    const o=this.find(k);if(!o)return null;
    const t=o.typo;
    const L=window.Doc.makeText({
      name:o.t,text:t.text,font:t.font,weight:t.weight,italic:t.italic,
      size:t.size,lead:t.lead,track:t.track,align:t.align,upper:t.upper,lang:t.lang,
      sx:t.sx,sy:t.sy,skew:t.skew,rot:t.rot,color:o.color,autoW:true
    });
    this.apply(L,k,{color:false});
    this.fit(L,o);
    L.x=t.x;L.y=t.y;
    return {preset:o,layer:L};
  },
  /* Özgün motorun sığdırması. İki iş yapıyor:
     1) dynamicEffectMode esnetmeyi sayfadan türetiyor ('height'/'both' dikeyi hesaplar,
        'width'/'both' yatay esnetmeyi 1'e sabitler),
     2) autoFit: metin kutusu (mürekkep/grunge payı dahil) sayfanın %fit'ine sığsın diye
        puntoyu küçültür. Yalnızca küçültür; alt sınır 0.1.
     Bu olmadan pixel/blurry gibi ağır esnetmeli şablonlar sayfanın dışına taşıyor. */
  fit(L,o){
    const t=o.typo,D=window.Doc;
    if(!t.autofit)return 1;
    const r=Math.max(o.w,o.h)/1000,p=L.ink;
    let pad=0;
    if(p&&p.on&&p.blur)pad=Math.max(pad,p.blur*r*2);
    if(p&&p.grunge)pad=Math.max(pad,Math.max(p.rough||0,p.disp||0)*r);
    if(t.dyn==='height'||t.dyn==='both'){
      L._lay=null;
      const bh=D.layoutText(L).bh;
      if(bh>0)L.sy=+Math.max(.2,Math.min(30,(o.h-40*r)*t.dynRatio/bh)).toFixed(4);
    }
    /* 'width'/'both': yatay esnetme kaydırıcısı kapanır, onun yerine HER SATIR tek tek
       sayfa genişliğine yayılır (özgün motorda satır başına ölçek) */
    if(t.dyn==='width'||t.dyn==='both'){
      L.sx=1;
      L.fitW=+Math.max(1,(o.w*t.fit-40*r)*t.dynRatio).toFixed(2);
    }
    L._lay=null;
    const lay=D.layoutText(L),bw=lay.w+2*pad,bh=lay.h+2*pad;
    if(!(bw>0)||!(bh>0)){D.syncText(L,true);return 1;}
    const sw=o.w*t.fit/bw,sh=o.h*t.fit/bh;
    let f=t.dyn==='width'?sh:t.dyn==='height'?sw:t.dyn==='both'?1:Math.min(sw,sh);
    f=Math.max(.1,Math.min(1,f));
    if(f<1){L.size*=f;L._lay=null;}
    D.syncText(L,true);
    return f;
  }
};
})();
