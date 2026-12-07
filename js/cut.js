/* POSTER — kes çıkar: fotoğrafın yanına renkli bir panel koyar, sonra ikisinden
   aynı yerlerden yıldız / daire / kalp keser. Fotoğrafta delik açılan yer panelde
   dolu, panelde kesilen yer fotoğrafla dolu görünür — iki taraf birbirinin negatifi.

   Dışarıdan birebir taşınan bir araç (sahibinin izniyle, 2026-12-07).
   Özgün kaynak, motor sökümü ve doğrulama kaydı depo içindeki taşıma notlarında.

   Motor özgün kaynaktan harfi harfine aynı: geo / path / cover / paint / point / add
   ve kırpma matematiği hiç değişmedi — aynı girdi aynı pikseli verir.
   Değişen yalnız kabuk: POSTER'ın sağ paneli, Türkçe arayüz, PNG indirme ve
   "katmana ekle". Özgündeki bahşiş kutusu ve kendi gezinmesi alınmadı.

   Kendi çalışma alanı olan bir araç (bkz. js/stone.js): POSTER'ın rayı ve katman
   paneli bu alanda susar, belgeye kendiliğinden dokunmaz.

   Ad çakışması yok: $, st, geo, paint burada yereldir. */
(function(){
const $=id=>document.getElementById(id);

/* ---------------- sabitler ---------------- */
/* özgün palet, aynı sıra ve aynı kodlar */
const COLORS=[
  {id:'#ff3d7f',l:'çilek'},{id:'#c6f03a',l:'misket limonu'},{id:'#4fd2ff',l:'gök mavisi'},
  {id:'#111111',l:'siyah'},{id:'#ffc8dd',l:'bebek pembesi'},{id:'#d9c9ff',l:'leylak'},
  {id:'#c4f0d8',l:'nane'},{id:'#fff0a6',l:'tereyağı'},{id:'#c7e3ff',l:'pudra mavisi'},
  {id:'#ffd5b8',l:'şeftali'},{id:'#f2ebe2',l:'krem'}
];
const LAYOUTS=[{v:'side',t:'Yan yana'},{v:'stack',t:'Üst üste'}];
const SHAPES=[{v:'star',t:'Yıldız'},{v:'circle',t:'Daire'},{v:'heart',t:'Kalp'}];

const st={color:'#ffc8dd',layout:'stack',swap:false,shape:'star',size:6};

/* ---------------- durum ---------------- */
let cv=null,ctx=null;              /* çalışma tuvali */
let photo=null;                    /* kırpılmış fotoğraf (canvas) */
let strokes=[];                    /* her basış bir dizi: geri alma birimi */
let drawing=false,last=null;
let src=null,cz=1,cx=.5,cy=.5;     /* kırpma: özgün görsel + yakınlaşma + odak */
let ccv=null,cctx=null,dragging=null;
let panel=null,board=null,swatchBox=null,sizeInp=null;
let built=false;
const redraw=[];                   /* seçili durumu yeniden boyayan parçalar */

/* ---------------- motor (özgün kaynaktan birebir) ---------------- */

/* fotoğraf seçilmeden önce gösterilen üretilmiş sahne */
const sample=(()=>{
  const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,800);
  g.addColorStop(0,'#bfe3ff');g.addColorStop(.55,'#fde7ef');g.addColorStop(1,'#7fb069');
  x.fillStyle=g;x.fillRect(0,0,600,800);
  x.fillStyle='#5a8f47';
  for(let i=0;i<260;i++){const gx=(i*37)%600,gh=40+(i*53)%120;x.fillRect(gx,800-gh,3,gh);}
  x.fillStyle='#fff6c9';x.beginPath();x.arc(420,210,70,0,6.283);x.fill();
  x.fillStyle='rgba(17,17,17,.75)';
  x.font='500 30px "IBM Plex Mono", monospace';x.textAlign='center';
  x.fillText('bir fotoğraf seç',300,430);
  return c;
})();

/* yerleşim: panel ile fotoğrafın boyu ve yeri.
   yan yana 720×960 iki parça (1440×960), üst üste 1080×720 iki parça (1080×1440). */
function geo(){
  const img=photo||sample,side=st.layout==='side';
  const pw=side?720:1080,ph=side?960:720;
  const a={x:0,y:0},b=side?{x:pw,y:0}:{x:0,y:ph};
  return {img,pw,ph,W:side?pw*2:pw,H:side?ph:ph*2,P:st.swap?b:a,C:st.swap?a:b};
}
/* kesilen şeklin yolu — yıldızın dönüşü her basışta tohumlanır */
function path(sh,x,y,r){
  if(sh.shape==='circle'){ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,6.283);return;}
  if(sh.shape==='heart'){
    ctx.moveTo(x,y+r*.9);
    ctx.bezierCurveTo(x-r*1.4,y-r*.1,x-r*.7,y-r*1.1,x,y-r*.4);
    ctx.bezierCurveTo(x+r*.7,y-r*1.1,x+r*1.4,y-r*.1,x,y+r*.9);
    return;
  }
  for(let i=0;i<10;i++){
    const a=-Math.PI/2+sh.rot+i*Math.PI/5,rr=i%2?r*.42:r;
    const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
    i?ctx.lineTo(px,py):ctx.moveTo(px,py);
  }
  ctx.closePath();
}
/* kutuyu ezmeden dolduran yerleştirme (object-fit: cover) */
function cover(img,x,y,w,h){
  const r=Math.max(w/img.width,h/img.height),sw=w/r,sh=h/r;
  ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
}
function paint(){
  if(!cv)return;
  const g=geo();
  if(cv.width!==g.W||cv.height!==g.H){cv.width=g.W;cv.height=g.H;}
  if(board){
    board.style.maxWidth=st.layout==='side'?'100%':'460px';
    board.style.margin=st.layout==='side'?'0':'0 auto';
  }
  const all=strokes.flat();
  /* fotoğraf tarafı: önce fotoğraf, üstüne renkli şekiller (delik yerine dolgu) */
  ctx.save();ctx.beginPath();ctx.rect(g.P.x,g.P.y,g.pw,g.ph);ctx.clip();
  cover(g.img,g.P.x,g.P.y,g.pw,g.ph);
  ctx.fillStyle=st.color;ctx.beginPath();
  all.forEach(s=>path(s,g.P.x+s.u*g.pw,g.P.y+s.v*g.ph,s.s*g.pw));
  ctx.fill();ctx.restore();
  /* panel tarafı: düz renk, şekillerin içi fotoğrafla dolu */
  ctx.save();ctx.beginPath();ctx.rect(g.C.x,g.C.y,g.pw,g.ph);ctx.clip();
  ctx.fillStyle=st.color;ctx.fillRect(g.C.x,g.C.y,g.pw,g.ph);
  if(all.length){
    ctx.beginPath();
    all.forEach(s=>path(s,g.C.x+s.u*g.pw,g.C.y+s.v*g.ph,s.s*g.pw));
    ctx.clip();cover(g.img,g.C.x,g.C.y,g.pw,g.ph);
  }
  ctx.restore();
  syncHint();
}
/* imleci hangi parçanın içindeyse o parçanın 0..1 koordinatına çevir */
function point(e){
  const r=cv.getBoundingClientRect();
  const x=(e.clientX-r.left)*cv.width/r.width,y=(e.clientY-r.top)*cv.height/r.height,g=geo();
  for(const P of [g.P,g.C])
    if(x>=P.x&&x<P.x+g.pw&&y>=P.y&&y<P.y+g.ph)
      return {u:(x-P.x)/g.pw,v:(y-P.y)/g.ph,g};
  return null;
}
function add(p){
  strokes[strokes.length-1].push({
    u:p.u,v:p.v,s:st.size/100,shape:st.shape,rot:(Math.random()-.5)*.7
  });
  last=p;paint();
}

/* ---------------- kırpma ---------------- */
const aspect=()=>(st.layout==='side'?720/960:1080/720);
const cscale=(w,h)=>Math.max(w/src.width,h/src.height)*cz;
/* odak kutudan dışarı kaçmasın: kenarda boşluk açılmaz */
function clampC(w,h){
  const s2=cscale(w,h),hx=w/(2*s2*src.width),hy=h/(2*s2*src.height);
  cx=Math.min(1-hx,Math.max(hx,cx));cy=Math.min(1-hy,Math.max(hy,cy));
}
function drawCrop(){
  const w=ccv.width,h=ccv.height;clampC(w,h);const s2=cscale(w,h);
  cctx.clearRect(0,0,w,h);
  cctx.drawImage(src,w/2-cx*src.width*s2,h/2-cy*src.height*s2,src.width*s2,src.height*s2);
}
function applyCrop(){
  if(!src)return;
  const A=aspect(),W=A<1?1080:1620,H=Math.round(W/A);
  const out=document.createElement('canvas');out.width=W;out.height=H;
  clampC(W,H);const s2=cscale(W,H);
  out.getContext('2d').drawImage(src,W/2-cx*src.width*s2,H/2-cy*src.height*s2,
    src.width*s2,src.height*s2);
  photo=out;paint();
}
function openCrop(){
  const A=aspect();
  if(A<1){ccv.width=600;ccv.height=Math.round(600/A);}
  else{ccv.height=500;ccv.width=Math.round(500*A);}
  $('coZoom').value=cz;drawCrop();
  $('coCrop').hidden=false;$('coCropOk').focus();
}

/* ---------------- arayüz: çalışma alanı ---------------- */
function el(tag,cls,html){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(html!=null)e.innerHTML=html;
  return e;
}
function buildPane(){
  const stage=$('stage');if(!stage)return;
  const pane=el('div','co-pane');pane.id='coPane';pane.hidden=true;
  pane.innerHTML=
    '<div class="co-wrap">'+
      '<div class="co-board" id="coBoard">'+
        '<canvas id="coCv" width="1080" height="1440" role="img" '+
          'aria-label="Fotoğrafın yanında renkli panel, ikisinden şekiller kesilmiş"></canvas>'+
      '</div>'+
      '<p class="co-hint" id="coHint">İki taraftan birine de çizebilirsin · '+
        'üst üste yerleşim 1080×1440 kaydeder</p>'+
      '<div class="co-acts">'+
        '<button class="co-big" id="coSprinkle2" type="button">Serp</button>'+
        '<button class="co-big" id="coDl2" type="button">PNG indir</button>'+
      '</div>'+
    '</div>'+
    /* kırpma penceresi: özgünün "drag to move · slide to zoom" kutusu */
    '<div class="co-modal" id="coCrop" hidden role="dialog" aria-modal="true" '+
      'aria-labelledby="coCropTitle">'+
      '<div>'+
        '<h3 id="coCropTitle">Kadrajı seç</h3>'+
        '<p class="note">Taşımak için sürükle · yakınlaşmak için kaydırıcıyı kullan.</p>'+
        '<canvas id="coCropCv" width="600" height="800"></canvas>'+
        '<label class="sr" for="coZoom">Yakınlaşma</label>'+
        '<input id="coZoom" type="range" min="1" max="3" step="0.01" value="1">'+
        '<div class="row2">'+
          '<button class="wide accent" id="coCropOk" type="button">Bu kadrajı kullan ✓</button>'+
          '<button class="wide" id="coCropCancel" type="button">İptal</button>'+
        '</div>'+
      '</div>'+
    '</div>';
  stage.appendChild(pane);
  cv=$('coCv');ctx=cv.getContext('2d');
  board=$('coBoard');
  ccv=$('coCropCv');cctx=ccv.getContext('2d');

  /* ---- tuvale çizme ---- */
  cv.addEventListener('pointerdown',e=>{
    const p=point(e);if(!p)return;
    cv.setPointerCapture(e.pointerId);drawing=true;strokes.push([]);add(p);
  });
  cv.addEventListener('pointermove',e=>{
    if(!drawing)return;
    const p=point(e);if(!p||!last)return;
    const du=(p.u-last.u)*p.g.pw,dv=(p.v-last.v)*p.g.ph;
    const gap=st.size/100*p.g.pw*2.3;        /* şekiller üst üste binmesin */
    if(du*du+dv*dv>gap*gap)add(p);
  });
  ['pointerup','pointercancel'].forEach(n=>
    cv.addEventListener(n,()=>{drawing=false;}));

  /* ---- kırpma penceresi ---- */
  ccv.addEventListener('pointerdown',e=>{
    ccv.setPointerCapture(e.pointerId);dragging={x:e.clientX,y:e.clientY};
  });
  ccv.addEventListener('pointermove',e=>{
    if(!dragging)return;
    const r=ccv.getBoundingClientRect(),k=ccv.width/r.width;
    const s2=cscale(ccv.width,ccv.height);
    cx-=(e.clientX-dragging.x)*k/(s2*src.width);
    cy-=(e.clientY-dragging.y)*k/(s2*src.height);
    dragging={x:e.clientX,y:e.clientY};drawCrop();
  });
  ['pointerup','pointercancel'].forEach(n=>
    ccv.addEventListener(n,()=>{dragging=null;}));
  $('coZoom').addEventListener('input',e=>{cz=+e.target.value;drawCrop();});
  $('coCropOk').addEventListener('click',()=>{$('coCrop').hidden=true;applyCrop();});
  $('coCropCancel').addEventListener('click',()=>{
    $('coCrop').hidden=true;
    if(!photo){src=null;syncPhoto();}
  });
  $('coSprinkle2').addEventListener('click',sprinkle);
  $('coDl2').addEventListener('click',exportPNG);

  /* sayfanın üstüne fotoğraf bırakılabilir */
  const bd=$('coBoard');
  bd.addEventListener('dragover',e=>{e.preventDefault();bd.classList.add('drag');});
  bd.addEventListener('dragleave',()=>bd.classList.remove('drag'));
  bd.addEventListener('drop',e=>{
    e.preventDefault();bd.classList.remove('drag');
    loadFile(e.dataTransfer.files&&e.dataTransfer.files[0]);
  });
}

/* ---------------- arayüz: sağ panel ---------------- */
function block(par,title){
  const s=el('section','group');
  if(title)s.appendChild(el('h3',null,title));
  par.appendChild(s);
  return s;
}
function toggles(par,label,cls,opts,get,set){
  const c=el('div','ctl');
  if(label)c.appendChild(el('label',null,'<span>'+label+'</span>'));
  const g=el('div','toggles '+cls);
  const btns=opts.map(op=>{
    const b=el('button','toggle',op.t);b.type='button';
    b.addEventListener('click',()=>{set(op.v);sync();});
    g.appendChild(b);return b;
  });
  const sync=()=>btns.forEach((b,i)=>b.classList.toggle('on',get()===opts[i].v));
  sync();redraw.push(sync);
  c.appendChild(g);par.appendChild(c);
  return g;
}
function buildPanel(){
  const side=$('side');if(!side)return;
  panel=el('div','mpanel co-panel');panel.id='coPanel';panel.hidden=true;
  const layers=side.querySelector('.layers');
  if(layers)side.insertBefore(panel,layers);else side.appendChild(panel);

  /* ---- 01 fotoğraf ---- */
  const s1=block(panel,'Kes Çıkar <small>fotoğraf + renkli panel</small>');
  s1.appendChild(el('p','note','Bir fotoğraf seç, kadrajını ayarla, sonra iki '+
    'taraftan birine çiz. Çizdiğin yerler fotoğrafta dolu renk, panelde '+
    'fotoğrafın kendisi olur.'));
  const act1=el('div','actions');
  const pick=el('button',null,'Fotoğraf seç ↑');pick.type='button';
  pick.addEventListener('click',()=>$('coFile').click());
  const recrop=el('button',null,'Kadrajı değiştir');recrop.type='button';recrop.id='coRecrop';
  recrop.addEventListener('click',()=>{if(src)openCrop();});
  act1.append(pick,recrop);s1.appendChild(act1);
  const fi=document.createElement('input');
  fi.type='file';fi.accept='image/*';fi.hidden=true;fi.id='coFile';
  fi.addEventListener('change',e=>{loadFile(e.target.files[0]);e.target.value='';});
  s1.appendChild(fi);

  /* ---- 02 renk ---- */
  const s2=block(panel,'Renk');
  swatchBox=el('div','co-sws');s2.appendChild(swatchBox);
  buildSwatches();
  const row=el('div','colorrow');
  const cp=document.createElement('input');
  cp.type='color';cp.value=st.color;cp.id='coCustom';
  cp.addEventListener('input',e=>{st.color=e.target.value;buildSwatches();paint();});
  row.append(cp,el('span','note','kendi rengini seç'));
  s2.appendChild(row);

  /* ---- 03 yerleşim ---- */
  const s3=block(panel,'Yerleşim');
  toggles(s3,null,'t2',LAYOUTS,()=>st.layout,v=>{
    st.layout=v;if(src)applyCrop();else paint();
  });
  const sw=el('div','toggles t1');
  const swb=el('button','toggle','Tarafları değiştir');swb.type='button';
  swb.addEventListener('click',()=>{
    st.swap=!st.swap;swb.classList.toggle('on',st.swap);paint();
  });
  sw.appendChild(swb);s3.appendChild(sw);

  /* ---- 04 şekil + boyut ---- */
  const s4=block(panel,'Şekil');
  toggles(s4,null,'t3',SHAPES,()=>st.shape,v=>{st.shape=v;});
  const c=el('div','ctl');
  const lb=el('label',null,'Boyut');lb.setAttribute('for','coSize');
  c.appendChild(lb);
  const rg=el('div','range');
  sizeInp=document.createElement('input');
  sizeInp.type='range';sizeInp.id='coSize';sizeInp.min=2;sizeInp.max=14;sizeInp.value=st.size;
  rg.append(sizeInp,document.createElement('output'));
  c.appendChild(rg);s4.appendChild(c);
  App.bindRange(sizeInp);
  sizeInp.addEventListener('input',e=>{st.size=+e.target.value;});

  /* ---- 05 oyna ---- */
  const s5=block(panel,'Oyna');
  const a5=el('div','actions');
  const b1=el('button',null,'Serp');b1.type='button';b1.addEventListener('click',sprinkle);
  const b2=el('button',null,'Geri al');b2.type='button';b2.addEventListener('click',undo);
  const b3=el('button','danger','Baştan');b3.type='button';b3.addEventListener('click',restart);
  a5.append(b1,b2,b3);s5.appendChild(a5);

  /* ---- 06 çıkış ---- */
  const s6=block(panel,'Çıkış');
  const dl=el('button','wide accent','PNG indir ↓');dl.type='button';
  dl.addEventListener('click',exportPNG);s6.appendChild(dl);
  const lay=el('button','wide','Katmana ekle');lay.type='button';
  lay.addEventListener('click',toLayer);s6.appendChild(lay);
  s6.appendChild(el('p','note','Üst üste yerleşim 1080×1440, yan yana 1440×960 kaydeder.'));
}
function buildSwatches(){
  if(!swatchBox)return;
  swatchBox.innerHTML=COLORS.map(it=>
    '<button class="co-sw" type="button" data-id="'+it.id+'" aria-label="'+it.l+'" '+
    'aria-pressed="'+(st.color===it.id)+'" style="background:'+it.id+'"></button>').join('');
  swatchBox.querySelectorAll('[data-id]').forEach(b=>
    b.addEventListener('click',()=>{
      st.color=b.dataset.id;
      const cp=$('coCustom');if(cp)cp.value=st.color;
      buildSwatches();paint();
    }));
}
function syncHint(){
  const h=$('coHint');if(!h)return;
  h.textContent=photo
    ?'İki taraftan birine de çizebilirsin · '+(st.layout==='side'?'1440×960':'1080×1440')+' kaydeder'
    :'Önce bir fotoğraf seç ya da buraya bırak · şimdilik örnek sahne görünüyor';
}
function syncPhoto(){
  const r=$('coRecrop');if(r)r.disabled=!src;
}

/* ---------------- eylemler ---------------- */
function loadFile(f){
  if(!f)return;
  if(!/^image\//.test(f.type||'')){App.toast('Bu bir görsel değil');return;}
  const im=new Image();
  im.onload=()=>{
    src=im;cz=1;cx=.5;cy=.5;photo=null;syncPhoto();openCrop();
  };
  im.onerror=()=>App.toast('Görsel açılamadı');
  im.src=URL.createObjectURL(f);
}
function sprinkle(){
  const g=[];const n=10+Math.floor(Math.random()*8);
  for(let i=0;i<n;i++)g.push({
    u:.06+Math.random()*.88,v:.05+Math.random()*.9,
    s:st.size/100*(.7+Math.random()*.6),shape:st.shape,rot:(Math.random()-.5)*.7
  });
  strokes.push(g);paint();
}
function undo(){strokes.pop();paint();}
function restart(){
  strokes=[];photo=null;src=null;syncPhoto();
  Object.assign(st,{color:'#ffc8dd',layout:'stack',swap:false,shape:'star',size:6});
  if(sizeInp)App.setRange(sizeInp,6);
  const cp=$('coCustom');if(cp)cp.value='#ffc8dd';
  buildSwatches();redraw.forEach(f=>f());
  if(panel)panel.querySelectorAll('.toggles.t1 .toggle').forEach(b=>b.classList.remove('on'));
  paint();
}
function exportPNG(){
  paint();
  cv.toBlob(blob=>{
    if(!blob){App.toast('Görsel kaydedilemedi');return;}
    App.download(App.stamp('poster-kes')+'.png',blob);
    App.toast('PNG indirildi — '+cv.width+'×'+cv.height,2600);
  },'image/png');
}
function toLayer(){
  paint();
  const c=document.createElement('canvas');
  c.width=cv.width;c.height=cv.height;
  c.getContext('2d').drawImage(cv,0,0);
  c._name='Kes çıkar';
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
  syncPhoto();paint();
}
/* araca girip çıkma: alan ve panel açılır, POSTER'ın kendi paneli susar */
function sync(tool){
  if(!built){
    if(tool!=='cut')return;
    build();
  }
  const on=tool==='cut';
  const pane=$('coPane');
  if(pane)pane.hidden=!on;
  if(panel)panel.hidden=!on;
  const pr=$('props'),lay=$('layersBox');
  if(on){
    if(pr)pr.hidden=true;
    if(lay)lay.hidden=true;
    paint();
  }else{
    if(pr&&!document.querySelector('.mpanel:not([hidden])'))pr.hidden=false;
    if(lay)lay.hidden=false;
    const cr=$('coCrop');if(cr)cr.hidden=true;
  }
}

window.Cut={sync,
  get state(){return st;},
  /* testler için: motor parçaları doğrudan çağrılabilsin */
  _paint:paint,_geo:geo,_strokes:()=>strokes,_sprinkle:sprinkle,
  _undo:undo,_restart:restart,_cv:()=>cv,_build:build,
  _setPhoto:c=>{photo=c;paint();}};
})();
