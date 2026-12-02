/* POSTER — çekirdek: yardımcılar, dosya yükleme, tema, başlatma */
(function(){
const $=id=>document.getElementById(id);
const MAX_IMPORT=2560; /* içe aktarılan görsellerin uzun kenar sınırı */
const App={
  $,
  toast(msg,ms){
    const t=$('toast');t.textContent=msg;t.classList.add('on');
    clearTimeout(this._tt);this._tt=setTimeout(()=>t.classList.remove('on'),ms||2200);
  },
  /* dosya seçici: Promise<HTMLImageElement[]> */
  pickImages(){
    return new Promise(res=>{
      const inp=$('fileIn');inp.value='';
      inp.onchange=()=>{
        const fs=[...(inp.files||[])];if(!fs.length)return;
        Promise.all(fs.map(f=>this.loadFile(f).catch(()=>null))).then(a=>{const ok=a.filter(Boolean);if(!ok.length)this.toast('Görsel açılamadı');res(ok);});
      };
      inp.click();
    });
  },
  loadFile(file){
    return new Promise((res,rej)=>{
      if(!file||!/^image\//.test(file.type)){rej();return;}
      const u=URL.createObjectURL(file),img=new Image();
      img.onload=()=>{img._name=(file.name||'Görsel').replace(/\.[a-z0-9]+$/i,'');res(img);};img.onerror=rej;img.src=u;
    });
  },
  loadURL(url){
    return new Promise((res,rej)=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>res(img);img.onerror=rej;img.src=url;});
  },
  /* görseli tuvale çevir (uzun kenar sınırlı) */
  toCanvas(img,max){
    max=max||MAX_IMPORT;
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,s=Math.min(1,max/Math.max(iw,ih));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(iw*s));c.height=Math.max(1,Math.round(ih*s));
    const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);
    c._name=img._name;return c;
  },
  /* örnek görsel: önce picsum, olmazsa üretilmiş sahne */
  sample(){
    const seed=Math.floor(Math.random()*1000);
    return this.loadURL(`https://picsum.photos/seed/poster${seed}/1600/1067`).then(i=>{i._name='Örnek';return i;}).catch(()=>this.synthScene());
  },
  synthScene(){
    const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');
    const g=x.createLinearGradient(0,0,0,800);g.addColorStop(0,'#2b5cff');g.addColorStop(.6,'#ff9a6b');g.addColorStop(1,'#ffd9a8');
    x.fillStyle=g;x.fillRect(0,0,1200,800);
    x.fillStyle='#fff2c4';x.beginPath();x.arc(820,330,90,0,7);x.fill();
    x.fillStyle='#24264a';x.beginPath();x.moveTo(0,560);for(let i=0;i<=12;i++)x.lineTo(i*100,520-Math.abs(Math.sin(i*1.7))*160);x.lineTo(1200,800);x.lineTo(0,800);x.fill();
    x.fillStyle='#14152b';x.fillRect(0,650,1200,150);
    x.fillStyle='#e94f37';x.beginPath();x.arc(300,600,48,0,7);x.fill();x.fillRect(262,600,76,120);
    c._name='Örnek';
    return Promise.resolve(c);
  },
  download(name,blob){
    const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);
  },
  stamp(prefix){return prefix+'-'+new Date().toISOString().slice(0,19).replace(/[-:T]/g,'');},
  /* ortak: aralık çıktıları */
  bindRange(el,fmt){
    const out=el.parentElement.querySelector('output');
    const upd=()=>{if(!out)return;out.textContent=(fmt||(v=>Math.round(v)))(parseFloat(el.value));const t=(el.value-el.min)/(el.max-el.min);out.style.left=`calc(${t*100}% + ${5-t*10}px)`;};
    el.addEventListener('input',upd);el.addEventListener('sync',upd);upd();return upd;
  },
  setRange(el,v){el.value=v;el.dispatchEvent(new Event('sync'));},
  init(){
    document.querySelectorAll('.themeBtn').forEach(b=>b.addEventListener('click',()=>{
      const r=document.documentElement,light=r.dataset.theme!=='light';r.dataset.theme=light?'light':'dark';
      document.querySelectorAll('.themeBtn').forEach(x=>x.textContent=light?'Koyu':'Açık');
      Editor.request();Pen.render&&Pen.render();
    }));
    Editor.init();
    Pen.init();
    CAS.init();
    BG.init();
    Crop.init();
    Motion.init();
    Editor.start();
    if(window.Shell)Shell.init();
  }
};
window.App=App;
})();
