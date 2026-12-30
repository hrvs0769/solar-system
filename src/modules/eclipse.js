// 日月食 · 双视图：左=清晰成因示意（月球轨道倾角→只有近交点才食），右=真实感模拟（亮色日月地+影锥+自动跳到真实日月食）
import * as THREE from 'three';
import { ModuleBase } from './module-base.js';
import { textureStore } from '../scene/texture-store.js';
import { searchEclipses, eclipseState, moonGeoScene } from '../sim/astro.js';
import { isKidMode } from '../ui/kid-mode.js';
import { dateToJd, fmtJdDate } from '../sim/timeutil.js';

const R_EARTH=0.03, R_MOON=0.012, R_MOON_ORBIT=0.12, R_SUN=0.05, SUN_DIST=0.42;
export function eclipseLabel({type,kind}){
  const names=type==='solar'?{total:'日全食',partial:'日偏食',annular:'日环食'}:{total:'月全食',partial:'月偏食',penumbral:'半影月食'};
  return names[kind]||'未知食相';
}


export class Eclipse extends ModuleBase {
  constructor(ctx){ super(ctx); }
  enter(){
    this.ctx.clock.setRate(1);
    this.scene=new THREE.Scene(); this.scene.background=new THREE.Color(0x070b16);
    this.cam=new THREE.PerspectiveCamera(50,1,0.001,20);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(R_EARTH,48,48), new THREE.MeshBasicMaterial({color:0x4f8fe0})); this.scene.add(this.earth);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(R_MOON,48,48), new THREE.MeshBasicMaterial({color:0xcfcfcf})); this.scene.add(this.moon);
    textureStore.surface('moon').then(t=>{ if(t){ this.moon.material.map=t; this.moon.material.needsUpdate=true; } });
    textureStore.surface('earth').then(t=>{ if(t){ this.earth.material.map=t; this.earth.material.needsUpdate=true; } });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(R_SUN,32,32), new THREE.MeshBasicMaterial({color:0xffd54a})); this.scene.add(this.sun);
    this.sunGlow = makeGlow(R_SUN); this.scene.add(this.sunGlow);
    this.umbraGeo = new THREE.ConeGeometry(0.028,0.55,32);
    this.moonShadow = new THREE.Mesh(this.umbraGeo, new THREE.MeshBasicMaterial({color:0x8899bb,transparent:true,opacity:0.32,depthWrite:false,side:THREE.DoubleSide})); this.scene.add(this.moonShadow);
    this.earthShadow = new THREE.Mesh(this.umbraGeo.clone(), new THREE.MeshBasicMaterial({color:0x8899bb,transparent:true,opacity:0.22,depthWrite:false,side:THREE.DoubleSide})); this.scene.add(this.earthShadow);
    this.earthShadow.scale.set(1.5,1,1.5);
    this.hitMark = new THREE.Mesh(new THREE.SphereGeometry(0.012,16,16), new THREE.MeshBasicMaterial({color:0xffe08a})); this.scene.add(this.hitMark); this.hitMark.visible=false;

    this._buildOverlay();
    this._buildSchematic();
    this._loadEvents();
    this._warmStart();
  }

  _buildSchematic(){
    const host=document.getElementById('module-overlay');
    const cv=document.createElement('canvas'); cv.id='ev-schematic'; cv.style.pointerEvents='none';
    this.sc=cv; host.insertBefore(cv, host.firstChild); this.sctx=cv.getContext('2d');
  }

  _buildOverlay(){
    const host=document.getElementById('module-overlay');
    host.innerHTML=`<div class="module-ctx open">
      <div class="evt-list open" id="evt-list" style="max-height:38vh;width:230px;top:60px;right:12px"></div>
      <div style="position:absolute;bottom:88px;left:14px;display:flex;gap:8px;flex-wrap:wrap">
        <div id="evt-lab" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;max-width:85vw">
          <button class="tc-btn" id="evt-toggle">成因实验</button>
          <label>食甚 ±6h <input type="range" id="evt-timeline" min="-360" max="360" value="0"></label>
          <button class="tc-btn" id="evt-peak">食甚</button>
          <label hidden>月球位置 <input id="evt-angle" type="range" max="360" value="0"></label>
          <label hidden>倾角 <input id="evt-tilt" type="range" max="8" value="5"><output>5°</output></label>
        </div>
        <button class="tc-btn" id="evt-back">返回全景</button>
      </div>
      <div style="position:absolute;top:64px;left:14px;display:none;background:var(--panel-solid);padding:12px 14px;border-radius:var(--radius);max-width:320px;z-index:3" id="evt-detail">
        <div id="evt-title" style="color:var(--accent);font-weight:600;margin-bottom:6px"></div>
        <div id="evt-meta" style="color:var(--muted);font-size:13px"></div>
        <div style="margin-top:8px;font-size:13px;line-height:1.6" id="evt-explain"></div>
      </div>
    </div>`;
    host.querySelector('#evt-back').addEventListener('click',()=>this.ctx.bus.emit('module.switch',{moduleId:'orbit-view'}));
    host.querySelector('#evt-peak').onclick=()=>this.selectEvent(this.events.indexOf(this._sel));
    this.lab=host.querySelector('#evt-lab');
    this.lab.firstElementChild.onclick=()=>this.setExperiment(!this.experiment);
    this.lab.querySelector('#evt-tilt').oninput=e=>this.lab.querySelector('output').textContent=e.target.value+'°';
    const tl=host.querySelector('#evt-timeline');
    tl.addEventListener('input',()=>{ if(this._sel){ this.ctx.clock.setRunning(false); this.ctx.clock.jump(this._sel.jd + Number(tl.value)/1440); } });
  }
  _loadEvents(){
    const now=dateToJd(new Date());
    this.events=searchEclipses(now-120, now+900);
    const list=document.getElementById('evt-list');
    list.innerHTML='<div style="color:var(--muted);margin-bottom:6px">近期日食月食（点某条跳到该次）</div>'+this.events.map((ev,i)=>`<div class="evt" data-i="${i}"><div class="kind">${ev.type==='solar'?'☀️':'🌕'} ${eclipseLabel(ev)}</div><div>${fmtJdDate(ev.jd)}</div></div>`).join('');
    list.querySelectorAll('.evt').forEach(el=>el.addEventListener('click',()=>this.selectEvent(+el.getAttribute('data-i'))));
  }
  _warmStart(){ const now=dateToJd(new Date()); let best=-1; this.events.forEach((ev,i)=>{ if(ev.jd>=now && (best<0||ev.jd<this.events[best].jd)) best=i; }); if(best>=0) this.selectEvent(best); }
  setExperiment(on){
    if(!!this.experiment===on) return;
    this.experiment=on;
    if(on) this.ctx.clock.lock(); else this.ctx.clock.unlock();
    const [button,timeline,peak,angle,tilt]=this.lab.children;
    timeline.hidden=peak.hidden=on;
    angle.hidden=tilt.hidden=!on;
    button.textContent=on?'返回事件':'成因实验';
    document.getElementById('evt-detail').style.display=on?'none':'block';
  }
  exit(){ this.setExperiment(false); this.disposeScene(this.scene); if(this.sc&&this.sc.parentNode) this.sc.parentNode.removeChild(this.sc); }
  selectEvent(i){
    const ev=this.events[i]; if(!ev) return null;
    this.setExperiment(false);
    this.ctx.clock.setRunning(false); this._sel=ev; this.ctx.clock.jump(ev.jd);
    const list=document.getElementById('evt-list');
    if(list) list.querySelectorAll('.evt').forEach(x=>x.classList.toggle('active',x.getAttribute('data-i')===String(i)));
    const d=document.getElementById('evt-detail');
    if(d){ d.style.display='block';
      document.getElementById('evt-title').textContent=`${ev.type==='solar'?'日食':'月食'}：${eclipseLabel(ev)}`;
      document.getElementById('evt-meta').textContent=`${fmtJdDate(ev.jd)}（本地日期）· 全球事件，未判断当地可见性`;
      document.getElementById('evt-explain').innerHTML = ev.type==='solar'
        ? '<span class="adult-only">月球在地球与太阳之间，挡住阳光，影子落在地球上（朔 + 靠近黄道交点）。</span>'
          + '<span class="kid-only">月球跑到太阳和地球中间，把太阳挡住了，它的影子落到地球上，白天就变黑了。</span>'
        : '<span class="adult-only">地球在太阳与月球之间，挡住阳光，影子落在月球上（望 + 靠近黄道交点）。</span>'
          + '<span class="kid-only">地球跑到太阳和月球中间，把照向月球的光挡住了，月球就变暗啦。</span>'; }
    const tl=document.getElementById('evt-timeline'); if(tl) tl.value=0;
    return ev;
  }

  update(dt){
    const jd=this.ctx.clock.jd;
    const st=eclipseState(jd);
    const slider=document.getElementById('evt-timeline');
    if(this._sel && slider && document.activeElement!==slider) slider.value=Math.round((jd-this._sel.jd)*1440);
    const sdir=new THREE.Vector3(st.sdir.x,st.sdir.y,st.sdir.z); this._sdir=sdir;
    const mdir=new THREE.Vector3(st.mdir.x,st.mdir.y,st.mdir.z);
    if(this.experiment){
      const a=Number(this.lab.querySelector('#evt-angle').value)*Math.PI/180;
      const t=Number(this.lab.querySelector('#evt-tilt').value)*Math.PI/180;
      sdir.set(1,0,0);
      mdir.set(Math.cos(a)*Math.cos(t),Math.cos(a)*Math.sin(t),-Math.sin(a));
      this.labTangent=new THREE.Vector3(-Math.sin(a)*Math.cos(t),-Math.sin(a)*Math.sin(t),-Math.cos(a));
      st.solar=mdir.x>Math.cos(Math.PI/120);
      st.lunar=mdir.x< -Math.cos(Math.PI/120);
    }
    this.sun.position.copy(sdir.clone().multiplyScalar(SUN_DIST)); this.sunGlow.position.copy(this.sun.position);
    const moonPos=mdir.clone().multiplyScalar(R_MOON_ORBIT); this.moon.position.copy(moonPos);
    this.moonShadow.position.copy(moonPos).addScaledVector(sdir,-0.275); this.moonShadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), sdir.clone().negate());
    this.earthShadow.position.copy(sdir).multiplyScalar(-0.275); this.earthShadow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), sdir.clone().negate());
    this.moonShadow.visible=st.solar;
    this.earthShadow.visible=st.lunar;
    this.hitMark.visible = st.solar || st.lunar;
    this.hitMark.position.copy(st.solar ? new THREE.Vector3(0,0,0) : moonPos);
    this._drawSchematic(sdir, mdir, st);
  }

  _drawSchematic(sdir, mdir, st){
    if(!this.sctx) return;
    if(typeof document!=='undefined' && document.body && document.body.classList.contains('mobile')) return; // 手机端不画桌面示意图
    const kid=isKidMode();
    const F12=kid?'15px sans-serif':'12px sans-serif', F13=kid?'16px sans-serif':'13px sans-serif', F14=kid?'17px sans-serif':'14px sans-serif';
    const cv=this.sc, w=cv.width, h=cv.height, g=this.sctx;
    g.clearRect(0,0,w,h); const bg=g.createLinearGradient(0,0,0,h); bg.addColorStop(0,'#0d1526'); bg.addColorStop(1,'#05080f'); g.fillStyle=bg; g.fillRect(0,0,w,h); g.fillStyle='#10182c'; g.fillRect(20,20,w-40,h-40);
    const cx=w*0.45, cy=h*0.6, R=Math.min(w,h)*0.10;
    g.fillStyle='#c8d2e2'; g.font=F14; g.textAlign='left';
    g.fillText(kid?'为什么不是每个月都有日食和月食？':'成因示意 · 为什么不是每月都发生日月食', 30, Math.max(kid?132:78, cy-R*3.4));
    g.save(); g.translate(cx,cy);
    const sunX=R*3.3, mOrbitR=R*1.8;
    // 黄道面
    g.setLineDash([6,5]); g.strokeStyle='rgba(255,213,74,.5)'; g.lineWidth=1.5;
    g.beginPath(); g.moveTo(-R*2.9,0); g.lineTo(sunX-R*0.6,0); g.stroke(); g.setLineDash([]);
    g.fillStyle='rgba(255,213,74,.7)'; g.font=F12; g.textAlign='center'; g.fillText('黄道面', -R*2.4, 16);
    // 太阳（带光晕）
    const sg=g.createRadialGradient(sunX,0,R*0.1, sunX,0,R*1.6); sg.addColorStop(0,'rgba(255,213,74,.9)'); sg.addColorStop(1,'rgba(255,213,74,0)');
    g.fillStyle=sg; g.beginPath(); g.arc(sunX,0,R*1.6,0,Math.PI*2); g.fill();
    g.beginPath(); g.arc(sunX,0,R*0.7,0,Math.PI*2); g.fillStyle='#ffd54a'; g.fill();
    g.fillStyle='#e8ecf5'; g.font=F12; g.fillText('太阳', sunX, R*0.95);
    // 日向固定在屏幕右方。用月球瞬时轨道平面投影轨迹和交点，放大离面高度。
    const along=sdir.clone().setY(0).normalize();
    const later=moonGeoScene(this.ctx.clock.jd+0.1);
    const tangent=new THREE.Vector3(later.x,later.y,later.z);
    tangent.addScaledVector(mdir,-tangent.dot(mdir)).normalize();
    if(this.experiment) tangent.copy(this.labTangent);
    const project=t=>[mOrbitR*(mdir.dot(along)*Math.cos(t)+tangent.dot(along)*Math.sin(t)),
      -mOrbitR*5*(mdir.y*Math.cos(t)+tangent.y*Math.sin(t))];
    g.beginPath();
    for(let i=0;i<=120;i++) g.lineTo(...project(i*Math.PI/60));
    g.strokeStyle='#879bbc'; g.stroke();
    const node=Math.atan2(-mdir.y,tangent.y);
    for(const t of [node,node+Math.PI]){
      g.fillStyle='#ff8080'; g.beginPath(); g.arc(...project(t),4,0,Math.PI*2); g.fill();
    }
    g.fillStyle='#4b8ed9'; g.beginPath(); g.arc(0,0,R*.52,0,Math.PI*2); g.fill();
    g.fillStyle='#fff'; g.fillText('地球',0,R*.8);
    const [x,y]=project(0);
    g.beginPath(); g.arc(x,y,R*.21,0,Math.PI*2); g.fillStyle='#d5dbe6'; g.fill();
    g.fillText('月球',x,y-R*.34);
    g.fillStyle='#c7d7ed'; g.font=F14;
    g.fillText(kid?'月球有时偏上，有时偏下，影子就会错开':'月球轨道侧视 · 高度放大 5 倍 · 红点为交点',0,-1.65*R);
    g.fillStyle='#ffce74';
    g.fillText(st.solar?'接近日食位置（示意）':st.lunar?'接近月食位置（示意）':'日、地、月尚未对齐（示意）',0,1.55*R);
    g.restore();
  }

  render(){
    const r=this.ctx.renderer, w=r.domElement.clientWidth, h=r.domElement.clientHeight;
    const portrait = h > w*1.05;
    const isMobile = typeof document!=='undefined' && document.body && document.body.classList.contains('mobile');
    if(isMobile){
      this.cam.aspect=w/h; this.cam.updateProjectionMatrix();
      const sdir=this._sdir||new THREE.Vector3(1,0,0);
      const up=new THREE.Vector3(0,1,0), right=sdir.clone(); right.y=0; if(right.lengthSq()<1e-6) right.set(1,0,0); right.normalize();
      const fwd=new THREE.Vector3().crossVectors(right,up).normalize();
      const lookDir=new THREE.Vector3().addScaledVector(right,-0.05).addScaledVector(fwd,-1).addScaledVector(up,0.34).normalize();
      const vHalf=(this.cam.fov*Math.PI)/360, hHalf=Math.atan(Math.tan(vHalf)*Math.max(w/h,0.2));
      const dist=Math.max(0.9, (SUN_DIST+R_MOON_ORBIT)*1.15/Math.tan(hHalf), (SUN_DIST+R_MOON_ORBIT)*1.15/Math.tan(vHalf));
      this.cam.position.copy(lookDir.multiplyScalar(dist)); this.cam.lookAt(0,0,0);
      r.setViewport(0,0,w,h); r.setScissorTest(false); r.autoClear=true; r.render(this.scene,this.cam);
      return;
    }
    if(this.sc && this.sctx){ const newW=portrait?w:Math.floor(w*0.5), newH=portrait?Math.floor(h*0.5):h;
      this.sc.style.position='absolute'; this.sc.style.left='0'; this.sc.style.top='0'; this.sc.style.width=newW+'px'; this.sc.style.height=newH+'px';
      if(this.sc.width!==newW||this.sc.height!==newH){ this.sc.width=newW; this.sc.height=newH; } }
    r.setScissorTest(true);
    const vpAspect = portrait?w/(h*0.5):(w*0.5)/h;
    this.cam.aspect=vpAspect; this.cam.updateProjectionMatrix();
    const vHalf=(this.cam.fov*Math.PI)/360, hHalf=Math.atan(Math.tan(vHalf)*Math.max(vpAspect,0.2));
    const dist=Math.max(0.9, (SUN_DIST+R_MOON_ORBIT)*1.15/Math.tan(hHalf), (SUN_DIST+R_MOON_ORBIT)*1.15/Math.tan(vHalf));
    const sdir=this._sdir||new THREE.Vector3(1,0,0);
    const up=new THREE.Vector3(0,1,0), right=sdir.clone(); right.y=0; if(right.lengthSq()<1e-6) right.set(1,0,0); right.normalize();
    const fwd=new THREE.Vector3().crossVectors(right,up).normalize();
    const lookDir=new THREE.Vector3().addScaledVector(right,-0.05).addScaledVector(fwd,-1).addScaledVector(up,0.34).normalize();
    this.cam.position.copy(lookDir.multiplyScalar(dist)); this.cam.lookAt(0,0,0);
    if(portrait){ r.setViewport(0,0,w,h*0.5); r.setScissor(0,0,w,h*0.5); r.render(this.scene,this.cam); }
    else { r.setViewport(w*0.5,0,w*0.5,h); r.setScissor(w*0.5,0,w*0.5,h); r.render(this.scene,this.cam); }
    r.setScissorTest(false);
  }
}

function makeGlow(radius){
  const geo=new THREE.SphereGeometry(radius*2.4,32,32);
  const mat=new THREE.ShaderMaterial({
    vertexShader:`varying vec3 vN; varying vec3 vView; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vView=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying vec3 vN; varying vec3 vView; void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vView))),2.0); gl_FragColor=vec4(vec3(1.0,0.7,0.3)*0.6, f*0.5); }`,
    side:THREE.BackSide, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending });
  return new THREE.Mesh(geo,mat);
}
