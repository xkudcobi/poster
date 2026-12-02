/* POSTER — şablon galerisi.
   Şablona basmak bitmiş bir tasarım kurar: sayfa oranı, zemin, yazı, mürekkep, efekt.
   Önizlemeleri kendi motorumuz çiziyor. */
(function(){
const $=id=>document.getElementById(id);

/* ---------- soru kutusu ---------- */
let askOpen=false;
function ask(title,body,actions){
  const box=$('ask'),acts=$('askActions');
  if(!box)return;
  $('askTitle').textContent=title;
  $('askBody').innerHTML=body;
  acts.innerHTML='';
  actions.forEach(a=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=a.t;if(a.cls)b.className=a.cls;
    b.addEventListener('click',()=>{close();a.fn&&a.fn();});
    acts.appendChild(b);
  });
  box.hidden=false;askOpen=true;
  const first=acts.querySelector('button');if(first)first.focus();
  function close(){box.hidden=true;askOpen=false;document.removeEventListener('keydown',esc);}
  function esc(e){if(e.key==='Escape'){e.stopPropagation();close();}}
  document.addEventListener('keydown',esc);
}

/* ---------- önizleme: şablonu küçük tuvale çiz ---------- */
function shot(k,W){
  const b=window.Presets&&Presets.build(k);
  if(!b)return null;
  const o=b.preset,s=W/o.w,H=Math.max(1,Math.round(o.h*s));
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d');
  x.fillStyle=o.bg||'#ffffff';x.fillRect(0,0,W,H);
  x.save();x.scale(s,s);
  try{Doc.drawLayer(x,b.layer,s);}catch(e){}
  x.restore();
  return c;
}

/* ---------- kartlar ---------- */
let painted=false;
function paint(){
  const host=$('galGrid');
  if(!host||painted||!window.Presets)return;
  painted=true;
  const list=Presets.list;
  const cnt=$('galCount');
  const approx=list.filter(o=>o.part).length;
  if(cnt)cnt.textContent=list.length+' hazır tasarım · '+(list.length-approx)+' birebir'+
    (approx?', '+approx+' yaklaşık':'')+' · birine bas, tuvalde açılsın';
  const jobs=[];
  list.forEach(o=>{
    const b=document.createElement('button');
    b.className='gcard'+(o.part?' approx':'');b.type='button';b.dataset.preset=o.k;
    b.title=o.t+' — '+o.ratio+(o.typo&&o.typo.fontApprox?' · yüz yaklaşık: '+o.typo.fontApprox:'');
    const pend=document.createElement('div');pend.className='gpend';pend.textContent='çiziliyor…';
    const cap=document.createElement('div');cap.className='cap';
    cap.innerHTML='<b></b><i>'+o.ratio+'</i>';
    cap.querySelector('b').textContent=o.t;
    b.append(pend,cap);
    b.addEventListener('click',()=>pick(o.k));
    host.appendChild(b);
    jobs.push(()=>{
      const c=shot(o.k,336);
      if(c){c.className='shot';c.style.width='100%';c.style.height='auto';pend.replaceWith(c);}
      else pend.textContent='çizilemedi';
    });
  });
  /* tembel çiz: her karede bir şablon, arayüz kilitlenmesin */
  let i=0;
  const step=()=>{
    const t0=performance.now();
    while(i<jobs.length&&performance.now()-t0<24)jobs[i++]();
    if(i<jobs.length)requestAnimationFrame(step);
  };
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>requestAnimationFrame(step));
  else requestAnimationFrame(step);
}

/* ---------- şablon seç: boşsa kur, doluysa sor ---------- */
function build(k,mode){
  const L=Doc.applyPreset(k,mode);
  if(!L)return;
  Doc.commit();
  close();
  if(window.Editor){
    Editor.select&&Editor.select(L.id);
    Editor.refit&&Editor.refit();
    Editor.buildProps&&Editor.buildProps();
    Editor.request&&Editor.request();
  }
  const o=Presets.find(k);
  if(window.App&&App.toast)App.toast(o?('“'+o.t+'” kuruldu — yazıyı çift tıkla düzenle'):'Şablon kuruldu');
}
function pick(k){
  const o=window.Presets&&Presets.find(k);
  if(!o)return;
  const n=Doc.layers.length;
  if(!n)return build(k,'replace');
  ask('“'+o.t+'” uygula',
    'Tuvalde <b>'+n+' katman</b> var. Şablon kendi sayfa oranını ('+o.ratio+'), zeminini ve '+
    'yazısını getiriyor.',
    [{t:'Yerine koy',fn:()=>build(k,'replace')},
     {t:'Yanına ekle',fn:()=>build(k,'add')},
     {t:'Vazgeç'}]);
}

/* ---------- aç / kapat ---------- */
function open(){const g=$('gallery');if(g){g.hidden=false;paint();}}
function close(){const g=$('gallery');if(g)g.hidden=true;}
/* araca girince: belge boşsa galeri kendiliğinden açılır, doluysa tasarım görünür */
function sync(tool){
  if(tool!=='presets')return close();
  if(!Doc.layers.length)open();else close();
}

window.Gallery={open,close,sync,paint,pick,ask,shot,
  get asking(){return askOpen;}};
})();
