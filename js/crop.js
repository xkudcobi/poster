/* POSTER — görsel penceresi / kırpma modu.
   Çerçeve tutamaçlarla özgürce şekillenir, görsel ezilmez: kırpma kaynak dikdörtgenini
   çerçeve oranından türetir. Çerçevenin içinde sürükleyerek kadrajı kaydırırsın. */
(function(){
const $=id=>document.getElementById(id);
const C={L:null,orig:null,drag:null};

function src(){const L=C.L;return L?(L.cut||L.src):null;}
function rect(){const s=src();return s?Doc.cropRect(C.L,s):null;}
function request(){Editor.request();}

function setZoom(z){
  const L=C.L;if(!L||!L.crop)return;
  L.crop.z=Math.max(1,Math.min(8,z));
  App.setRange($('krZoom'),+L.crop.z.toFixed(2));
  clamp();request();
}
/* odak, kırpma kaynağın dışına taşmayacak şekilde sınırlanır */
function clamp(){
  const L=C.L,s=src();if(!L||!L.crop||!s)return;
  const r=rect();if(!r)return;
  L.crop.fx=(r.x+r.w/2)/s.width;L.crop.fy=(r.y+r.h/2)/s.height;
}
function center(){
  const L=C.L;if(!L||!L.crop)return;
  L.crop.fx=.5;L.crop.fy=.5;request();
}
/* çerçeveyi verilen orana getir (alanı koruyarak) */
function setAspect(fa){
  const L=C.L;if(!L)return;
  const area=L.w*L.h,w=Math.sqrt(area*fa),h=w/fa;
  L.w=w;L.h=h;clamp();request();Editor.syncProps();
}
function fitFrame(){
  const L=C.L,s=src();if(!L||!s)return;
  const r=rect();if(!r)return;
  /* çerçeveyi görünen kadrajın oranına getir: artık kırpma kenarı kalmaz */
  L.h=L.w*r.h/r.w;clamp();request();Editor.syncProps();
}

const mode={
  name:'crop',panel:'cropPanel',lockSelection:true,freeResize:true,noHover:true,
  bar:'<b>Görsel penceresi</b><span>İçinde sürükle: kadrajı kaydır · Tutamaçlar: çerçeveyi şekillendir · [ ]: yakınlaşma · Enter: uygula · Esc: iptal</span>',
  handles(){return['nw','n','ne','e','se','s','sw','w'];},
  lockRatio(){return false;},
  afterResize(){clamp();},
  afterTransform(){clamp();},
  down(e,p,dp,api){
    const L=C.L;if(!L)return false;
    const q=api.toLocal(L,dp),m=10/api.zoom;
    /* kenara yakınsa tutamaç çalışsın */
    if(Math.abs(q.x)>L.w/2-m||Math.abs(q.y)>L.h/2-m)return false;
    const r=rect();if(!r)return false;
    C.drag={q,fx:L.crop.fx,fy:L.crop.fy,r};
    return true;
  },
  move(e,p,dp,api){
    const L=C.L,s=src(),d=C.drag;if(!d||!L||!s)return;
    const q=api.toLocal(L,dp);
    const kx=(d.r.w/L.w)*(L.flipX?-1:1),ky=(d.r.h/L.h)*(L.flipY?-1:1);
    L.crop.fx=d.fx-(q.x-d.q.x)*kx/s.width;
    L.crop.fy=d.fy-(q.y-d.q.y)*ky/s.height;
    clamp();request();
  },
  up(){C.drag=null;},
  overlay(ctx,api){
    const L=C.L,s=src();if(!L||!s||!L.crop)return;
    const r=rect();if(!r)return;
    /* kaynağı, kırpma dikdörtgeni çerçeveye oturacak şekilde yerleştir */
    const kx=L.w/r.w,ky=L.h/r.h;
    ctx.save();
    api.layerTransform(ctx,L);
    /* kırpılan bölge hayalet olarak görünür: ne kaybettiğini görürsün */
    ctx.globalAlpha=.2;
    ctx.imageSmoothingQuality='low';
    ctx.drawImage(s,-L.w/2-r.x*kx,-L.h/2-r.y*ky,s.width*kx,s.height*ky);
    ctx.restore();
    /* üçte bir ızgarası */
    const c=api.corners(L).map(q=>api.toScreen(q.x,q.y));
    ctx.save();ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=1;ctx.setLineDash([3,3]);
    for(let i=1;i<3;i++){
      const a={x:c[0].x+(c[1].x-c[0].x)*i/3,y:c[0].y+(c[1].y-c[0].y)*i/3};
      const b={x:c[3].x+(c[2].x-c[3].x)*i/3,y:c[3].y+(c[2].y-c[3].y)*i/3};
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      const e={x:c[0].x+(c[3].x-c[0].x)*i/3,y:c[0].y+(c[3].y-c[0].y)*i/3};
      const f={x:c[1].x+(c[2].x-c[1].x)*i/3,y:c[1].y+(c[2].y-c[1].y)*i/3};
      ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(f.x,f.y);ctx.stroke();
    }
    ctx.restore();
    Editor.api.status(`Kadraj ${Math.round(r.w)}×${Math.round(r.h)} px · yakınlaşma ${(L.crop.z||1).toFixed(2)}×`);
  },
  key(e){
    if(e.key==='Enter'){e.preventDefault();apply();return true;}
    if(e.key==='Escape'){e.preventDefault();cancel();return true;}
    if(e.key===']'){setZoom((C.L.crop.z||1)*1.1);return true;}
    if(e.key==='['){setZoom((C.L.crop.z||1)/1.1);return true;}
    if(e.key==='Delete'||e.key==='Backspace')return true;
    return false;
  },
  cancel(){cancel();}
};

function begin(L){
  if(!L||L.type!=='image'){App.toast('Bir görsel katmanı seç');return;}
  if(L.locked){App.toast('Katman kilitli');return;}
  C.L=L;
  C.orig={crop:L.crop?Object.assign({},L.crop):null,x:L.x,y:L.y,w:L.w,h:L.h};
  if(!L.crop)L.crop={z:1,fx:.5,fy:.5};
  clamp();
  Editor.setMode(mode);
  App.setRange($('krZoom'),+(L.crop.z||1).toFixed(2));
  request();
}
function end(){
  C.L=null;C.drag=null;Editor.api.status('');
  Editor.setMode(null);
}
function apply(){
  const L=C.L;if(!L)return;
  Doc.commit();end();App.toast('Kadraj uygulandı');
}
function cancel(){
  const L=C.L;if(L&&C.orig){L.crop=C.orig.crop;L.x=C.orig.x;L.y=C.orig.y;L.w=C.orig.w;L.h=C.orig.h;}
  end();request();
}
/* kırpmayı kapat: görsel yeniden çerçeveyi doldurur (esneyerek) */
function off(L){
  L.crop=null;Doc.commit();Editor.buildProps();Editor.request();
}

window.Crop=Object.assign(C,{begin,apply,cancel,off,setZoom,center,setAspect,fitFrame,rect,
  init(){
    const z=$('krZoom');
    if(z){App.bindRange(z,v=>v.toFixed(2)+'×');z.addEventListener('input',()=>setZoom(+z.value));}
    const b=id=>$(id);
    if(b('krCenter'))b('krCenter').addEventListener('click',center);
    if(b('krFit'))b('krFit').addEventListener('click',fitFrame);
    if(b('krApply'))b('krApply').addEventListener('click',apply);
    if(b('krCancel'))b('krCancel').addEventListener('click',cancel);
    document.querySelectorAll('[data-krasp]').forEach(el=>el.addEventListener('click',()=>{
      const[a,b2]=el.dataset.krasp.split(':').map(Number);setAspect(a/b2);
    }));
  }
});
})();
