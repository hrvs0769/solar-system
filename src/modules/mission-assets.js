import { RM } from './mission-timeline.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
function mkTex(w,h,cb,opt={}){
  const c=document.createElement('canvas'); c.width=w; c.height=h; cb(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  if(opt.linear!==true) t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  if(opt.repeat){ t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(opt.repeat[0],opt.repeat[1]); }
  return t;
}
const ease=t=>t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
let _softDot=null,_blobTex=null,_flameTex=null,_smokeTex=null,_groundTex=null,_concTex=null,_hullTex=null,_fairTex=null,_panelTex=null,_goldTex=null,_solarTex=null,_mliBump=null,_craterMaps=null,_flagTex=null,_vabSign=null;

// 柔光点（粒子）
function softDot(){ if(_softDot) return _softDot; _softDot=mkTex(64,64,(g)=>{ const gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.35,'rgba(255,255,255,.55)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,64,64); }); return _softDot; }
// 云团/烟团（不规则软块）
function blobTex(){ if(_blobTex) return _blobTex; _blobTex=mkTex(128,128,(g)=>{
  for(let i=0;i<14;i++){ const x=30+Math.random()*68,y=30+Math.random()*68,r=14+Math.random()*26;
    const gr=g.createRadialGradient(x,y,0,x,y,r); gr.addColorStop(0,'rgba(255,255,255,.55)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr; g.fillRect(0,0,128,128); }
  const vg=g.createRadialGradient(64,64,10,64,64,62); vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,1)');
  g.globalCompositeOperation='destination-out'; g.fillStyle=vg; g.fillRect(0,0,128,128); g.globalCompositeOperation='source-over'; }); return _blobTex; }
// 尾焰：横向亮芯→暗边，纵向（v=1 喷口处最亮）到尾部渐隐 + 湍流条纹
function flameTex(){ if(_flameTex) return _flameTex; _flameTex=mkTex(256,256,(g,w,h)=>{
  const img=g.createImageData(w,h), d=img.data;
  for(let y=0;y<h;y++){ const v=1-y/h;                       // v: 1=喷口
    for(let x=0;x<w;x++){ const u=(x/w-0.5)*2;               // -1..1
      const core=Math.exp(-Math.pow(u/0.34,2)*2.2);
      const wide=Math.exp(-Math.pow(u/0.92,2)*2.6)*0.5;
      let turb=0.72+0.28*Math.sin(y*0.42+Math.sin(x*0.17)*2.2)*Math.sin(x*0.11+1.3);
      const clip=Math.min(1,(1-Math.abs(u))*5);
      const a=Math.max(0,Math.min(1,(core*1.0+wide*0.55)*turb*clip*(0.35+v*1.0)*(v>0.06?1:0)));
      const t=Math.max(0,Math.min(1,(core*1.25+wide*0.4)*clip));
      d[(y*w+x)*4+0]=255;
      d[(y*w+x)*4+1]=Math.round(150+100*t);
      d[(y*w+x)*4+2]=Math.round(60+180*Math.pow(t,1.5));
      d[(y*w+x)*4+3]=Math.round(a*255);
    } }
  g.putImageData(img,0,0); }); return _flameTex; }
// 尾焰外发光（加色混合用，中心亮、边缘透明）
function glowTex(){ return _smokeTex||(_smokeTex=mkTex(128,256,(g,w,h)=>{
  const img=g.createImageData(w,h), d=img.data;
  for(let y=0;y<h;y++){ const v=1-y/h;
    for(let x=0;x<w;x++){ const u=(x/w-0.5)*2;
      const a=Math.exp(-Math.pow(u/0.75,2)*2.0)*Math.pow(Math.max(0,v),1.3)*0.9;
      d[(y*w+x)*4+0]=255; d[(y*w+x)*4+1]=Math.round(120+70*v); d[(y*w+x)*4+2]=40;
      d[(y*w+x)*4+3]=Math.round(Math.max(0,Math.min(1,a))*255); } }
  g.putImageData(img,0,0); })); }
// 发射场地表（土壤/草地/混凝土/道路 大尺度）
function groundTex(){ if(_groundTex) return _groundTex; _groundTex=mkTex(1024,1024,(g,w,h)=>{
  g.fillStyle='#5c6b4a'; g.fillRect(0,0,w,h);                            // 草地/灌木
  for(let i=0;i<900;i++){ const x=Math.random()*w,y=Math.random()*h,r=8+Math.random()*70;
    const t=Math.random(); g.fillStyle=t<0.42?`rgba(122,116,86,${0.05+Math.random()*0.16})`
      :t<0.72?`rgba(70,88,56,${0.06+Math.random()*0.18})`:`rgba(148,140,112,${0.04+Math.random()*0.12})`;
    g.beginPath(); g.ellipse(x,y,r,r*(0.5+Math.random()),Math.random()*3,0,7); g.fill(); }
  for(let i=0;i<5000;i++){ g.fillStyle=`rgba(${Math.random()<0.5?40:210},${Math.random()<0.5?50:200},40,${Math.random()*0.05})`;
    g.fillRect(Math.random()*w,Math.random()*h,2,2); }
  const vg=g.createRadialGradient(w/2,h/2,w*0.06,w/2,h/2,w*0.5);          // 中心发射区压暗
  vg.addColorStop(0,'rgba(120,116,104,.55)'); vg.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=vg; g.fillRect(0,0,w,h); });
  _groundTex.wrapS=_groundTex.wrapT=THREE.RepeatWrapping; return _groundTex; }
// 混凝土（发射坪/场地）
function concTex(){ if(_concTex) return _concTex; _concTex=mkTex(512,512,(g,w,h)=>{
  g.fillStyle='#9d9e9a'; g.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){ const v=Math.random()*46-23; g.fillStyle=`rgba(${128+v},${128+v},${126+v},.35)`; g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3); }
  for(let i=0;i<120;i++){ const x=Math.random()*w,y=Math.random()*h,r=6+Math.random()*46;
    const gr=g.createRadialGradient(x,y,0,x,y,r); gr.addColorStop(0,`rgba(${60+Math.random()*40},${58+Math.random()*40},${54+Math.random()*40},.12)`); gr.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=gr; g.fillRect(x-r,y-r,r*2,r*2); }
  g.strokeStyle='rgba(60,60,58,.45)'; g.lineWidth=2;                       // 分格缝
  for(let i=0;i<=8;i++){ g.beginPath(); g.moveTo(i/8*w,0); g.lineTo(i/8*w,h); g.stroke(); g.beginPath(); g.moveTo(0,i/8*h); g.lineTo(w,i/8*h); g.stroke(); }
  g.strokeStyle='rgba(230,230,226,.30)'; g.lineWidth=1;
  for(let i=0;i<=8;i++){ g.beginPath(); g.moveTo(i/8*w+2,0); g.lineTo(i/8*w+2,h); g.stroke(); g.beginPath(); g.moveTo(0,i/8*h+2); g.lineTo(w,i/8*h+2); g.stroke(); } },{repeat:[1,1]});
  return _concTex; }
// 芯级贮箱外壁：米白隔热层 + 拼缝 + 环缝 + 污渍 + 标识
function hullTex(){ if(_hullTex) return _hullTex; _hullTex=mkTex(1024,1024,(g,w,h)=>{
  g.fillStyle='#e8e4da'; g.fillRect(0,0,w,h);
  for(let i=0;i<64;i++){ const x=i/64*w; g.fillStyle='rgba(126,122,112,.30)'; g.fillRect(x,0,1.6,h); }
  for(let i=0;i<64;i++){ const x=(i+.5)/64*w; g.fillStyle='rgba(255,255,255,.42)'; g.fillRect(x,0,1.2,h); }
  for(let i=0;i<26;i++){ const y=i/26*h; g.fillStyle='rgba(112,108,98,.20)'; g.fillRect(0,y,w,1.6); }
  for(let i=0;i<260;i++){ const x=Math.random()*w,y=Math.random()*h,r=4+Math.random()*30;
    const gr=g.createRadialGradient(x,y,0,x,y,r); gr.addColorStop(0,'rgba(96,92,82,.10)'); gr.addColorStop(1,'rgba(96,92,82,0)'); g.fillStyle=gr; g.fillRect(x-r,y-r,r*2,r*2); }
  [0.5,0.15].forEach(u=>{ const cx=u*w, cy=h*0.34;
    g.textAlign='center';
    g.save(); g.translate(cx,cy);
    g.fillStyle='#c8102e'; g.font='bold 118px "PingFang SC",sans-serif'; g.fillText('中国航天',0,0);
    g.fillStyle='#12386e'; g.font='bold 78px sans-serif'; g.fillText('CZ-5',0,96);
    g.fillStyle='#8a1a1a'; g.font='bold 62px "PingFang SC",sans-serif'; g.fillText('嫦娥奔月',0,176);
    g.fillStyle='#de2910'; g.fillRect(-80,214,160,106);                    // 国旗
    g.fillStyle='#ffde00'; g.beginPath(); g.arc(-46,244,13,0,7); g.fill();
    g.fillStyle='#ffde00'; g.beginPath(); g.arc(-8,268,8,0,7); g.fill();
    g.restore(); }); }); return _hullTex; }
// 整流罩：白漆 + 红/蓝带 + 标识
function fairTex(){ if(_fairTex) return _fairTex; _fairTex=mkTex(512,512,(g,w,h)=>{
  g.fillStyle='#f2f1ee'; g.fillRect(0,0,w,h);
  g.fillStyle='#c8102e'; g.fillRect(0,h*0.60,w,10);
  g.fillStyle='#12386e'; g.fillRect(0,h*0.63,w,6);
  for(let i=0;i<700;i++){ const x=Math.random()*w,y=Math.random()*h; g.fillStyle=`rgba(150,148,142,${Math.random()*0.10})`; g.fillRect(x,y,2,2); }
  [0.5,0.15].forEach(u=>{ const cx=u*w; g.textAlign='center'; g.fillStyle='#c8102e'; g.font='bold 54px "PingFang SC",sans-serif'; g.fillText('嫦娥五号',cx,h*0.30);
    g.fillStyle='#12386e'; g.font='bold 30px sans-serif'; g.fillText('CHANG E-5',cx,h*0.38); }); }); return _fairTex; }
// 金属/建筑外墙板
function panelTex(){ if(_panelTex) return _panelTex; _panelTex=mkTex(512,512,(g,w,h)=>{
  g.fillStyle='#cfd3d8'; g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=16){ g.fillStyle='rgba(120,126,134,.35)'; g.fillRect(0,y,w,1.6); g.fillStyle='rgba(255,255,255,.30)'; g.fillRect(0,y+2,w,1.2); }
  for(let x=0;x<w;x+=64){ g.fillStyle='rgba(120,126,134,.28)'; g.fillRect(x,0,1.6,h); }
  for(let i=0;i<420;i++){ const x=Math.random()*w,y=Math.random()*h,r=3+Math.random()*22;
    const gr=g.createRadialGradient(x,y,0,x,y,r); gr.addColorStop(0,'rgba(96,100,106,.12)'); gr.addColorStop(1,'rgba(96,100,106,0)'); g.fillStyle=gr; g.fillRect(x-r,y-r,r*2,r*2); } },{repeat:[1,1]}); return _panelTex; }
// 月面撞击坑：一次生成"同一批坑"的反射率贴图 + 高度贴图（高度用 bumpMap 让真实阳光刻出起伏）
function mkrng(seed){ let t=seed>>>0; return ()=>{ t=(t*1664525+1013904223)>>>0; return t/4294967296; }; }
function craterMaps(){
  if(_craterMaps) return _craterMaps;
  const W=1536, rnd=mkrng(20260910), craters=[];
  // 幂律尺寸分布：小坑极多、大坑极少（真实月面的基本特征）
  for(let i=0;i<13000;i++){
    const u=rnd();
    const r=1.0*Math.pow(64/1.0, Math.pow(u,2.4));
    craters.push({ x:rnd()*W, y:rnd()*W, r, e:0.82+rnd()*0.36, a:rnd()*Math.PI*2,
      d:0.42+rnd()*0.58, ray:(r>30&&rnd()<0.18), fresh:(r>14&&rnd()<0.24) });
  }
  craters.sort((p,q)=>q.r-p.r);                       // 大坑先画，小坑叠在上面
  const alb=mkTex(W,W,(g)=>{
    g.fillStyle='#a8a49c'; g.fillRect(0,0,W,W);
    for(let i=0;i<44;i++){ const x=rnd()*W,y=rnd()*W,r=110+rnd()*300;                     // 月海
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,`rgba(96,93,88,${0.20+rnd()*0.16})`); gr.addColorStop(1,'rgba(96,93,88,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); }
    for(let i=0;i<6000;i++){ const v=rnd()*40-20;
      g.fillStyle=`rgba(${150+v},${147+v},${140+v},.5)`; g.fillRect(rnd()*W,rnd()*W,1+rnd()*3,1+rnd()*3); }
    for(let i=0;i<160;i++){ const x=rnd()*W,y=rnd()*W,r=60+rnd()*220;                     // 大尺度明暗起伏
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      const b=rnd()<0.5?232:150;
      gr.addColorStop(0,`rgba(${b},${b-3},${b-9},.10)`); gr.addColorStop(1,`rgba(${b},${b-3},${b-9},0)`);
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); }
    for(const c of craters){
      g.save(); g.translate(c.x,c.y); g.scale(1,c.e); g.rotate(c.a);
      // 月面反射率几乎均匀：环形山主要靠"光照阴影"才看得见，所以这里只画少量亮喷出物
      if(c.ray){ g.globalAlpha=0.13;
        for(let k=0;k<7;k++){ const ang=rnd()*Math.PI*2, len=c.r*(2.4+rnd()*3.6), wdt=c.r*(0.10+rnd()*0.18);
          g.save(); g.rotate(ang); const lg=g.createLinearGradient(0,0,len,0);
          lg.addColorStop(0,'rgba(232,229,222,.9)'); lg.addColorStop(1,'rgba(232,229,222,0)');
          g.fillStyle=lg; g.fillRect(0,-wdt/2,len,wdt); g.restore(); }
        g.globalAlpha=1; }
      if(c.fresh){
        let gr=g.createRadialGradient(0,0,c.r*0.95,0,0,c.r*1.30);
        gr.addColorStop(0,`rgba(214,210,203,${0.10+0.14*c.d})`); gr.addColorStop(1,'rgba(214,210,203,0)');
        g.fillStyle=gr; g.beginPath(); g.arc(0,0,c.r*1.30,0,7); g.fill();
        g.lineWidth=Math.max(1,c.r*0.10); g.strokeStyle='rgba(228,225,218,.34)';
        g.beginPath(); g.arc(0,0,c.r*0.99,0,7); g.stroke();
      } else if(c.r>44){
        const gr=g.createRadialGradient(0,0,0,0,0,c.r*0.98);
        gr.addColorStop(0,`rgba(112,109,104,${0.10+0.14*c.d})`); gr.addColorStop(1,'rgba(112,109,104,0)');
        g.fillStyle=gr; g.beginPath(); g.arc(0,0,c.r*0.98,0,7); g.fill();
      }
      g.restore();
    }
  },{repeat:[1,1]});
  const hgt=mkTex(W,W,(g)=>{
    g.fillStyle='#808080'; g.fillRect(0,0,W,W);
    for(let i=0;i<120;i++){ const x=rnd()*W,y=rnd()*W,r=70+rnd()*240;                     // 起伏地形
      const gr=g.createRadialGradient(x,y,0,x,y,r); const hi=rnd()<0.5;
      gr.addColorStop(0,hi?'rgba(255,255,255,.16)':'rgba(0,0,0,.16)'); gr.addColorStop(1,'rgba(128,128,128,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); }
    for(const c of craters){
      g.save(); g.translate(c.x,c.y); g.scale(1,c.e); g.rotate(c.a);
      const gr=g.createRadialGradient(0,0,0,0,0,c.r*1.05);                              // 中间低(坑)、边缘高(坑缘)
      gr.addColorStop(0,`rgba(0,0,0,${0.34+0.46*c.d})`);
      gr.addColorStop(0.70,`rgba(0,0,0,${0.16+0.26*c.d})`);
      gr.addColorStop(0.90,'rgba(255,255,255,.52)');
      gr.addColorStop(0.97,'rgba(190,190,190,.18)');
      gr.addColorStop(1,'rgba(128,128,128,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(0,0,c.r*1.05,0,7); g.fill();
      g.restore();
    }
  },{linear:true});
  _craterMaps={albedo:alb, height:hgt};
  return _craterMaps;
}
function buildLunarPatch(){
  const g=new THREE.Group();
  const capA=Math.asin(Math.min(0.9,0.21/RM));
  const capAlpha=mkTex(256,256,(g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h);   // 极点在画布顶端→向边缘淡出
    gr.addColorStop(0,'#ffffff'); gr.addColorStop(0.62,'#ffffff'); gr.addColorStop(1,'#000000');
    g.fillStyle=gr; g.fillRect(0,0,w,h); },{linear:true});
  capAlpha.wrapS=capAlpha.wrapT=THREE.ClampToEdgeWrapping;
  const capMat=new THREE.MeshStandardMaterial({color:0xa9a59d, roughness:.99, metalness:0,
    alphaMap:capAlpha, transparent:true, depthWrite:false});
  const cap=new THREE.Mesh(new THREE.SphereGeometry(RM*1.003,56,36,0,Math.PI*2,0,capA), capMat);
  cap.receiveShadow=true; g.add(cap);
  g.userData.capMat=capMat;
  // 兜底：真实月面贴图迟迟不到时才生成程序化坑场（正常流程不生成，省启动时间与约 19MB 显存）
  g.userData.applyCraters=()=>{ if(g.userData._crater) return; const m=craterMaps();
    capMat.map=m.albedo; capMat.bumpMap=m.height; capMat.bumpScale=0.020; capMat.needsUpdate=true; g.userData._crater=true; };
  const rockMat=new THREE.MeshStandardMaterial({color:0x6e6b65, roughness:.98, metalness:0, flatShading:true});
  for(let i=0;i<9;i++){ const a=Math.random()*Math.PI*2, d=0.06+Math.random()*0.18;
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.0035+Math.random()*0.006,0), rockMat);
    const r0=Math.sqrt(Math.max(0.0001,RM*RM-d*d))-0.0016;
    rock.position.set(Math.cos(a)*d, r0, Math.sin(a)*d);
    rock.scale.set(1,0.34+Math.random()*0.3,0.8+Math.random()*0.5);
    rock.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3);
    rock.castShadow=true; rock.receiveShadow=true; g.add(rock); }
  g.visible=false;
  return g;
}
function vabSign(){ if(_vabSign) return _vabSign; _vabSign=mkTex(512,128,(g,w,h)=>{
  g.fillStyle='#d9dde1'; g.fillRect(0,0,w,h);
  g.fillStyle='#c8102e'; g.font='bold 64px "PingFang SC",sans-serif'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText('中国航天', w*0.34, h*0.44);
  g.fillStyle='#12386e'; g.font='bold 30px sans-serif'; g.fillText('CASC · 文昌发射场', w*0.72, h*0.46);
  g.strokeStyle='rgba(120,126,134,.6)'; g.lineWidth=3; g.strokeRect(2,2,w-4,h-4);
}); return _vabSign; }
function flagTex(){ if(_flagTex) return _flagTex; _flagTex=mkTex(160,107,(g,w,h)=>{
  g.fillStyle='#de2910'; g.fillRect(0,0,w,h);
  const star=(cx,cy,r,rot)=>{ g.save(); g.translate(cx,cy); g.rotate(rot); g.fillStyle='#ffde00'; g.beginPath();
    for(let i=0;i<5;i++){ const a=-Math.PI/2+i*Math.PI*2/5, a2=a+Math.PI/5;
      g.lineTo(Math.cos(a)*r,Math.sin(a)*r); g.lineTo(Math.cos(a2)*r*0.42,Math.sin(a2)*r*0.42); }
    g.closePath(); g.fill(); g.restore(); };
  star(30,26,15,0);
  [[56,8],[70,20],[70,38],[56,50]].forEach(([x,y])=>star(x,y,5.4,0));
}); return _flagTex; }
function mliBump(){ if(_mliBump) return _mliBump; _mliBump=mkTex(256,256,(g,w,h)=>{
  g.fillStyle='#808080'; g.fillRect(0,0,w,h);
  for(let i=0;i<420;i++){ const x=Math.random()*w,y=Math.random()*h,r=6+Math.random()*26, a=Math.random()*Math.PI;
    g.save(); g.translate(x,y); g.rotate(a);
    const gr=g.createLinearGradient(-r,0,r,0); const v=Math.random()<0.5?255:0;
    gr.addColorStop(0,'#808080'); gr.addColorStop(0.45,`rgba(${v},${v},${v},.55)`); gr.addColorStop(1,'#808080');
    g.fillStyle=gr; g.fillRect(-r,-r*0.5,r*2,r); g.restore(); }
},{linear:true}); return _mliBump; }
function goldTex(){ if(_goldTex) return _goldTex; _goldTex=mkTex(256,256,(g,w,h)=>{
  const base=g.createLinearGradient(0,0,0,h);
  base.addColorStop(0,'#bb9130'); base.addColorStop(0.5,'#dcb14a'); base.addColorStop(1,'#a87f1e');
  g.fillStyle=base; g.fillRect(0,0,w,h);
  for(let i=0;i<2800;i++){                                   // 褶皱面片（多层隔热毡的碎面）
    const x=Math.random()*w, y=Math.random()*h, s=3+Math.random()*15, a=Math.random()*Math.PI, v=0.5+Math.random()*0.8;
    g.save(); g.translate(x,y); g.rotate(a);
    g.fillStyle=`rgba(${Math.round(216*v)},${Math.round(172*v)},${Math.round(62*v)},${0.20+Math.random()*0.42})`;
    g.beginPath(); g.moveTo(-s,-s*0.5); g.lineTo(s*0.7,-s*0.85); g.lineTo(s,s*0.4); g.lineTo(-s*0.6,s*0.7); g.closePath(); g.fill();
    g.restore(); }
  for(let i=0;i<500;i++){                                    // 折痕亮/暗线
    const x=Math.random()*w, y=Math.random()*h, a=Math.random()*Math.PI, len=8+Math.random()*54, hi=Math.random()<0.5;
    g.save(); g.translate(x,y); g.rotate(a);
    g.strokeStyle=hi?`rgba(255,238,190,${0.10+Math.random()*0.26})`:`rgba(96,72,18,${0.10+Math.random()*0.24})`;
    g.lineWidth=0.5+Math.random()*1.7; g.beginPath(); g.moveTo(-len/2,0); g.lineTo(len/2,0); g.stroke(); g.restore(); }
}); return _goldTex; }
function solarTex(){ if(_solarTex) return _solarTex; _solarTex=mkTex(128,64,g=>{ g.fillStyle='#06132e'; g.fillRect(0,0,128,64); for(let y=0;y<4;y++)for(let x=0;x<8;x++){ const b=0.26+0.16*((x*7+y*13)%9)/9; g.fillStyle=`rgb(${Math.round(18+b*50)},${Math.round(45+b*70)},${Math.round(110+b*95)})`; g.fillRect(x*16+1,y*16+1,14,14); } for(let x=0;x<=8;x++){ g.strokeStyle='rgba(210,230,255,.3)'; g.beginPath(); g.moveTo(x*16,0); g.lineTo(x*16,64); g.stroke(); } for(let y=0;y<=4;y++){ g.beginPath(); g.moveTo(0,y*16); g.lineTo(128,y*16); g.stroke(); } }); return _solarTex; }

// —— 桁架/构件工具：用「两点一根杆」拼出真实桁架（合并成一个几何体，省 draw call）——
function member(parts, ax,ay,az, bx,by,bz, t){
  const a=new THREE.Vector3(ax,ay,az), b=new THREE.Vector3(bx,by,bz);
  const dir=new THREE.Vector3().subVectors(b,a); const len=dir.length(); if(len<1e-6) return;
  const gg=new THREE.BoxGeometry(t,len,t);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), dir.normalize());
  const m=new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a,b).multiplyScalar(0.5), q, new THREE.Vector3(1,1,1));
  gg.applyMatrix4(m); parts.push(gg);
}
function trussParts(w,d,h,levels,col=.0016,brace=.0011){
  const p=[], hw=w/2, hd=d/2, lv=h/levels;
  for(let i=0;i<=levels;i++){ const y=i*lv;
    for(const [sx,sz] of [[-hw,-hd],[hw,-hd],[-hw,hd],[hw,hd]]) member(p,sx,y,sz,sx,Math.min(y+lv,h),sz,col);
    member(p,-hw,y,-hd,hw,y,-hd,brace*.9); member(p,-hw,y,hd,hw,y,hd,brace*.9);
    member(p,-hw,y,-hd,-hw,y,hd,brace*.9); member(p,hw,y,-hd,hw,y,hd,brace*.9); }
  for(let i=0;i<levels;i++){ const y0=i*lv,y1=(i+1)*lv, s=(i%2)?1:-1;
    member(p,-hw,y0,-hd, hw,y1,-hd, brace); member(p,hw,y0,-hd, -hw,y1,-hd, brace);
    member(p,-hw,y0,hd, hw,y1,hd, brace); member(p,hw,y0,hd, -hw,y1,hd, brace);
    member(p,-hw,y0,-hd, -hw,y1,hd, brace); member(p,-hw,y0,hd, -hw,y1,-hd, brace);
    member(p,hw,y0,-hd, hw,y1,hd, brace); member(p,hw,y0,hd, hw,y1,-hd, brace); }
  return p;
}
// 圆滑整流罩/头锥母线（冯·卡门近似）
function ogive(r,h,seg=20,cyl=0,phiStart=0,phiLength=Math.PI*2){ const pts=[]; if(cyl>0) pts.push(new THREE.Vector2(r,0),new THREE.Vector2(r,cyl));
  const n=seg; for(let i=0;i<=n;i++){ const t=i/n; const rr=r*Math.pow(Math.max(0,1-t*t),0.62); pts.push(new THREE.Vector2(rr, cyl+h*t)); }
  return new THREE.LatheGeometry(pts, 28, phiStart, phiLength); }
// 抛物面天线（浅碗）
function dishGeo(R,depth,seg=28){ const pts=[]; const n=14; for(let i=0;i<=n;i++){ const t=i/n; pts.push(new THREE.Vector2(R*t, depth*t*t)); } return new THREE.LatheGeometry(pts,seg); }
// 钟形喷管
function bellGeo(rt,re,h,seg=18){ const pts=[]; const n=10;
  for(let i=0;i<=n;i++){ const t=i/n; const rr=rt+(re-rt)*Math.pow(t,0.62); pts.push(new THREE.Vector2(rr,t*h)); }
  const g=new THREE.LatheGeometry(pts,seg); return g; }

// —— 发射场：海风草原 + 混凝土发射区 + 导流槽 + 发射台 ——
function buildGround(){
  const g=new THREE.Group();
  // —— 大地：陆地在 -X 侧、海在 +X 侧，海岸线 x=+2.5（≈770m，真实发射场离海的量级）——
  const COAST=2.5, EXT=70;
  const landTex=groundTex().clone(); landTex.userData.ownedByScene=true; landTex.needsUpdate=true;
  landTex.wrapS=landTex.wrapT=THREE.RepeatWrapping; landTex.repeat.set(14,14);
  const terrainMat=new THREE.MeshStandardMaterial({map:landTex, roughness:.98, metalness:0});
  const land=new THREE.Mesh(new THREE.PlaneGeometry(EXT,EXT), terrainMat);
  land.rotation.x=-Math.PI/2; land.position.set(COAST-EXT/2,0,0); land.receiveShadow=true; g.add(land);
  const seaMat=new THREE.MeshStandardMaterial({color:0x24506f, roughness:.18, metalness:.35});
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(EXT,EXT), seaMat);
  sea.rotation.x=-Math.PI/2; sea.position.set(COAST+EXT/2,-0.010,0); sea.receiveShadow=true; g.add(sea);
  const beach=new THREE.Mesh(new THREE.PlaneGeometry(0.16,EXT), new THREE.MeshStandardMaterial({color:0xbfb394, roughness:.98}));
  beach.rotation.x=-Math.PI/2; beach.position.set(COAST-0.08,0.0012,0); g.add(beach);
  // 远处树林（合并成一个网格）：给地平线一条深色林带，避免"空旷荒原"
  { const parts=[], tr=mkrng(7788);
    for(let i=0;i<260;i++){ const a=tr()*Math.PI*2, d=1.6+tr()*7.5;
      const x=-Math.abs(Math.cos(a))*d+0.6, z=(tr()-0.5)*14;                   // 只种在陆地一侧
      if(x>COAST-0.25) continue;
      const h=0.030+tr()*0.030, w=0.014+tr()*0.012;
      const trunk=new THREE.CylinderGeometry(0.0016,0.0022,h*0.35,5); trunk.translate(x,h*0.175,z); parts.push(trunk);
      const c1=new THREE.ConeGeometry(w,h*0.62,7); c1.translate(x,h*0.36+h*0.31,z); parts.push(c1);
      const c2=new THREE.ConeGeometry(w*0.72,h*0.46,7); c2.translate(x,h*0.36+h*0.52,z); parts.push(c2); }
    const trees=new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({color:0x33502f, roughness:.95, metalness:0}));
    trees.castShadow=false; trees.receiveShadow=false; g.add(trees); }
  // 远处设施剪影（储罐/塔架/建筑）
  { const far=new THREE.Group(); const fm=new THREE.MeshStandardMaterial({color:0x9aa0a6, roughness:.8, metalness:.2});
    [[-3.2,1.1,0.06,0.05],[-4.4,-0.9,0.10,0.07],[3.9,-2.4,0.05,0.04],[-2.2,2.6,0.08,0.05]].forEach(([x,z,w2,h2])=>{
      const b=new THREE.Mesh(new THREE.BoxGeometry(w2,h2,w2*0.8), fm); b.position.set(x,h2/2,z); far.add(b); });
    const st=new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.010,0.09,8), fm); st.position.set(-2.9,0.045,1.9); far.add(st);
    g.add(far); }
  const concMat=new THREE.MeshStandardMaterial({map:concTex(), roughness:.9, metalness:0});
  const concMat2=concMat.clone(); concMat2.map=concTex().clone(); concMat2.map.userData.ownedByScene=true; concMat2.map.needsUpdate=true;
  concMat2.map.wrapS=concMat2.map.wrapT=THREE.RepeatWrapping; concMat2.map.repeat.set(6,6);
  const apron=new THREE.Mesh(new THREE.PlaneGeometry(0.78,0.62), concMat2);
  apron.rotation.x=-Math.PI/2; apron.position.set(0.01,0.0006,0.03); apron.receiveShadow=true; g.add(apron);
  // 导流槽（朝 -Z 开口，正对英雄机位）+ 火焰偏导锥
  const trenchMat=new THREE.MeshStandardMaterial({color:0x6a6a66, roughness:.95});
  const trenchInMat=new THREE.MeshStandardMaterial({color:0x2a2926, roughness:1});
  const TL=0.24,TW=0.055,TD=0.022;
  const trenchIn=new THREE.Mesh(new THREE.BoxGeometry(TW,0.004,TL), trenchInMat);      // 槽底
  trenchIn.position.set(0,-TD,0.045+TL/2); g.add(trenchIn);
  [[-1],[1]].forEach(([s2])=>{ const wall=new THREE.Mesh(new THREE.BoxGeometry(0.006,TD,TL), trenchMat);   // 侧壁
    wall.position.set(s2*(TW/2+0.003),-TD/2,0.045+TL/2); wall.castShadow=true; wall.receiveShadow=true; g.add(wall); });
  const endw=new THREE.Mesh(new THREE.BoxGeometry(TW+0.012,TD,0.006), trenchMat);      // 端壁
  endw.position.set(0,-TD/2,0.045+TL); g.add(endw);
  const wedge=new THREE.Mesh(new THREE.CylinderGeometry(0.0,0.026,0.018,4,1), new THREE.MeshStandardMaterial({color:0x6d6a64, roughness:.85}));
  wedge.rotation.y=Math.PI/4; wedge.position.set(0,0.011,0.019); g.add(wedge);
  // 发射台（钢筋混凝土，顶面 y=0.006）
  const base=new THREE.Mesh(new THREE.CylinderGeometry(0.052,0.058,0.013,32), concMat);
  base.position.y=-0.0005; base.castShadow=true; base.receiveShadow=true; g.add(base);
  const deck=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.004,32), new THREE.MeshStandardMaterial({color:0x8e9095, roughness:.8, metalness:.15}));
  deck.position.y=0.005; deck.castShadow=true; deck.receiveShadow=true; g.add(deck);
  const hole=new THREE.Mesh(new THREE.CylinderGeometry(0.021,0.021,0.02,24), new THREE.MeshStandardMaterial({color:0x1c1b1a, roughness:1}));
  hole.position.y=0.0; g.add(hole);
  // 4 个压紧夹具 + 摆杆支座
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4;
    const clamp=new THREE.Mesh(new THREE.BoxGeometry(0.006,0.008,0.01), new THREE.MeshStandardMaterial({color:0x5a5f66, metalness:.8, roughness:.45}));
    clamp.position.set(Math.cos(a)*0.026,0.01,Math.sin(a)*0.026); clamp.castShadow=true; g.add(clamp); }
  // 道路（总装厂房 → 发射区）
  const roadMat=new THREE.MeshStandardMaterial({color:0x45484d, roughness:.95});
  const lineMat=new THREE.MeshBasicMaterial({color:0xb9bda8});
  const road=(ax,az,bx,bz,w)=>{
    const len=Math.hypot(bx-ax,bz-az), ang=Math.atan2(bz-az,bx-ax);
    const geo=new THREE.PlaneGeometry(len,w); geo.rotateX(-Math.PI/2); geo.rotateY(-ang);
    const m=new THREE.Mesh(geo, roadMat); m.position.set((ax+bx)/2,0.0011,(az+bz)/2); m.receiveShadow=true; g.add(m);
    const line=new THREE.Mesh(new THREE.PlaneGeometry(len*0.96,0.0016), lineMat);
    line.geometry.rotateX(-Math.PI/2); line.geometry.rotateY(-ang);
    line.position.set((ax+bx)/2,0.0013,(az+bz)/2); g.add(line);
  };
  road(0.44,0.10,-0.06,0.02,0.020); road(-0.32,-0.24,0.02,-0.02,0.014); road(0.44,-0.06,0.07,-0.03,0.013);
  return g;
}
// —— 脐带塔（真桁架 + 平台 + 摆杆 + 避雷针）——
function buildTower(){
  const g=new THREE.Group();
  const steel=new THREE.MeshStandardMaterial({color:0x9ba3ad, metalness:.75, roughness:.45});
  const dark=new THREE.MeshStandardMaterial({color:0x5c626b, metalness:.7, roughness:.5});
  const TH=0.20, W=0.020, D=0.018;
  const parts=trussParts(W,D,TH,13,0.0015,0.0011);                  // 主桁架
  for(let i=1;i<=6;i++){ const y=i/6*TH*0.94;                       // 平台
    const p=[]; member(p,-W/2-0.002,y,-D/2-0.002, W/2+0.002,y,-D/2-0.002,0.003);
    member(p,-W/2-0.002,y,-D/2-0.002, -W/2-0.002,y,D/2+0.002,0.003);
    member(p,-W/2-0.002,y,D/2+0.002, W/2+0.002,y,D/2+0.002,0.003);
    member(p,W/2+0.002,y,-D/2-0.002, W/2+0.002,y,D/2+0.002,0.003);
    member(p,-W/2,y,-D/2, W/2,y,D/2,0.0018); member(p,W/2,y,-D/2, -W/2,y,D/2,0.0018);   // 斜撑
    const m=new THREE.Mesh(p[0],dark); m.castShadow=true; g.add(m); }
  // 摆杆（三层，指向火箭）
  [0.055,0.10,0.155].forEach((y,i)=>{ const p=[];
    member(p,0,y,-D/2, 0.030,y,0.004,0.0035); member(p,0.0,y,-D/2, 0.030,y-0.010,0.004,0.0016);
    const m=new THREE.Mesh(p[0], new THREE.MeshStandardMaterial({color:i===0?0xd8b25a:0x8d949e, metalness:.6, roughness:.5}));
    m.castShadow=true; g.add(m); });
  const truss=new THREE.Mesh(mergeGeometries(parts), steel); truss.castShadow=true; truss.receiveShadow=true; g.add(truss);
  // 混凝土基座 + 避雷针
  const base=new THREE.Mesh(new THREE.BoxGeometry(W+0.008,0.012,D+0.008), new THREE.MeshStandardMaterial({map:concTex(), roughness:.92}));
  base.position.y=0.006; base.castShadow=true; base.receiveShadow=true; g.add(base);
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.0006,0.0014,0.05,8), steel);
  mast.position.y=TH+0.025; g.add(mast);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(0.0022,10,8), new THREE.MeshBasicMaterial({color:0xff3b30}));
  tip.position.y=TH+0.051; g.add(tip);
  g.position.set(0.002,0,0.048); g.rotation.y=Math.PI/2;
  return g;
}
// —— 地面设施：总装厂房 / 低温贮罐区 / 控制中心 / 水塔 ——
function buildFacilities(){
  const g=new THREE.Group();
  const wallMat=new THREE.MeshStandardMaterial({map:panelTex(), roughness:.7, metalness:.25});
  const roofMat=new THREE.MeshStandardMaterial({color:0x7d848d, roughness:.8, metalness:.3});
  const concMat=new THREE.MeshStandardMaterial({map:concTex(), roughness:.92});
  const glassMat=new THREE.MeshStandardMaterial({color:0x2b4a63, metalness:.5, roughness:.18, emissive:0x0a1622, emissiveIntensity:0.6});
  // 总装厂房(VAB)：主体 + 檐口 + 竖向壁柱 + 玻璃带 + 大门
  const vab=new THREE.Group();
  const bw=0.17,bh=0.135,bd=0.105;
  const body=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bd), wallMat); body.position.y=bh/2; body.castShadow=true; body.receiveShadow=true; vab.add(body);
  const cornice=new THREE.Mesh(new THREE.BoxGeometry(bw+0.004,0.004,bd+0.004), roofMat); cornice.position.y=bh+0.002; cornice.castShadow=true; vab.add(cornice);
  for(let i=0;i<=10;i++){ const px=-bw/2+i/10*bw;
    [1,-1].forEach(sz=>{ const col=new THREE.Mesh(new THREE.BoxGeometry(0.004,bh,0.004), roofMat);
      col.position.set(px,bh/2,sz*(bd/2+0.0006)); col.castShadow=true; vab.add(col); }); }
  [1,-1].forEach(sz=>{ const glass=new THREE.Mesh(new THREE.BoxGeometry(bw*0.96,0.010,0.0016), glassMat);
    glass.position.set(0,bh*0.74,sz*(bd/2+0.0012)); vab.add(glass); });
  for(let i=0;i<=6;i++){ const pz=-bd/2+i/6*bd;                                       // 侧立面(±X)壁柱 + 窗带
    [1,-1].forEach(sx=>{ const col=new THREE.Mesh(new THREE.BoxGeometry(0.004,bh,0.004), roofMat);
      col.position.set(sx*(bw/2+0.0006),bh/2,pz); col.castShadow=true; vab.add(col); }); }
  [1,-1].forEach(sx=>{ const glass=new THREE.Mesh(new THREE.BoxGeometry(0.0016,0.010,bd*0.94), glassMat);
    glass.position.set(sx*(bw/2+0.0012),bh*0.74,0); vab.add(glass); });
  for(let i=0;i<4;i++){ const v=new THREE.Mesh(new THREE.BoxGeometry(0.020,0.006,0.030), roofMat);   // 屋顶通风器
    v.position.set(-bw*0.3+i*bw*0.2, bh+0.005, 0); v.castShadow=true; vab.add(v); }
  { const par=new THREE.Mesh(new THREE.BoxGeometry(bw+0.006,0.006,bd+0.006), roofMat);  // 女儿墙
    par.position.y=bh+0.001; vab.add(par);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(bw*0.62,bw*0.62*0.25), new THREE.MeshStandardMaterial({map:vabSign(), roughness:.7, metalness:.05}));
    sign.position.set(0,bh*0.42,bd/2+0.0022); vab.add(sign);
    const sign2=sign.clone(); sign2.position.set(-(bw/2+0.0022),bh*0.42,0); sign2.rotation.y=-Math.PI/2; vab.add(sign2); }
  const door=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.085,0.0022), new THREE.MeshStandardMaterial({color:0x6f7580, metalness:.6, roughness:.5}));
  door.position.set(0,0.0425,bd/2+0.0012); vab.add(door);
  const doorSeam=new THREE.Mesh(new THREE.BoxGeometry(0.0015,0.085,0.0026), roofMat); doorSeam.position.set(0,0.0425,bd/2+0.0016); vab.add(doorSeam);
  const door2=door.clone(); door2.position.z=-(bd/2+0.0012); vab.add(door2);
  const doorSeam2=doorSeam.clone(); doorSeam2.position.z=-(bd/2+0.0016); vab.add(doorSeam2);
  vab.position.set(0.40,0,0.20); vab.rotation.y=-0.42; g.add(vab);
  // 低温贮罐区：球罐 + 立式罐 + 管路
  const tankMat=new THREE.MeshStandardMaterial({color:0xe6e9ec, metalness:.35, roughness:.35});
  const pipeMat=new THREE.MeshStandardMaterial({color:0xa8aeb6, metalness:.7, roughness:.4});
  { const farm=new THREE.Group(); farm.position.set(-0.215,0,0.115);
    // 围堰
    const bund=new THREE.Mesh(new THREE.BoxGeometry(0.062,0.006,0.062), new THREE.MeshStandardMaterial({map:concTex(), roughness:.94}));
    bund.position.y=0.003; bund.castShadow=true; bund.receiveShadow=true; farm.add(bund);
    const bundIn=new THREE.Mesh(new THREE.BoxGeometry(0.052,0.007,0.052), new THREE.MeshStandardMaterial({color:0x8e8b84, roughness:.95}));
    bundIn.position.y=0.0035; farm.add(bundIn);
    const pipeR=[];
    [[-0.017,-0.017],[0.017,0.014]].forEach(([x,z])=>{                                 // 两台立式储罐
      const t=new THREE.Mesh(new THREE.CylinderGeometry(0.0115,0.0115,0.030,20), tankMat); t.position.set(x,0.022,z); t.castShadow=true; farm.add(t);
      const c=new THREE.Mesh(new THREE.SphereGeometry(0.0115,20,12,0,Math.PI*2,0,Math.PI/2), tankMat); c.position.set(x,0.037,z); c.castShadow=true; farm.add(c);
      const r=new THREE.Mesh(new THREE.TorusGeometry(0.0117,0.0008,6,20), pipeMat); r.rotation.x=Math.PI/2; r.position.set(x,0.030,z); farm.add(r);
      member(pipeR, x,0.008,z, 0.0,0.008,0.0, 0.0016); });
    member(pipeR, 0,0.008,0, 0.048,0.008,0.030, 0.0020);                               // 外输管
    member(pipeR, -0.017,0.012,-0.017, 0.017,0.012,0.014, 0.0014);
    farm.add(new THREE.Mesh(mergeGeometries(pipeR), pipeMat));
    g.add(farm); }
  const vt=new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.009,0.026,20), tankMat); vt.position.set(-0.15,0.013,-0.02); vt.castShadow=true; g.add(vt);
  const vcap=new THREE.Mesh(new THREE.SphereGeometry(0.009,20,10,0,Math.PI*2,0,Math.PI/2), tankMat); vcap.position.set(-0.15,0.026,-0.02); g.add(vcap);
  // 控制中心：两层 + 窗带 + 屋顶设备
  const ctl=new THREE.Group();
  const cw=0.05,ch=0.020,cd=0.028;
  const cb=new THREE.Mesh(new THREE.BoxGeometry(cw,ch,cd), wallMat); cb.position.y=ch/2; cb.castShadow=true; cb.receiveShadow=true; ctl.add(cb);
  const win1=new THREE.Mesh(new THREE.BoxGeometry(cw*0.98,0.005,0.0012), glassMat); win1.position.set(0,ch*0.72,cd/2+0.0008); ctl.add(win1);
  const win2=new THREE.Mesh(new THREE.BoxGeometry(0.0012,ch*0.9,cd*0.94), glassMat); win2.position.set(cw/2+0.0008,ch*0.5,0); ctl.add(win2);
  const rf=new THREE.Mesh(new THREE.BoxGeometry(cw*0.98,0.002,cd*0.98), roofMat); rf.position.y=ch+0.001; ctl.add(rf);
  const ac=new THREE.Mesh(new THREE.BoxGeometry(0.008,0.004,0.008), pipeMat); ac.position.set(0.008,ch+0.004,0); ctl.add(ac);
  ctl.position.set(-0.30,0,-0.13); ctl.rotation.y=0.7; g.add(ctl);
  // 水塔（发射降噪喷水）：四腿桁架 + 大水箱 + 降液管
  const wt=new THREE.Group(); { const H=0.052, hw=0.011, pr=[];
    for(const [sx,sz] of [[-hw,-hw],[hw,-hw],[-hw,hw],[hw,hw]]) member(pr,sx,0,sz,sx,H,sz,0.0018);
    for(let i=1;i<=5;i++){ const y=i/5*H;
      member(pr,-hw,y,-hw,hw,y,-hw,0.0012); member(pr,-hw,y,hw,hw,y,hw,0.0012);
      member(pr,-hw,y,-hw,-hw,y,hw,0.0012); member(pr,hw,y,-hw,hw,y,hw,0.0012); }
    for(let i=0;i<5;i++){ const y0=i/5*H, y1=(i+1)/5*H;
      member(pr,i%2?-hw:hw,y0,-hw, i%2?hw:-hw,y1,-hw,0.0011); member(pr,i%2?-hw:hw,y0,hw, i%2?hw:-hw,y1,hw,0.0011); }
    const legs=new THREE.Mesh(mergeGeometries(pr), new THREE.MeshStandardMaterial({color:0x9aa2ae, metalness:.7, roughness:.45}));
    legs.castShadow=true; wt.add(legs);
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(0.019,0.019,0.020,18), new THREE.MeshStandardMaterial({color:0xdfe3e7, metalness:.3, roughness:.45}));
    tank.position.y=H+0.010; tank.castShadow=true; wt.add(tank);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(0.020,0.008,18), roofMat); roof.position.y=H+0.024; wt.add(roof);
    member(pr,0.011,0.006,0.011, 0.011,H,0.011, 0.0001);   // 占位(管路另建)
    const down=new THREE.Mesh(new THREE.CylinderGeometry(0.0022,0.0022,H,10), pipeMat); down.position.set(0.012,H/2,0.012); wt.add(down); }
  wt.position.set(0.20,0,-0.24); g.add(wt);
  // 周界围栏 + 照明灯杆（把空旷场地"围"起来，提供尺度参照）
  { const fence=new THREE.Group(); const R=0.40, step=0.05;
    const posts=[];
    for(let x=-R;x<=R+1e-6;x+=step){ member(posts,x,0,-R,x,0.010,-R,0.0009); member(posts,x,0,R,x,0.010,R,0.0009); }
    for(let z=-R;z<=R+1e-6;z+=step){ member(posts,-R,0,z,-R,0.010,z,0.0009); member(posts,R,0,z,R,0.010,z,0.0009); }
    member(posts,-R,0.0085,-R,R,0.0085,-R,0.0006); member(posts,-R,0.0055,-R,R,0.0055,-R,0.0005);
    member(posts,-R,0.0085,R,R,0.0085,R,0.0006);   member(posts,-R,0.0055,R,R,0.0055,R,0.0005);
    member(posts,-R,0.0085,-R,-R,0.0085,R,0.0006); member(posts,-R,0.0055,-R,-R,0.0055,R,0.0005);
    member(posts,R,0.0085,-R,R,0.0085,R,0.0006);   member(posts,R,0.0055,-R,R,0.0055,R,0.0005);
    const fm=new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({color:0x8d949c, metalness:.6, roughness:.6}));
    fm.castShadow=true; fence.add(fm); g.add(fence); }
  [[-0.30,-0.30],[0.30,-0.30],[-0.30,0.30],[0.30,0.30]].forEach(([x,z])=>{     // 照明灯杆
    const lp=new THREE.Group();
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.0012,0.0022,0.058,10), new THREE.MeshStandardMaterial({color:0x8d949c, metalness:.65, roughness:.5}));
    mast.position.y=0.029; mast.castShadow=true; lp.add(mast);
    const head=new THREE.Mesh(new THREE.BoxGeometry(0.010,0.0035,0.004), new THREE.MeshStandardMaterial({color:0x3d434b, metalness:.7, roughness:.4}));
    head.position.set(0.004,0.057,0); head.rotation.z=-0.35; lp.add(head);
    lp.position.set(x,0,z); g.add(lp); });
  // 避雷塔三座（远景轮廓）
  [[0.6,-0.6],[-0.75,0.45],[0.85,0.5]].forEach(([x,z])=>{
    const t=new THREE.Mesh(new THREE.CylinderGeometry(0.0015,0.003,0.075,6), new THREE.MeshStandardMaterial({color:0x8b929b, metalness:.6, roughness:.5, transparent:true}));
    t.position.set(x,0.0375,z); g.add(t); });
  return g;
}
// —— 长征五号构型运载火箭（芯级 5m + 4 助推 3.35m，按真实比例）——
const RC=0.0084;                      // 芯级半径（5m 直径）
function buildRocket(){
  const g=new THREE.Group();
  const hull=new THREE.MeshStandardMaterial({map:hullTex(), roughness:.52, metalness:.14});
  const hull2=new THREE.MeshStandardMaterial({color:0xe4e3dd, roughness:.48, metalness:.18});
  const fairMat=new THREE.MeshStandardMaterial({map:fairTex(), roughness:.40, metalness:.10});
  const dark=new THREE.MeshStandardMaterial({color:0x4b5058, metalness:.78, roughness:.42});
  const bell=new THREE.MeshStandardMaterial({color:0x353a41, metalness:.9, roughness:.34, side:THREE.DoubleSide});
  const stage1=new THREE.Group(), stage2=new THREE.Group(); g.add(stage1); g.add(stage2);
  // 一级（含发动机舱）
  const engBay=new THREE.Mesh(new THREE.CylinderGeometry(RC*1.04,RC*1.06,0.012,32), dark); engBay.position.y=0.006; engBay.castShadow=true; stage1.add(engBay);
  const s1=new THREE.Mesh(new THREE.CylinderGeometry(RC,RC,0.101,40,1), hull); s1.position.y=0.0625; s1.castShadow=true; s1.receiveShadow=true; stage1.add(s1);
  // 电缆罩
  const race=new THREE.Mesh(new THREE.BoxGeometry(0.0032,0.101,0.0026), hull2); race.position.set(RC+0.0012,0.0625,-0.001); race.castShadow=true; stage1.add(race);
  // 一级环缝
  [0.030,0.075].forEach(y=>{ const r=new THREE.Mesh(new THREE.CylinderGeometry(RC*1.008,RC*1.008,0.0016,40), dark); r.position.y=y; stage1.add(r); });
  // 级间段
  const inter=new THREE.Mesh(new THREE.CylinderGeometry(RC*1.01,RC*1.01,0.0055,36), dark); inter.position.y=0.1155; inter.castShadow=true; stage2.add(inter);
  // 二级
  const s2=new THREE.Mesh(new THREE.CylinderGeometry(RC*0.98,RC*0.98,0.0225,36), hull2); s2.position.y=0.1295; s2.castShadow=true; stage2.add(s2);
  // 载荷适配器（整流罩抛掉后可见）
  const adapter=new THREE.Mesh(new THREE.CylinderGeometry(RC*0.80,RC*0.95,0.010,28), dark); adapter.position.y=0.1425; adapter.castShadow=true; stage2.add(adapter);
  const payl=new THREE.Mesh(new THREE.BoxGeometry(0.014,0.014,0.016), new THREE.MeshStandardMaterial({map:goldTex(), metalness:.7, roughness:.45, bumpMap:mliBump(), bumpScale:0.0016}));
  payl.position.y=0.1545; payl.castShadow=true; stage2.add(payl); g.userData.payl=payl;
  // 整流罩：两瓣（沿 YZ 面对开，铰链在根部）
  fairMat.side=THREE.DoubleSide;
  const fairL=new THREE.Group(), fairR=new THREE.Group();
  fairL.position.y=0.1405; fairR.position.y=0.1405; stage2.add(fairL); stage2.add(fairR);
  const shellL=new THREE.Mesh(ogive(RC*1.10,0.030,18,0.016,0,Math.PI), fairMat); shellL.castShadow=true; fairL.add(shellL);
  const shellR=new THREE.Mesh(ogive(RC*1.10,0.030,18,0.016,Math.PI,Math.PI), fairMat); shellR.castShadow=true; fairR.add(shellR);
  const capL=new THREE.Mesh(new THREE.CylinderGeometry(RC*1.10,RC*1.10,0.004,18,1,true,0,Math.PI), dark); capL.position.y=0.002; fairL.add(capL);
  const capR=new THREE.Mesh(new THREE.CylinderGeometry(RC*1.10,RC*1.10,0.004,18,1,true,Math.PI,Math.PI), dark); capR.position.y=0.002; fairR.add(capR);
  g.userData.fairL=fairL; g.userData.fairR=fairR; g.userData.fairMat=fairMat;
  // 芯级两台发动机构型（YF-77）
  [[-1],[1]].forEach(([s])=>{ const b=new THREE.Mesh(bellGeo(0.0016,0.0042,0.014,20), bell); b.position.set(s*RC*0.44,-0.007,0); b.castShadow=true; stage1.add(b);
    const turb=new THREE.Mesh(new THREE.SphereGeometry(0.0022,10,8), dark); turb.position.set(s*RC*0.44,-0.0015,0.0055); stage1.add(turb); });
  g.userData.height=0.185; g.userData.radius=RC; g.userData.stage1=stage1; g.userData.stage2=stage2; g.userData.stageSplit=0.113;
  return g;
}
// —— 4 台助推器（3.35m 直径，含头锥、尾裙、喷管）——
function buildBoosters(){
  const g=new THREE.Group();
  const BR=0.0056, BH=0.074, ORB=0.0140;         // 半径 / 柱段长 / 距轴心
  const skin=new THREE.MeshStandardMaterial({color:0xeceae4, roughness:.5, metalness:.16});
  const dark=new THREE.MeshStandardMaterial({color:0x4b5058, metalness:.78, roughness:.42});
  const bell=new THREE.MeshStandardMaterial({color:0x353a41, metalness:.9, roughness:.34, side:THREE.DoubleSide});
  [0,1,2,3].forEach(i=>{ const a=i*Math.PI/2+Math.PI/4;
    const b=new THREE.Group(); b.position.set(Math.cos(a)*ORB,0,Math.sin(a)*ORB); b.userData.dir=new THREE.Vector3(Math.cos(a),0,Math.sin(a));
    const body=new THREE.Mesh(new THREE.CylinderGeometry(BR,BR,BH,26), skin); body.position.y=BH/2; body.castShadow=true; body.receiveShadow=true; b.add(body);
    const nose=new THREE.Mesh(ogive(BR,0.0145,14,0.002), skin); nose.position.y=BH; nose.castShadow=true; b.add(nose);
    const skirt=new THREE.Mesh(new THREE.CylinderGeometry(BR*1.08,BR*1.12,0.007,24), dark); skirt.position.y=0.0015; skirt.castShadow=true; b.add(skirt);
    const bn=new THREE.Mesh(bellGeo(0.0014,0.0036,0.012,16), bell); bn.position.y=-0.007; b.add(bn);
    const ring=new THREE.Mesh(new THREE.CylinderGeometry(BR*1.01,BR*1.01,0.0014,24), dark); ring.position.y=BH*0.62; b.add(ring);
    const sepMotor=new THREE.Mesh(bellGeo(0.0006,0.0016,0.005,10), bell); sepMotor.position.set(0,BH*0.86,BR*0.9); sepMotor.rotation.x=Math.PI*0.5; b.add(sepMotor);
    g.add(b); });
  g.userData.orb=ORB;
  return g;
}
function buildChange(){
  const g=new THREE.Group();
  const gold=new THREE.MeshStandardMaterial({map:goldTex(), metalness:.72, roughness:.42, bumpMap:mliBump(), bumpScale:0.0012});
  const metal=new THREE.MeshStandardMaterial({color:0xb9bec7, metalness:.85, roughness:.32});
  const dark=new THREE.MeshStandardMaterial({color:0x53585f, metalness:.8, roughness:.4});
  const solar=new THREE.MeshStandardMaterial({map:solarTex(), metalness:.35, roughness:.55, side:THREE.DoubleSide});
  const svc=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.045,0.05), gold); svc.position.y=0.045; svc.castShadow=true; g.add(svc);
  // 天线组（收拢时贴在星体侧后方，入轨后抬起）
  const dishPivot=new THREE.Group(); dishPivot.position.set(0,0.062,0); g.add(dishPivot);
  const dish=new THREE.Mesh(dishGeo(0.024,0.008,28), new THREE.MeshStandardMaterial({color:0xd8dce2, metalness:.55, roughness:.28, side:THREE.DoubleSide}));
  dish.position.set(0,0.014,0); dish.castShadow=true; dishPivot.add(dish);
  const feed=new THREE.Mesh(new THREE.ConeGeometry(0.0035,0.006,10), dark); feed.position.set(0,-0.0445,0); dishPivot.add(feed);
  const feedRod=new THREE.Mesh(new THREE.CylinderGeometry(0.0009,0.0009,0.010,8), metal); feedRod.position.set(0,-0.050,0); dishPivot.add(feedRod);
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.0016,0.0016,0.024,8), metal); mast.position.set(0,0.002,0); dishPivot.add(mast);
  const omni=[];
  for(let i=0;i<2;i++){ const t=(i?1:-1)*0.012; const pv=new THREE.Group(); pv.position.set(t,0.062,0.012); dishPivot.add(pv);
    const rod=new THREE.Mesh(new THREE.CylinderGeometry(0.0006,0.0006,0.018,6), metal); rod.position.y=0.008; pv.add(rod);
    const tip=new THREE.Mesh(new THREE.SphereGeometry(0.0016,8,6), metal); tip.position.y=0.017; pv.add(tip); omni.push(pv); }
  // 太阳翼：铰链在星体两侧，发射时收拢贴体，入轨后展开（并带"从盒子里滑出"的伸缩感）
  const wings=[];
  [[-1],[1]].forEach(([sd])=>{ const pv=new THREE.Group(); pv.position.set(sd*0.028,0.045,0); pv.userData.s=sd; g.add(pv);
    const wing=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.0045,0.03), solar); wing.position.x=sd*0.034; wing.castShadow=true; pv.add(wing);
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(0.0016,0.0016,0.022,8), metal); arm.rotation.z=Math.PI/2; arm.position.set(sd*0.005,0,0); pv.add(arm);
    [[1,-1],[1,1]].forEach(([ex,ez])=>{ const fr=new THREE.Mesh(new THREE.BoxGeometry(0.080,0.0052,0.0016), dark);
      fr.position.set(sd*0.034,0,ez*0.0148); pv.add(fr);
      const fr2=new THREE.Mesh(new THREE.BoxGeometry(0.0016,0.0052,0.030), dark); fr2.position.set(sd*0.034+ex*0.040,0,0); pv.add(fr2); });
    wings.push(pv); });
  const st=new THREE.Mesh(new THREE.BoxGeometry(0.006,0.006,0.005), dark); st.position.set(0.016,0.062,0.014); g.add(st);   // 星敏感器
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4; const th=new THREE.Mesh(bellGeo(0.0012,0.0032,0.009,12), dark);
    th.position.set(Math.cos(a)*0.016,0.019,Math.sin(a)*0.016); g.add(th); }
  const lander=new THREE.Group(); lander.name='lander'; lander.position.y=-0.045;
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.042,0.034,0.042), gold); body.castShadow=true; body.receiveShadow=true; lander.add(body);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(0.044,0.004,0.044), metal); deck.position.y=0.019; deck.castShadow=true; lander.add(deck);
  const top=new THREE.Mesh(new THREE.ConeGeometry(0.022,0.028,12), gold); top.position.y=0.032; top.castShadow=true; lander.add(top);
  const pane=new THREE.Mesh(new THREE.BoxGeometry(0.026,0.012,0.0018), new THREE.MeshStandardMaterial({color:0x1b2a44, metalness:.5, roughness:.25, emissive:0x101c33, emissiveIntensity:.5}));
  pane.position.set(0,0.004,0.0215); lander.add(pane);
  const ring=new THREE.Mesh(new THREE.CylinderGeometry(0.023,0.023,0.004,16), dark); ring.position.y=0.016; lander.add(ring);
  // 展开的国旗（嫦娥着陆器最经典的画面元素）
  { const fm=new THREE.MeshStandardMaterial({map:flagTex(), roughness:.75, metalness:0, side:THREE.DoubleSide});
    const flag=new THREE.Mesh(new THREE.PlaneGeometry(0.019,0.0125), fm);
    flag.position.set(-0.0125,0.0165,0.0215); flag.rotation.y=-0.25; flag.castShadow=true; lander.add(flag);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.0007,0.0007,0.016,6), metal); pole.position.set(-0.0225,0.016,0.0215); lander.add(pole);
    const band=new THREE.Mesh(new THREE.BoxGeometry(0.0432,0.0022,0.0432), new THREE.MeshStandardMaterial({color:0xc9a53a, metalness:.6, roughness:.5}));
    band.position.y=0.0115; lander.add(band); }
  { const parts=[];
    for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4, cx=Math.cos(a), cz=Math.sin(a);
      member(parts, cx*0.019,-0.013,cz*0.019, cx*0.050,-0.052,cz*0.050, 0.0034);          // 主腿
      member(parts, cx*0.008,-0.004,cz*0.008, cx*0.036,-0.040,cz*0.036, 0.0022);          // 斜撑
      member(parts, cx*0.050,-0.052,cz*0.050, cx*0.030,-0.052,cz*0.030, 0.0024); }        // 横拉
    const legs=new THREE.Mesh(mergeGeometries(parts), metal); legs.castShadow=true; lander.add(legs);
    for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4;
      const foot=new THREE.Mesh(new THREE.CylinderGeometry(0.0072,0.0062,0.0026,14), metal);
      foot.position.set(Math.cos(a)*0.050,-0.0535,Math.sin(a)*0.050); foot.castShadow=true; lander.add(foot); } }
  const noz=new THREE.Mesh(bellGeo(0.004,0.011,0.02,16), dark); noz.position.y=-0.026; lander.add(noz);
  g.add(lander);
  g.userData.lander=lander; g.userData.svc=svc; g.userData.wings=wings; g.userData.dishPivot=dishPivot; g.userData.omni=omni;
  return g;
}
// —— 尾焰：贴图湍流焰芯（实心可读） + 加色外发光 + 喷口冲击环 ——
function buildPlume(sc=1,vacuum=false){
  const g=new THREE.Group();
  // 大气层内：实心橙白焰（亮天空下也要看得见）；真空：淡蓝白加色焰（真实姿态发动机几乎无烟）
  const core=new THREE.Mesh(new THREE.ConeGeometry((vacuum?0.008:0.015)*sc,(vacuum?0.075:0.115),24,1,true),
    vacuum ? new THREE.MeshBasicMaterial({map:flameTex(), transparent:true, opacity:.55, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, color:0xbfe0ff})
           : new THREE.MeshBasicMaterial({map:flameTex(), transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.NormalBlending, color:0xffffff}));
  core.position.y=(vacuum?-0.0375:-0.0575);
  const glow=new THREE.Mesh(new THREE.ConeGeometry((vacuum?0.020:0.030)*sc,(vacuum?0.10:0.14),20,1,true),
    new THREE.MeshBasicMaterial({map:glowTex(), transparent:true, opacity:(vacuum?0.38:0.55), depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, color:(vacuum?0x7fc0ff:0xff9a3c)}));
  glow.position.y=(vacuum?-0.045:-0.062);
  const ring=new THREE.Mesh(new THREE.CylinderGeometry(0.019*sc,0.013*sc,0.012,18,1,true),
    new THREE.MeshBasicMaterial({color:(vacuum?0xcfe6ff:0xffe0b0), transparent:true, opacity:.75, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending}));
  ring.position.y=-0.005;
  g.add(core); g.add(glow); g.add(ring);
  g.userData.core=core; g.userData.glow=glow; g.userData.ring=ring;
  g.traverse(o=>{ o.renderOrder=3; });
  g.visible=false; return g;
}
// —— 发射烟云（软云团粒子，可扩散可淡出）——
// 分离螺栓/小推力器的短促白烟
function buildBurst(){ const N=300, geo=new THREE.BufferGeometry(), arr=new Float32Array(N*3);
  for(let i=0;i<N;i++) arr[i*3+1]=-999;
  geo.setAttribute('position', new THREE.BufferAttribute(arr,3));
  const mat=new THREE.PointsMaterial({color:0xf7faff, size:0.011, map:blobTex(), transparent:true, opacity:0.95, depthWrite:false, sizeAttenuation:true, alphaTest:0.01});
  const pts=new THREE.Points(geo,mat); pts.visible=false; pts.userData={parts:[]}; pts.renderOrder=2; return pts; }
function buildSteam(){ const N=800, geo=new THREE.BufferGeometry(), arr=new Float32Array(N*3); geo.setAttribute('position',new THREE.BufferAttribute(arr,3));
  for(let i=0;i<N;i++) arr[i*3+1]=-999;
  const mat=new THREE.PointsMaterial({color:0xf4f7fa, size:0.105, map:blobTex(), transparent:true, opacity:0, depthWrite:false, sizeAttenuation:true, alphaTest:0.01});
  const pts=new THREE.Points(geo,mat); pts.visible=false; pts.userData={parts:[],N:800}; pts.renderOrder=2; return pts; }


export { mkTex, ease, softDot, buildLunarPatch, buildGround, buildTower, buildFacilities, buildRocket, buildBoosters, buildChange, buildPlume, buildBurst, buildSteam };
