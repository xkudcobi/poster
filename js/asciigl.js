/* POSTER — ASCII stüdyosunun canlı katmanı (ışık rayları, yıldız alanı, kubbe…).

   Motor dışarıdan alındı (sahibinin izniyle, 2026-12-08; söküm ve izin kaydı
   `tools/asc11/ANALIZ.md`). Kaynakta tek bir WebGL parça gölgelendiricisi ve
   yanında Canvas2D ile çizilen sahneler vardı; ikisi de buraya taşındı:

   - `lightning-rails` **WebGL** ile çiziliyor (parça gölgelendirici birebir
     alındı). WebGL yoksa aynı sahnenin Canvas2D karşılığı devreye giriyor —
     kaynakta da böyleydi.
   - Diğer sahnelerin hepsi **Canvas2D**.
   - Kaynakta yazılmış ama listeye hiç konmamış iki sahne daha vardı
     (perspektif ızgara, sütun dalgası); çalışıyorlar, listeye alındı.
     Toplam 9 tür.

   Katman ASCII çizimini **değiştirmiyor**, arkasına ya da üstüne biniyor:
   kaynakta "katman ASCII'nin parlaklığını beslesin" diye bir seçenek de var,
   o alınmadı — bizim ASCII motoru dışarıdan gelen bir paket, içine böyle bir
   besleme girmiyor.

   Dışarıya yalnız window.AsciiGL çıkıyor:
     AsciiGL.TYPES                      tür listesi [[kimlik, etiket], …]
     AsciiGL.defaults()                 varsayılan ayarlar
     AsciiGL.mount(canvas, getSettings) canlı katman (kendi rAF sayacıyla)
     AsciiGL.snapshot(w, h, ms, st, pt) tek kare — çıktıya birleştirmek için */
(function(){

/* ---------------- türler ---------------- */
const TYPES=[
  ['lightning-rails','Işık rayları'],
  ['atmospheric-folds','Atmosfer katları'],
  ['network-dome','Ağ kubbesi'],
  ['ambient-starfield','Yıldız alanı'],
  ['terrain-mesh','Arazi ağı'],
  ['topology-dots','Topoloji noktaları'],
  ['radial-burst','Işınsal patlama'],
  ['perspective-grid','Perspektif ızgara'],
  ['revenue-bars','Sütun dalgası']
];
const IDS=TYPES.map(t=>t[0]);
const DEF={
  glOn:false,
  glType:'lightning-rails',
  glPos:'behind',
  glOpacity:1,
  glIntensity:.45,
  glSpread:.25,
  glPulse:1,
  glMouse:1,
  glGrain:.02,
  glColor:'#99bbff'
};
const NOMOUSE=-1000;

function defaults(){return Object.assign({},DEF);}
function typeOf(v){const s=String(v||'').trim();return IDS.indexOf(s)>=0?s:'lightning-rails';}
const isCanvasType=t=>typeOf(t)!=='lightning-rails';

/* ---------------- sayı ve renk ---------------- */
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function lerpCh(a,b,t){return clamp(Math.round(a+(b-a)*t),0,255);}
function hexColor(v,fb){
  const fallback=fb||{r:153,g:187,b:255};
  if(typeof v!=='string')return fallback;
  const m=/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if(!m)return fallback;
  const hex=m[1].length===3?m[1].split('').map(c=>c+c).join(''):m[1];
  return {r:parseInt(hex.slice(0,2),16),g:parseInt(hex.slice(2,4),16),b:parseInt(hex.slice(4,6),16)};
}
const rgba=(c,a)=>'rgba('+c.r+', '+c.g+', '+c.b+', '+clamp(a,0,1)+')';
const mix=(a,b,t)=>({r:lerpCh(a.r,b.r,t),g:lerpCh(a.g,b.g,t),b:lerpCh(a.b,b.b,t)});
const scale=(c,f)=>({r:clamp(Math.round(c.r*f),0,255),g:clamp(Math.round(c.g*f),0,255),
  b:clamp(Math.round(c.b*f),0,255)});

/* Ayarlardan çizim değerleri: kaynaktaki sınırlar birebir korundu. */
function uniforms(st){
  const s=st||{};
  const tint=hexColor(s.glColor,{r:153,g:187,b:255});
  return {
    overlayType:typeOf(s.glType),
    opacity:clamp(Number(s.glOpacity??1)||0,0,1),
    intensity:clamp(Number(s.glIntensity??.45)||0,0,1),
    lineSpread:clamp(Number(s.glSpread??.25)||0,.1,.55),
    pulseSpeed:clamp(Number(s.glPulse??1)||0,.2,4),
    lightning:1,
    mouseInfluence:clamp(Number(s.glMouse??1)||0,0,2),
    grain:clamp(Number(s.glGrain??.02)||0,0,.12),
    tint:tint,
    tintR:clamp(tint.r/255,0,1),
    tintG:clamp(tint.g/255,0,1),
    tintB:clamp(tint.b/255,0,1)
  };
}

/* ---------------- WebGL: ışık rayları ----------------
   Gölgelendirici metni kaynaktan birebir; tek satırı değiştirilmedi. */
const VERT=[
'attribute vec2 aVertexPosition;',
'void main() {',
'  gl_Position = vec4(aVertexPosition, 0.0, 1.0);',
'}'].join('\n');

const FRAG=[
'#ifdef GL_FRAGMENT_PRECISION_HIGH',
'precision highp float;',
'#else',
'precision mediump float;',
'#endif',
'uniform vec2 u_resolution;',
'uniform float u_time;',
'uniform vec2 u_mouse;',
'uniform float u_mouseActive;',
'uniform float u_lineSpread;',
'uniform float u_intensity;',
'uniform float u_lightning;',
'uniform float u_pulse;',
'uniform float u_mouseInfluence;',
'uniform float u_grain;',
'uniform vec3 u_tint;',
'',
'float hash(float n) {',
'  return fract(sin(n) * 753.5453123);',
'}',
'',
'float noise(float x) {',
'  float i = floor(x);',
'  float f = fract(x);',
'  f = f * f * (3.0 - 2.0 * f);',
'  return mix(hash(i), hash(i + 1.0), f);',
'}',
'',
'float lightning(vec2 uv, vec2 a, vec2 b, float t) {',
'  vec2 ab = b - a;',
'  float len = length(ab);',
'  if (len < 0.01) return 0.0;',
'',
'  vec2 dir = ab / len;',
'  vec2 pa = uv - a;',
'  float h = clamp(dot(pa, dir) / len, 0.0, 1.0);',
'  float dist = length(pa - dir * (h * len));',
'  float env = sin(h * 3.14159265);',
'',
'  float offset = (noise(h * 15.0 - t * 20.0) - 0.5) * 0.1 * env;',
'  offset += (noise(h * 40.0 + t * 30.0) - 0.5) * 0.03 * env;',
'  float d = abs(dist + offset);',
'',
'  return (0.0003 / (d + 0.0003) + 0.00002 / (d * d + 0.00002)) * env;',
'}',
'',
'float pulseBand(float distanceToRail, float y, float t, float speed, float offset, float strength) {',
'  float pulseY = fract(t * speed + offset) * 4.0 - 2.0;',
'  return smoothstep(0.4, 0.0, abs(y - pulseY)) * strength / (distanceToRail + 0.002);',
'}',
'',
'float wave(float y, float t, float offset, float amplitude) {',
'  return sin(y * 10.0 + t * 2.0 + offset) * amplitude;',
'}',
'',
'void main() {',
'  vec2 safeResolution = max(u_resolution.xy, vec2(1.0));',
'  vec2 uv = gl_FragCoord.xy / safeResolution;',
'  uv = uv * 2.0 - 1.0;',
'  uv.x *= safeResolution.x / safeResolution.y;',
'',
'  vec2 mouseUV = u_mouse / safeResolution;',
'  mouseUV = mouseUV * 2.0 - 1.0;',
'  mouseUV.x *= safeResolution.x / safeResolution.y;',
'',
'  float spreadMix = clamp((u_lineSpread - 0.1) / 0.45, 0.0, 1.0);',
'  float spread = mix(0.12, 0.2, spreadMix);',
'  float pulseSpeed = max(0.1, u_pulse);',
'  float intensity = clamp(u_intensity, 0.0, 1.0);',
'  float lightningAmount = clamp(u_lightning, 0.0, 1.8);',
'  float mouseInfluence = clamp(u_mouseInfluence, 0.0, 2.0);',
'  float grainAmount = clamp(u_grain, 0.0, 0.12);',
'  float t = u_time * 0.5;',
'  float outerOffset = spread + mix(0.016, 0.028, spreadMix);',
'  float waveAmplitude = (0.004 + lightningAmount * 0.0015) * (0.85 + spreadMix * 0.25);',
'',
'  float d1 = abs(uv.x - (-spread));',
'  float d2 = abs(uv.x - 0.0);',
'  float d3 = abs(uv.x - spread);',
'',
'  float baseIntensity = mix(0.003, 0.0065, intensity);',
'  float glow = baseIntensity / (d1 + 0.002);',
'  glow += baseIntensity / (d2 + 0.002);',
'  glow += baseIntensity / (d3 + 0.002);',
'',
'  glow += pulseBand(d1, uv.y, t, 0.2 * pulseSpeed, 0.0, 0.018 + intensity * 0.016) * 1.2;',
'  glow += pulseBand(d2, uv.y, t, 0.25 * pulseSpeed, 0.3, 0.018 + intensity * 0.016) * 1.2;',
'  glow += pulseBand(d3, uv.y, t, 0.15 * pulseSpeed, 0.7, 0.018 + intensity * 0.016) * 1.2;',
'',
'  float wD1a = abs(uv.x - (-outerOffset + wave(uv.y, t, 0.0, waveAmplitude)));',
'  float wD1b = abs(uv.x - (-(spread - 0.02) + wave(uv.y, t, 1.0, waveAmplitude)));',
'  float wD2a = abs(uv.x - (-0.02 + wave(uv.y, t, 2.0, waveAmplitude)));',
'  float wD2b = abs(uv.x - ( 0.02 + wave(uv.y, t, 3.0, waveAmplitude)));',
'  float wD3a = abs(uv.x - ((spread - 0.02) + wave(uv.y, t, 4.0, waveAmplitude)));',
'  float wD3b = abs(uv.x - (outerOffset + wave(uv.y, t, 5.0, waveAmplitude)));',
'',
'  float wavePulseStrength = (0.003 + intensity * 0.005) * (0.35 + lightningAmount * 0.2);',
'  glow += pulseBand(wD1a, uv.y, t, 0.3 * pulseSpeed, 0.1, wavePulseStrength);',
'  glow += pulseBand(wD1b, uv.y, t, 0.22 * pulseSpeed, 0.6, wavePulseStrength);',
'  glow += pulseBand(wD2a, uv.y, t, 0.28 * pulseSpeed, 0.2, wavePulseStrength);',
'  glow += pulseBand(wD2b, uv.y, t, 0.32 * pulseSpeed, 0.8, wavePulseStrength);',
'  glow += pulseBand(wD3a, uv.y, t, 0.35 * pulseSpeed, 0.4, wavePulseStrength);',
'  glow += pulseBand(wD3b, uv.y, t, 0.25 * pulseSpeed, 0.9, wavePulseStrength);',
'',
'  vec2 p1 = vec2(-spread, mouseUV.y);',
'  vec2 p2 = vec2(0.0, mouseUV.y);',
'  vec2 p3 = vec2(spread, mouseUV.y);',
'',
'  float flickerGate = step(0.15, noise(t * (40.0 + pulseSpeed * 12.0)));',
'  float flicker = flickerGate * (noise(t * (100.0 + pulseSpeed * 20.0)) * 0.7 + 0.3);',
'  float mouseActivation = clamp(u_mouseActive, 0.0, 1.0) * mouseInfluence;',
'  float mouseRadius = mix(1.4, 2.7, clamp(mouseInfluence * 0.5, 0.0, 1.0));',
'',
'  glow += lightning(uv, p1, mouseUV, t) * smoothstep(mouseRadius, 0.0, length(mouseUV - p1)) * mouseActivation * flicker * lightningAmount;',
'  glow += lightning(uv, p2, mouseUV, t + 10.0) * smoothstep(mouseRadius, 0.0, length(mouseUV - p2)) * mouseActivation * flicker * lightningAmount;',
'  glow += lightning(uv, p3, mouseUV, t + 20.0) * smoothstep(mouseRadius, 0.0, length(mouseUV - p3)) * mouseActivation * flicker * lightningAmount;',
'',
'  float distToCenter = length(uv);',
'  glow += (0.014 + intensity * 0.03) / (distToCenter + 0.02);',
'',
'  vec3 tintColor = max(u_tint, vec3(0.06));',
'  vec3 railColor = mix(tintColor * 0.55, tintColor * 1.15, 0.72);',
'  vec3 highlightColor = mix(tintColor, vec3(1.0), 0.2 + intensity * 0.18);',
'  float shimmer = 0.8 + 0.2 * sin(t * (1.5 + pulseSpeed * 0.15) - distToCenter * 5.0);',
'  float falloff = 1.0 - smoothstep(0.3, 2.2, distToCenter);',
'',
'  vec3 finalColor = railColor * glow * shimmer;',
'  finalColor += highlightColor * pow(max(glow, 0.0), 1.28) * (0.05 + lightningAmount * 0.02);',
'  finalColor *= falloff;',
'  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
'  finalColor += (n - 0.5) * grainAmount * 0.32;',
'  finalColor = max(finalColor, vec3(0.0));',
'',
'  float luminance = dot(finalColor, vec3(0.2126, 0.7152, 0.0722));',
'  float alpha = clamp(luminance * (1.2 + intensity * 1.4), 0.0, 0.98);',
'  gl_FragColor = vec4(finalColor, alpha);',
'}'].join('\n');

function shader(gl,type,src){
  const sh=gl.createShader(type);
  if(!sh)return null;
  gl.shaderSource(sh,src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){gl.deleteShader(sh);return null;}
  return sh;
}
function program(gl){
  const vs=shader(gl,gl.VERTEX_SHADER,VERT),fs=shader(gl,gl.FRAGMENT_SHADER,FRAG);
  if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);return null;}
  const p=gl.createProgram();
  if(!p){gl.deleteShader(vs);gl.deleteShader(fs);return null;}
  gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){gl.deleteProgram(p);return null;}
  return p;
}
/* Tek dörtgen + uniform yerleri: bir kez kurulur, her karede yeniden değil. */
function glResources(gl){
  if(!gl)return null;
  const p=program(gl);
  if(!p)return null;
  const loc=gl.getAttribLocation(p,'aVertexPosition');
  if(loc<0){gl.deleteProgram(p);return null;}
  const buf=gl.createBuffer();
  if(!buf){gl.deleteProgram(p);return null;}
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([1,1,-1,1,1,-1,-1,-1]),gl.STATIC_DRAW);
  const u=n=>gl.getUniformLocation(p,n);
  return {program:p,loc:loc,buf:buf,u:{
    resolution:u('u_resolution'),time:u('u_time'),mouse:u('u_mouse'),
    mouseActive:u('u_mouseActive'),lineSpread:u('u_lineSpread'),intensity:u('u_intensity'),
    lightning:u('u_lightning'),pulse:u('u_pulse'),mouseInfluence:u('u_mouseInfluence'),
    grain:u('u_grain'),tint:u('u_tint')}};
}
function glDispose(gl,r){
  if(!gl||!r)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.useProgram(null);
  if(r.buf)gl.deleteBuffer(r.buf);
  if(r.program)gl.deleteProgram(r.program);
}
function glFrame(gl,r,w,h,ms,mouse,uv){
  if(!gl||!r||w<=0||h<=0)return;
  gl.viewport(0,0,w,h);
  gl.clearColor(0,0,0,0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(r.program);
  gl.bindBuffer(gl.ARRAY_BUFFER,r.buf);
  gl.enableVertexAttribArray(r.loc);
  gl.vertexAttribPointer(r.loc,2,gl.FLOAT,false,0,0);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform2f(r.u.resolution,w,h);
  gl.uniform1f(r.u.time,Math.max(0,ms)*.001);
  /* gölgelendirici alt-sol başlangıçlı: fare y'si ters çevrilir */
  gl.uniform2f(r.u.mouse,mouse&&mouse.x!=null?mouse.x:NOMOUSE,
    h-(mouse&&mouse.y!=null?mouse.y:NOMOUSE));
  gl.uniform1f(r.u.mouseActive,clamp(mouse&&mouse.active||0,0,1));
  gl.uniform1f(r.u.lineSpread,uv.lineSpread);
  gl.uniform1f(r.u.intensity,uv.intensity);
  gl.uniform1f(r.u.lightning,uv.lightning);
  gl.uniform1f(r.u.pulse,uv.pulseSpeed);
  gl.uniform1f(r.u.mouseInfluence,uv.mouseInfluence);
  gl.uniform1f(r.u.grain,uv.grain);
  gl.uniform3f(r.u.tint,uv.tintR,uv.tintG,uv.tintB);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}

/* ---------------- Canvas2D sahneleri ---------------- */
/* İmleci yumuşatarak izle: sahneler fareye ani değil, süzülerek tepki verir. */
function pointerEase(state,mouse,w,h,amount){
  if(!state)return;
  const has=mouse&&isFinite(mouse.x)&&isFinite(mouse.y)&&mouse.x>NOMOUSE*.5&&mouse.y>NOMOUSE*.5;
  const nx=has?(mouse.x/Math.max(w,1)-.5)*2:0;
  const ny=has?(mouse.y/Math.max(h,1)-.5)*2:0;
  const a=clamp(Number(amount)||.04,.01,.2);
  state.pointerX+=(nx-state.pointerX)*a;
  state.pointerY+=(ny-state.pointerY)*a;
}
function glow(ctx,x,y,radius,color,alpha,vScale){
  const sy=Math.max(.2,Number(vScale)||1);
  ctx.save();
  ctx.translate(x,y);ctx.scale(1,sy);
  const g=ctx.createRadialGradient(0,0,0,0,0,radius);
  g.addColorStop(0,rgba(color,alpha));
  g.addColorStop(.45,rgba(scale(color,.78),alpha*.42));
  g.addColorStop(1,'rgba(0, 0, 0, 0)');
  ctx.fillStyle=g;
  ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
/* Tanecik: kaynakta `Math.sin` tabanlı sahte rastgele — tohum zamandan
   geliyor, yani aynı zaman aynı deseni veriyor. Birebir testte işimizi
   kolaylaştıran bu: Math.random yok. */
function grain(ctx,w,h,sec,amount,color){
  if(amount<=.002)return;
  const count=Math.round(24+amount*220);
  ctx.save();
  ctx.globalCompositeOperation='overlay';
  ctx.fillStyle=rgba(color,.018+amount*.08);
  for(let i=0;i<count;i++){
    const seed=i*12.713+sec*2.3;
    const gx=((Math.sin(seed)*43758.5453)%1+1)%1;
    const gy=((Math.sin(seed*1.67)*24634.6345)%1+1)%1;
    ctx.fillRect(Math.floor(gx*w),Math.floor(gy*h),1,1);
  }
  ctx.restore();
}
/* Sahnelerin kendi durumu (yıldızlar, boylamlar, ışınlar…). */
function sceneState(type){
  const t=typeOf(type);
  if(t==='network-dome')return {pointerX:0,pointerY:0,
    lines:Array.from({length:72},(_,i)=>({offset:i/72,speed:.35+Math.random()*.65,
      particles:[Math.random(),Math.random(),Math.random()]}))};
  if(t==='ambient-starfield')return {pointerX:0,pointerY:0,
    stars:Array.from({length:520},()=>({x:(Math.random()-.5)*2,y:(Math.random()-.5)*2,
      z:Math.random(),twinkle:Math.random()*Math.PI*2,speed:.45+Math.random()*.8,
      size:.6+Math.random()*1.25}))};
  if(t==='radial-burst')return {pointerX:0,pointerY:0,
    lines:Array.from({length:240},()=>({angle:Math.random()*Math.PI*2,
      speed:.00022+Math.random()*.0005,lengthOffset:Math.random(),
      colorOffset:Math.random(),widthOffset:Math.random(),alphaOffset:Math.random()}))};
  /* Aşağıdaki iki sahne kaynakta listeye konmamıştı: durumlarını kendimiz
     kuruyoruz (kaynakta kurulduğu yer yoktu, dizi boş kalıyordu). */
  if(t==='perspective-grid')return {pointerX:0,pointerY:0,
    particles:Array.from({length:90},()=>({x:(Math.random()-.5)*2,y:Math.random(),
      size:.6+Math.random()*1.5}))};
  if(t==='revenue-bars')return {pointerX:0,pointerY:0,
    detail:Array.from({length:64},()=>(Math.random()-.5)*1.2)};
  return {pointerX:0,pointerY:0};
}

function railsCanvas(ctx,w,h,ms,uv,mouse,st){
  const sec=Math.max(0,ms)*.001*(.75+uv.pulseSpeed*.55);
  const s=st||{pointerX:0,pointerY:0};
  pointerEase(s,mouse,w,h,.05);
  const primary=mix(uv.tint,{r:255,g:255,b:255},.14);
  const accent=mix(uv.tint,{r:255,g:210,b:255},.18);
  const spread=.14+uv.lineSpread*.22;
  const rails=[w*(.5-spread),w*.5,w*(.5+spread)];
  const cx=w*.5+s.pointerX*w*.04*uv.mouseInfluence;
  const cy=h*.5+s.pointerY*h*.03*uv.mouseInfluence;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  glow(ctx,cx,cy,Math.max(w,h)*.32,uv.tint,.05+uv.intensity*.06,1);
  for(let i=0;i<rails.length;i++){
    const rx=rails[i];
    const g=ctx.createLinearGradient(rx,0,rx,h);
    g.addColorStop(0,rgba(primary,0));
    g.addColorStop(.15,rgba(primary,.12+uv.intensity*.12));
    g.addColorStop(.85,rgba(primary,.14+uv.intensity*.14));
    g.addColorStop(1,rgba(primary,0));
    ctx.strokeStyle=g;
    ctx.lineWidth=1.1+uv.intensity*1.4;
    ctx.beginPath();ctx.moveTo(rx,0);ctx.lineTo(rx,h);ctx.stroke();
    for(let k=0;k<2;k++){
      const off=i*.33+k*.47;
      const py=(((sec*(.18+uv.pulseSpeed*.12)+off)%1)*1.2-.1)*h;
      glow(ctx,rx+Math.sin(sec*2.2+off*7)*w*.01,py,14+uv.intensity*20,accent,
        .12+uv.intensity*.12,1.35);
    }
    if(mouse&&isFinite(mouse.x)&&isFinite(mouse.y)&&mouse.x>NOMOUSE*.5){
      const anchorY=clamp(mouse.y,0,h),seg=11;
      ctx.strokeStyle=rgba(accent,.08+uv.intensity*.14);
      ctx.lineWidth=1+uv.intensity*.9;
      ctx.beginPath();ctx.moveTo(rx,anchorY);
      for(let j=1;j<=seg;j++){
        const p=j/seg;
        const px=rx+(mouse.x-rx)*p;
        const wv=Math.sin(p*Math.PI*4+sec*8+i)*h*.012;
        ctx.lineTo(px,anchorY+(mouse.y-anchorY)*p+wv);
      }
      ctx.stroke();
    }
  }
  grain(ctx,w,h,sec,uv.grain,accent);
  ctx.restore();
}

function foldsCanvas(ctx,w,h,ms,uv){
  const time=Math.max(0,ms)*.001*.09*uv.pulseSpeed;
  const folds=28;
  const fw=(w/folds)*(2.4+uv.lineSpread*1.8);
  const drift=w*(.03+uv.lineSpread*.03);
  const midC=mix({r:14,g:60,b:120},uv.tint,.58);
  const cyanC=mix({r:0,g:160,b:240},uv.tint,.68);
  const hiC=mix({r:180,g:240,b:255},uv.tint,.42);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  for(let i=0;i<folds;i++){
    const nx=i/Math.max(folds-1,1);
    const x=nx*w+Math.sin(time*2+i)*drift;
    const base=Math.sin(nx*Math.PI)*.6+.4;
    const wavy=(Math.sin(time*3+i*.4)+1)*.5;
    const amt=base*wavy*(.62+uv.intensity*.9);
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,rgba(midC,0));
    g.addColorStop(.4,rgba(midC,amt*.18));
    g.addColorStop(.72,rgba(cyanC,amt*.3));
    g.addColorStop(1,rgba(hiC,amt*.52));
    ctx.fillStyle=g;
    ctx.fillRect(x-fw*.5,0,fw,h);
  }
  glow(ctx,w*.78,h,h*.58,cyanC,.08+uv.intensity*.08,.85);
  ctx.restore();
}

function domeCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001;
  const s=st||{pointerX:0,pointerY:0,lines:[]};
  pointerEase(s,mouse,w,h,.05);
  const cx=w*.5+s.pointerX*w*.03*uv.mouseInfluence;
  const cy=h*(1.02+s.pointerY*.02*uv.mouseInfluence);
  const radius=Math.max(w,h)*(.62+uv.lineSpread*.2);
  const lineC=mix({r:16,g:185,b:129},uv.tint,.42);
  const partC=mix({r:52,g:211,b:153},uv.tint,.36);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  glow(ctx,cx,cy,radius*.7,lineC,.08+uv.intensity*.08,.75);
  const lines=s.lines||[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const lon=line.offset*Math.PI*2+time*(.18+line.speed*.12)*uv.pulseSpeed;
    ctx.beginPath();
    let started=false;
    for(let k=0;k<=42;k++){
      const lat=(k/42)*(Math.PI/2.15);
      const x=Math.sin(lat)*Math.cos(lon),y=Math.cos(lat),z=Math.sin(lat)*Math.sin(lon);
      if(z<-.62)continue;
      const sc=.55+z*.45;
      const sx=cx+x*radius*sc,sy=cy-y*radius*sc*.72;
      if(!started){ctx.moveTo(sx,sy);started=true;}else ctx.lineTo(sx,sy);
    }
    ctx.strokeStyle=rgba(lineC,.05+uv.intensity*.14);
    ctx.lineWidth=.6+(i%5===0?.6:0);
    ctx.stroke();
    for(let p=0;p<line.particles.length;p++){
      const pt=(line.particles[p]+time*(.18+uv.pulseSpeed*.08))%1;
      const lat=pt*(Math.PI/2.15);
      const x=Math.sin(lat)*Math.cos(lon),y=Math.cos(lat),z=Math.sin(lat)*Math.sin(lon);
      if(z<-.3)continue;
      const sc=.55+z*.45;
      ctx.fillStyle=rgba(partC,.12+uv.intensity*.24);
      ctx.beginPath();
      ctx.arc(cx+x*radius*sc,cy-y*radius*sc*.72,.9+sc*1.4,0,Math.PI*2);
      ctx.fill();
    }
  }
  grain(ctx,w,h,time,uv.grain,partC);
  ctx.restore();
}

function starfieldCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001;
  const s=st||{pointerX:0,pointerY:0,stars:[]};
  pointerEase(s,mouse,w,h,.04);
  const starC=mix({r:96,g:255,b:180},uv.tint,.72);
  const warmC=mix({r:245,g:180,b:90},uv.tint,.32);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  glow(ctx,w*.5+s.pointerX*w*.05,h*.08,Math.max(w,h)*.34,starC,.05+uv.intensity*.06,.62);
  glow(ctx,w*.9,h*.9,Math.max(w,h)*.26,warmC,.04+uv.intensity*.05,.9);
  const stars=s.stars||[];
  const count=Math.min(stars.length,Math.round(260+uv.lineSpread*260));
  for(let i=0;i<count;i++){
    const star=stars[i];
    const depth=(((star.z-time*(.08+uv.pulseSpeed*.06)*star.speed)%1)+1)%1;
    const d=Math.max(depth,.035);
    const x=w*.5+((star.x+s.pointerX*.24*uv.mouseInfluence)/(d*2))*w*.18;
    const y=h*.5+((star.y+s.pointerY*.18*uv.mouseInfluence)/(d*2))*h*.18;
    if(x<-8||x>w+8||y<-8||y>h+8)continue;
    const tw=.78+(Math.sin(time*2.2+star.twinkle)+1)*.11;
    const alpha=clamp((1-d)*(.16+uv.intensity*.42)*tw,.04,.86);
    const radius=clamp((1-d)*(.65+uv.lineSpread)*star.size+.15,.35,2.6);
    if(radius>1.05){
      ctx.fillStyle=rgba(starC,alpha*.18);
      ctx.beginPath();ctx.arc(x,y,radius*2.2,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle=rgba(starC,alpha);
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
  }
  grain(ctx,w,h,time,uv.grain,starC);
  ctx.restore();
}

function terrainCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001*.9*uv.pulseSpeed;
  const s=st||{pointerX:0,pointerY:0};
  pointerEase(s,mouse,w,h,.04);
  const lineCount=Math.round(24+uv.lineSpread*16);
  const points=Math.round(36+uv.lineSpread*22);
  const meshC=mix({r:168,g:162,b:158},uv.tint,.48);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.translate(0,-h*.08+s.pointerY*h*.03*uv.mouseInfluence);
  ctx.strokeStyle=rgba(meshC,.1+uv.intensity*.16);
  ctx.lineWidth=.7+uv.intensity*.4;
  for(let li=0;li<=lineCount;li++){
    ctx.beginPath();
    for(let pi=0;pi<=points;pi++){
      const x=(pi/points)*w;
      const yBase=h*.18+(li/Math.max(lineCount,1))*h*.92;
      const w1=Math.sin(x*.003+time+li*.11+s.pointerX*.8)*(22+uv.intensity*22);
      const w2=Math.sin(x*.007-time*.8)*(10+uv.intensity*12);
      const w3=Math.cos(li*.18+time*1.1+s.pointerY*.7)*(10+uv.intensity*8);
      const shift=((li/Math.max(lineCount,1))-.5)*s.pointerX*w*.07*uv.mouseInfluence;
      const y=yBase+w1+w2+w3;
      if(pi===0)ctx.moveTo(x+shift,y);else ctx.lineTo(x+shift,y);
    }
    ctx.stroke();
  }
  grain(ctx,w,h,time,uv.grain,meshC);
  ctx.restore();
}

function topologyCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001*(.95+uv.pulseSpeed*.45);
  const s=st||{pointerX:0,pointerY:0};
  pointerEase(s,mouse,w,h,.04);
  const step=Math.max(10,Math.round(22-uv.lineSpread*10));
  const dotC=mix({r:96,g:165,b:250},uv.tint,.72);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  for(let x=0;x<=w;x+=step){
    for(let y=0;y<=h;y+=step){
      const wx=Math.sin(x*.01+time+s.pointerX*.9)*(18+uv.intensity*26);
      const wy=Math.cos(y*.01+time*.7+s.pointerY*.8)*(16+uv.intensity*22);
      const target=h*.5+wx+wy;
      const dist=Math.abs(y-target);
      const radius=Math.max(.4,2.6-dist*(.011+uv.lineSpread*.004));
      const alpha=Math.max(.04,.8-dist*(.0038-uv.lineSpread*.0005));
      if(alpha<=.04&&radius<=.5)continue;
      ctx.fillStyle=rgba(dotC,alpha);
      ctx.beginPath();
      ctx.arc(x+s.pointerX*7*uv.mouseInfluence,y+s.pointerY*6*uv.mouseInfluence,
        radius,0,Math.PI*2);
      ctx.fill();
    }
  }
  grain(ctx,w,h,time,uv.grain,dotC);
  ctx.restore();
}

function burstCanvas(ctx,w,h,ms,uv,mouse,st){
  const elapsed=Math.max(0,ms),sec=elapsed*.001;
  const s=st||{pointerX:0,pointerY:0,lines:[]};
  if(!s.lines)s.lines=[];
  pointerEase(s,mouse,w,h,.05);
  const count=Math.round(170+uv.lineSpread*150);
  while(s.lines.length<count){
    s.lines.push({angle:Math.random()*Math.PI*2,speed:.00022+Math.random()*.0005,
      lengthOffset:Math.random(),colorOffset:Math.random(),
      widthOffset:Math.random(),alphaOffset:Math.random()});
  }
  const cx=w*.5+s.pointerX*w*.06*uv.mouseInfluence;
  const cy=h*.5+s.pointerY*h*.045*uv.mouseInfluence;
  const maxR=Math.max(w,h)*(.55+uv.intensity*.32);
  const innerR=Math.max(18,Math.min(w,h)*(.09+(1-uv.lineSpread)*.05));
  const primary=mix({r:59,g:130,b:246},uv.tint,.45);
  const accent=mix({r:139,g:92,b:246},uv.tint,.35);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  glow(ctx,cx,cy,maxR*.42,uv.tint,.08+uv.intensity*.08,1);
  for(let i=0;i<count;i++){
    const line=s.lines[i];
    line.angle+=line.speed*(.75+uv.pulseSpeed*.55);
    const a=line.angle+s.pointerX*.08*uv.mouseInfluence;
    const pulse=Math.sin(elapsed*.0021+line.lengthOffset*Math.PI*2)*.2+.82;
    const len=maxR*(.62+pulse*(.24+uv.intensity*.22));
    const sx=cx+Math.cos(a)*innerR,sy=cy+Math.sin(a)*innerR;
    const ex=cx+Math.cos(a)*len,ey=cy+Math.sin(a)*len;
    const c=line.colorOffset>.5?primary:accent;
    const base=.08+uv.intensity*.22+line.alphaOffset*.12;
    const op=base*(.75+Math.sin(elapsed*.0012+line.alphaOffset*Math.PI*2)*.25);
    const g=ctx.createLinearGradient(sx,sy,ex,ey);
    g.addColorStop(0,rgba(c,0));
    g.addColorStop(.18,rgba(c,op));
    g.addColorStop(.82,rgba(c,op*.52));
    g.addColorStop(1,rgba(c,0));
    ctx.strokeStyle=g;
    ctx.lineWidth=1+line.widthOffset*(1.2+uv.intensity*1.1);
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey);ctx.stroke();
  }
  grain(ctx,w,h,sec,uv.grain,accent);
  ctx.restore();
}

/* Kaynakta yazılmış ama listeye konmamış sahne: ufka giden ızgara. */
function gridCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001;
  const s=st||{pointerX:0,pointerY:0,particles:[]};
  pointerEase(s,mouse,w,h,.04);
  const horizon=h*(.36+s.pointerY*.04*uv.mouseInfluence);
  const cx=w*.5+s.pointerX*w*.08*uv.mouseInfluence;
  const color=mix({r:255,g:255,b:255},uv.tint,.65);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ctx.strokeStyle=rgba(color,.11+uv.intensity*.12);
  ctx.lineWidth=1;
  const vCount=Math.round(10+uv.lineSpread*18);
  for(let i=0;i<=vCount;i++){
    const t=i/Math.max(vCount,1);
    ctx.beginPath();
    ctx.moveTo(t*w,h);
    ctx.lineTo(cx+(t-.5)*w*.08,horizon);
    ctx.stroke();
  }
  const dCount=Math.round(10+uv.lineSpread*16);
  for(let i=0;i<dCount;i++){
    const p=(i+((time*(.6+uv.pulseSpeed*.8))%1))/Math.max(dCount,1);
    const y=horizon+p*p*(h-horizon);
    const inset=w*.5*(1-Math.pow(p,.72));
    ctx.beginPath();ctx.moveTo(cx-inset,y);ctx.lineTo(cx+inset,y);ctx.stroke();
  }
  const parts=s.particles||[];
  for(let i=0;i<parts.length;i++){
    const pt=parts[i];
    const px=w*(.5+pt.x*(.42+uv.lineSpread*.2))+s.pointerX*w*.04;
    const py=horizon+((pt.y+time*(.1+uv.pulseSpeed*.05)*pt.size)%1)*(h-horizon);
    ctx.fillStyle=rgba(color,.08+uv.intensity*.14);
    ctx.beginPath();ctx.arc(px,py,pt.size,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

/* İkinci saklı sahne: ortadan yükselen sütunlar ve yansımaları. */
function barsCanvas(ctx,w,h,ms,uv,mouse,st){
  const time=Math.max(0,ms)*.001*(1.15+uv.pulseSpeed*.35);
  const s=st||{pointerX:0,pointerY:0,detail:[0]};
  const detail=(s.detail&&s.detail.length)?s.detail:[0];
  pointerEase(s,mouse,w,h,.04);
  const count=Math.round(44+uv.lineSpread*60);
  const bw=w/Math.max(count,1);
  const barC=mix({r:17,g:17,b:17},uv.tint,.54);
  const reflC=mix({r:204,g:204,b:204},uv.tint,.32);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.globalCompositeOperation='screen';
  for(let i=0;i<count;i++){
    const x=i*bw;
    const center=(i/Math.max(count-1,1))*2-1;
    const env=Math.max(0,1-Math.abs(center)*1.25);
    const n1=Math.sin(i*.22+time*1.8)*Math.cos(i*.11+time*.8);
    const n2=Math.sin(i*.45-time*1.35)*.5;
    const n3=detail[i%detail.length];
    const sc=Math.max(.08,Math.abs(n1+n2+n3)*(.22+uv.intensity*.42)*env);
    const bh=sc*h*.6;
    const skew=s.pointerX*uv.mouseInfluence*w*.03;
    const shift=-s.pointerY*uv.mouseInfluence*h*.03;
    ctx.fillStyle=rgba(barC,.7+uv.intensity*.2);
    ctx.fillRect(x+skew,h*.5-bh+shift,Math.max(1,bw*.62),bh);
    ctx.fillStyle=rgba(reflC,.09+uv.intensity*.12);
    ctx.fillRect(x+skew,h*.5+4+shift,Math.max(1,bw*.62),bh*.58);
  }
  grain(ctx,w,h,time,uv.grain,reflC);
  ctx.restore();
}

function canvasFrame(ctx,w,h,ms,uv,mouse,st){
  switch(typeOf(uv&&uv.overlayType)){
    case 'atmospheric-folds':foldsCanvas(ctx,w,h,ms,uv);return;
    case 'network-dome':domeCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'ambient-starfield':starfieldCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'terrain-mesh':terrainCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'topology-dots':topologyCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'radial-burst':burstCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'perspective-grid':gridCanvas(ctx,w,h,ms,uv,mouse,st);return;
    case 'revenue-bars':barsCanvas(ctx,w,h,ms,uv,mouse,st);return;
    default:railsCanvas(ctx,w,h,ms,uv,mouse,st);
  }
}

/* ---------------- canlı katman ----------------
   mount(canvas, getSettings): tuvali kendi ölçüsünde boyar, rAF sayacını
   kendisi tutar. Katman kapalıyken **sayaç durur** — ASCII stüdyonun
   gezinme etkisinde öğrendiğimiz ders: açık kalan bir rAF makineyi yorar. */
function mount(canvas,getSettings,opts){
  const o=opts||{};
  let gl=null,res=null,ctx2=null,mode='',glCv=null,glTried=false;
  let raf=0,running=false,destroyed=false;
  let start=performance.now(),state=null,stateType='';
  const mouse={x:NOMOUSE,y:NOMOUSE,active:0};
  const target=o.pointerTarget||canvas;

  function settings(){return getSettings&&getSettings()||DEF;}
  function size(){
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const r=canvas.getBoundingClientRect();
    const w=Math.max(1,Math.round((r.width||canvas.width||300)*dpr));
    const h=Math.max(1,Math.round((r.height||canvas.height||200)*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    return [w,h,dpr];
  }
  /* ÖLÇÜLDÜ (2026-12-08): görünen tuval HER ZAMAN 2D.
     Bir tuvalden hem 'webgl' hem '2d' bağlamı alınamaz — ilk alınan bağlam
     kalıcıdır, ikincisi `null` döner. İlk denemede görünen tuvale ışık
     rayları için WebGL bağlamı almıştık; sonra 2D sahnelere geçince
     `getContext('2d')` null döndü ve **dokuz sahnenin hepsi boş çıktı**
     (test: lit=0). Üstelik WebGL yüzeyinin pikselini okumak da ayrı bir
     tuzak (bkz. ILERLEME: WebGL yüzeyi okuma).
     Çözüm: WebGL sahnesi GİZLİ bir tuvalde çiziliyor, karesi görünen 2D
     tuvale `drawImage` ile basılıyor. Böylece hem tür değişimi serbest,
     hem görünen yüzey okunabilir. */
  function ensure(type){
    if(!ctx2){
      ctx2=canvas.getContext('2d');
      if(!ctx2)return false;
    }
    if(!isCanvasType(type)){
      if(gl===null&&!glTried){
        glTried=true;
        glCv=document.createElement('canvas');
        const tryGl=glCv.getContext('webgl',{alpha:true,premultipliedAlpha:true,
          antialias:true,preserveDrawingBuffer:true})
          ||glCv.getContext('experimental-webgl',{alpha:true,preserveDrawingBuffer:true});
        if(tryGl){
          const r=glResources(tryGl);
          if(r){gl=tryGl;res=r;}
        }
        if(!gl)glCv=null;   /* WebGL yok: 2D karşılığına düşer (kaynakta da böyle) */
      }
      mode=gl?'gl':'2d';
    }else mode='2d';
    return true;
  }
  function scene(type){
    if(stateType!==type){state=sceneState(type);stateType=type;}
    return state;
  }
  function paintOnce(){
    const st=settings();
    const uv=uniforms(st);
    const type=uv.overlayType;
    if(!ensure(type))return;
    const wh=size(),ms=performance.now()-start;
    if(mode==='gl'&&!isCanvasType(type)){
      if(glCv.width!==wh[0])glCv.width=wh[0];
      if(glCv.height!==wh[1])glCv.height=wh[1];
      glFrame(gl,res,wh[0],wh[1],ms,mouse,uv);
      ctx2.clearRect(0,0,wh[0],wh[1]);
      ctx2.drawImage(glCv,0,0);
    }else{
      /* 2D yolunda ölçek yok: sahneler piksel ölçüsünde çiziyor */
      canvasFrame(ctx2,wh[0],wh[1],ms,uv,mouse,scene(type));
    }
  }
  function loop(){
    if(destroyed||!running)return;
    paintOnce();
    raf=requestAnimationFrame(loop);
  }
  function onMove(e){
    const r=canvas.getBoundingClientRect();
    const dpr=Math.min(2,window.devicePixelRatio||1);
    mouse.x=(e.clientX-r.left)*dpr;
    mouse.y=(e.clientY-r.top)*dpr;
    mouse.active=1;
  }
  function onLeave(){mouse.x=mouse.y=NOMOUSE;mouse.active=0;}
  target.addEventListener('pointermove',onMove);
  target.addEventListener('pointerleave',onLeave);

  return {
    get mode(){return mode;},
    get pointer(){return {x:mouse.x,y:mouse.y,active:mouse.active};},
    get elapsed(){return performance.now()-start;},
    start(){if(destroyed||running)return;running=true;raf=requestAnimationFrame(loop);},
    stop(){running=false;if(raf)cancelAnimationFrame(raf);raf=0;},
    /* Tür değişince durumu yenile ve bir kare bas: kapalı sayaçta da
       önizleme boş kalmasın. */
    update(){if(!running)paintOnce();},
    resize(){if(!running)paintOnce();},
    reseed(){state=null;stateType='';},
    clear(){
      const wh=size();
      if(!ctx2)ctx2=canvas.getContext('2d');
      if(ctx2)ctx2.clearRect(0,0,wh[0],wh[1]);
    },
    destroy(){
      destroyed=true;this.stop();
      target.removeEventListener('pointermove',onMove);
      target.removeEventListener('pointerleave',onLeave);
      if(gl)glDispose(gl,res);
      gl=null;res=null;ctx2=null;glCv=null;mode='';
    }
  };
}

/* ---------------- tek kare (çıktıya birleştirmek için) ----------------
   Çıktı ölçüsü önizlemeden büyük olabildiği için sahneyi o ölçüde yeniden
   çiziyoruz; ölçekleyip büyütmek ışık hâlelerini bulandırırdı.
   WebGL türünde geçici bir WebGL tuvali kurulur, bir kare basılır, kapanır. */
function snapshot(w,h,ms,st,pointer){
  const uv=uniforms(st||DEF);
  const type=uv.overlayType;
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));
  if(!isCanvasType(type)){
    const gl=c.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true,
      preserveDrawingBuffer:true})||c.getContext('experimental-webgl',
      {alpha:true,preserveDrawingBuffer:true});
    if(gl){
      const res=glResources(gl);
      if(res){
        glFrame(gl,res,c.width,c.height,ms||0,pointer,uv);
        /* WebGL tamponu kareden sonra temizlenebiliyor: okumayı bu karede
           bitirmek için kopyayı hemen alıyoruz (bkz. ILERLEME: WebGL yüzeyi
           okuma dersi). preserveDrawingBuffer bunu güvene alıyor. */
        const out=document.createElement('canvas');
        out.width=c.width;out.height=c.height;
        out.getContext('2d').drawImage(c,0,0);
        glDispose(gl,res);
        return out;
      }
    }
    /* WebGL yoksa 2D karşılığı */
  }
  const ctx=c.getContext('2d');
  if(!ctx)return c;
  canvasFrame(ctx,c.width,c.height,ms||0,uv,pointer,sceneState(type));
  return c;
}

window.AsciiGL={TYPES:TYPES,defaults:defaults,uniforms:uniforms,typeOf:typeOf,
  isCanvasType:isCanvasType,mount:mount,snapshot:snapshot,sceneState:sceneState};
})();
