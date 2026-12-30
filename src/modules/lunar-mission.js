import * as hud from './mission-hud.js';
import * as camera from './mission-camera.js';
// 嫦娥奔月 · 独立电影模块：文昌微缩城地面发射 → 平地→球面 → 地球轨道 → 地月转移 → 绕月 → 月面观察着陆
// 自成一体的 missionScene + 电影比例，主线渲染切换，复用相机/贴图/HUD/弹窗。
import * as THREE from 'three';
import { mkTex, ease, softDot, buildLunarPatch, buildGround, buildTower, buildFacilities, buildRocket, buildBoosters, buildChange, buildPlume, buildBurst, buildSteam } from './mission-assets.js';
import { bus } from '../sim/bus.js';
import { textureStore } from '../scene/texture-store.js';
import { ModuleBase } from './module-base.js';
import { isKidMode } from '../ui/kid-mode.js';

import { RE,RM,MD,PARK,LUNAR_R,LUNAR_ORBITS,ORDER,DUR } from './mission-timeline.js';

export class LunarMission extends ModuleBase {
  constructor(ctx){
    super(ctx);
    this.active=false; this.phase='IDLE'; this.pt=0; this._built=false; this._scene=null;
    this._saved={ rate:-1, running:true, moonMode:null, controlsOn:true, labelsOn:true };
    this._cam={ pos:new THREE.Vector3(), tgt:new THREE.Vector3(), up:new THREE.Vector3(0,1,0) };
    this._closeup=true; this._inMoon=false;
    this._qaLock=false;                      // QA 定格拍摄：暂停推进 + 接管相机
    this._site=new THREE.Vector3(0,RE,0);   // 发射点(+Y 极)，月球在 +X
  }
  get scene(){ if(!this._scene) this._scene=new THREE.Scene(); return this._scene; }

  start(){ if(this.active) return; try{ this._doStart(); }catch(err){ console.error('mission start error', err); try{ this._teardown(); }catch(e){} } }
  _doStart(){
    const ctx=this.ctx;
    this.ctx.missionActive=true; document.body.classList.add('mission-active');
    this.paused=false;
    ctx.clock.lock();
    ctx.cameraRig.cancelFlight();
    this._saved.controlsOn=ctx.cameraRig.controls.enabled; ctx.cameraRig.controls.enabled=false;
    this._saved.labelsOn=ctx.orbitView.labelsVisible; if(this._saved.labelsOn) ctx.orbitView.toggleLabels();
    if(ctx.labelRenderer) this._labelDisp=ctx.labelRenderer.domElement.style.display, ctx.labelRenderer.domElement.style.display='none';
    ctx.camera.up.set(0,1,0);
    this.active=true;
    this._buildScene();
    hud.buildUi(this);
    this._setPhase('COUNTDOWN');
    bus.emit('mission.start'); this._syncBtn();
  }

  _buildScene(){
    const sc=this.scene, r=this.ctx.renderer;
    // —— 电影级渲染：ACES 色调映射 + 阴影贴图（退出时还原全局设置）——
    this._rset={ toneMapping:r.toneMapping, exposure:r.toneMappingExposure, shadow:r.shadowMap.enabled, type:r.shadowMap.type };
    r.toneMapping=THREE.ACESFilmicToneMapping; r.toneMappingExposure=1.05;
    r.shadowMap.enabled=true; r.shadowMap.type=THREE.PCFSoftShadowMap;

    // —— 太阳：平行光（地面与太空共用同一光源）+ 软阴影 ——
    this.sunDir=new THREE.Vector3(-0.78,0.56,-0.31).normalize();
    this.sun=new THREE.DirectionalLight(0xfff3e0, 2.9);
    this.sun.castShadow=true;
    const SM=((this.ctx.quality&&this.ctx.quality.tier&&this.ctx.quality.tier.id==='low')?512:2048);
    this.sun.shadow.mapSize.set(SM,SM);
    this.sun.shadow.bias=-0.00035; this.sun.shadow.normalBias=0.0018;
    this.sun.target.position.copy(this._site); sc.add(this.sun.target); sc.add(this.sun);
    this._shadowFit(this._site, 0.58, 60);
    sc.add(new THREE.HemisphereLight(0xbcd8ff, 0x4d4a3e, 0.5));
    sc.add(new THREE.AmbientLight(0xdfe9ff, 0.14));
    this.launchFill=new THREE.PointLight(0xffe9cc, 0.9, 2.4, 2); this.launchFill.position.set(-0.5,1.35,-0.9); sc.add(this.launchFill);
    this.moonFill=new THREE.PointLight(0xf2e8da, 2.1, 10, 2); this.moonFill.position.set(MD-2.5,1.6,1.4); sc.add(this.moonFill);

    // —— 天空：渐变 + 太阳光晕 + 地平线雾霭（升空后淡出为太空黑）——
    this.skyMat=new THREE.ShaderMaterial({
      uniforms:{ uA:{value:1}, uT:{value:0}, uCloud:{value:0.55}, uTop:{value:new THREE.Color(0x2f6fc8)}, uHor:{value:new THREE.Color(0xd6e6f2)}, uSun:{value:this.sunDir.clone()} },
      vertexShader:`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`uniform float uA; uniform float uT; uniform float uCloud; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; varying vec3 vP;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }
        float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p*=2.03; a*=0.5; } return v; }
        void main(){ vec3 d=normalize(vP); float h=clamp(d.y*0.5+0.5,0.0,1.0);
          vec3 c=mix(uHor,uTop,pow(h,1.25));
          float s=max(dot(d,normalize(uSun)),0.0);
          c+=vec3(1.0,0.94,0.80)*pow(s,320.0)*2.2;      // 太阳盘
          c+=vec3(1.0,0.88,0.70)*pow(s,14.0)*0.30;      // 光晕
          vec2 uv=d.xz/max(abs(d.y)+0.10,0.06)+vec2(uT*0.0035,uT*0.0012);
          float n=fbm(uv*1.35);
          float cl=smoothstep(0.46,0.80,n)*smoothstep(0.015,0.20,d.y)*uCloud;   // 云带
          vec3 cc=mix(vec3(0.86,0.89,0.93), vec3(1.0,1.0,1.0), pow(s,3.0));
          c=mix(c,cc,cl);
          c=mix(c,uHor,clamp(1.0-abs(d.y)*7.0,0.0,1.0)*0.55);  // 地平线雾霭
          gl_FragColor=vec4(c, uA); }`,
      side:THREE.BackSide, transparent:true, depthWrite:false });
    const sky=new THREE.Mesh(new THREE.SphereGeometry(70,40,24), this.skyMat); sky.name='sky'; sc.add(sky);

    // —— 地球（贴图 + 云层 + 大气边缘辉光）——
    this.earthGroup=new THREE.Group();
    const earth=new THREE.Mesh(new THREE.SphereGeometry(RE,80,80), new THREE.MeshStandardMaterial({color:0x27527f, roughness:.74, metalness:.02}));   // 贴图未就绪时先呈海洋蓝
    const clouds=new THREE.Mesh(new THREE.SphereGeometry(RE*1.006,64,64), new THREE.MeshStandardMaterial({color:0xffffff, transparent:true, opacity:.92, depthWrite:false, roughness:1}));
    this._loadTex('earth', t=>{ if(t&&earth.material){ earth.material.map=t; earth.material.color.set(0xffffff); earth.material.needsUpdate=true; } });
    try{ textureStore.clouds().then(t=>{ if(t){ clouds.material.map=t; clouds.material.alphaMap=t; clouds.material.needsUpdate=true; } }).catch(()=>{}); }catch(e){}
    const atmMat=new THREE.ShaderMaterial({
      uniforms:{ uA:{value:1}, uColor:{value:new THREE.Color(0x74b4ff)}, uSun:{value:this.sunDir.clone()} },
      vertexShader:`varying vec3 vN; varying vec3 vE; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vE=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader:`uniform float uA; uniform vec3 uColor; uniform vec3 uSun; varying vec3 vN; varying vec3 vE;
        void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vE))),2.4);
          float lit=clamp(dot(normalize(vN),normalize(uSun))*0.5+0.5,0.0,1.0);
          gl_FragColor=vec4(uColor, f*uA*0.62*(0.25+lit*lit*1.5)); }`,
      transparent:true, blending:THREE.AdditiveBlending, side:THREE.BackSide, depthWrite:false });
    const atm=new THREE.Mesh(new THREE.SphereGeometry(RE*1.045,48,32), atmMat);
    this.earthGroup.add(earth); this.earthGroup.add(clouds); this.earthGroup.add(atm);
    this.earthGroup.rotation.set(-Math.PI/2, 0, 0.30);   // 让发射点(世界+Y)落到中纬度海陆区，而不是北极冰盖
    this.earthGroup.visible=false; sc.add(this.earthGroup);
    this.earth=earth; this.earthClouds=clouds; this.atmMat=atmMat;

    // —— 月球（贴图 + 以亮度作凹凸，出真实环形山起伏）——
    const moon=new THREE.Mesh(new THREE.SphereGeometry(RM,72,72), new THREE.MeshStandardMaterial({color:0xdedbd3, roughness:.95, metalness:0}));
    moon.name='moon'; moon.position.set(MD,0,0); moon.receiveShadow=true; moon.castShadow=false;
    this._loadTex('moon', t=>{ if(t&&moon.material){ moon.material.map=t; moon.material.bumpMap=t; moon.material.bumpScale=0.02; moon.material.color.set(0xffffff); moon.material.needsUpdate=true; }
      // 着陆点近景同样用真实月面贴图（取南半球高地，环形山密集），分辨率≈5km/像素
      if(t) this._moonTexReady=true;
      if(t&&this.lunarPatch&&this.lunarPatch.userData.capMat){
        const cm=this.lunarPatch.userData.capMat, tc=this.track(t.clone());
        tc.needsUpdate=true; tc.wrapS=tc.wrapT=THREE.RepeatWrapping; tc.repeat.set(0.30,0.30); tc.offset.set(0.40,0.14);
        tc.anisotropy=8;
        cm.map=tc; cm.bumpMap=tc; cm.bumpScale=0.030; cm.needsUpdate=true;
      } });
    this.moon=moon; this.moonGroup=new THREE.Group(); this.moonGroup.visible=false; this.moonGroup.add(moon); sc.add(this.moonGroup);
    this.lunarPatch=buildLunarPatch(); sc.add(this.lunarPatch);
    this._moonTexReady=false;
    this._moonTimer=setTimeout(()=>{ if(!this._moonTexReady&&this.lunarPatch&&this.lunarPatch.userData.applyCraters) this.lunarPatch.userData.applyCraters(); }, 5000);

    // —— 环境反射（IBL）：程序化 equirect 天空（含阳光下光斑），金属才不会发黑 ——
    this._buildEnvMap(sc);

    // —— 发射场 ——
    this.siteGroup=new THREE.Group(); this.siteGroup.position.copy(this._site);
    this.ground=buildGround(); this.tower=buildTower(); this.facilities=buildFacilities();
    this.siteGroup.add(this.ground); this.siteGroup.add(this.tower); this.siteGroup.add(this.facilities);
    sc.add(this.siteGroup);
    // 地平线雾：地面段制造大气透视(远景融进雾霭)，升空后把 far 推远等于关闭
    this.fog=new THREE.Fog(0xcadcec, 1.2, 16.0); sc.fog=this.fog;

    // —— 星空（飞出海平面后显现，闪烁）——
    { const n=1200, pos=new Float32Array(n*3), ph=new Float32Array(n);
      for(let i=0;i<n;i++){ pos[i*3]=(Math.random()-.5)*90; pos[i*3+1]=(Math.random()-.5)*90; pos[i*3+2]=(Math.random()-.5)*90; ph[i]=Math.random()*6.283; }
      const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.BufferAttribute(pos,3)); sg.setAttribute('aPhase',new THREE.BufferAttribute(ph,1));
      this.starMat=new THREE.ShaderMaterial({ uniforms:{ uT:{value:0}, uA:{value:0} },
        vertexShader:`attribute float aPhase; uniform float uT; uniform float uA; varying float vB; void main(){ vB=(0.5+0.5*sin(uT*2.2+aPhase))*uA; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=2.4; gl_Position=projectionMatrix*mv; }`,
        fragmentShader:`varying float vB; void main(){ if(vB<=0.001) discard; gl_FragColor=vec4(vec3(0.86+0.14*vB)*vB, 1.0); }`, transparent:true, depthWrite:false });
      const stars=new THREE.Points(sg, this.starMat); stars.onBeforeRender=()=>{ this.starMat.uniforms.uT.value=performance.now()/1000; }; sc.add(stars);
      this.stars=stars; }

    // —— 火箭 / 助推器 / 嫦娥 / 尾焰 / 烟云 ——
    this.rocket=buildRocket(); this.boosters=buildBoosters(); this.change=buildChange();
    this.plumeR=buildPlume(); this.plumeC=buildPlume(1.0,true); this.steam=buildSteam(); this.burst=buildBurst();
    this.rocket.userData.stage1.add(this.plumeR);
    this.change.userData.lander.add(this.plumeC); this.plumeC.position.set(0,-0.030,0); this.plumeC.scale.setScalar(1.35);
    [this.rocket,this.boosters,this.change,this.steam,this.burst].forEach(o=>{ this.scene.add(o); });
    this.linePark=this._mkLine(k=>this._park(k*Math.PI*2), 0x7fd0ff);
    this.lineTransfer=this._mkLine(k=>this._transfer(k*Math.PI), 0xffd54a);
    this.lineLunar=this._mkLine(k=>this._lunar(k*Math.PI*2), 0x8fd0ff);
    // 地月转移"近快远慢"速度箭头（开普勒第二定律）
    this.speedArrows=new THREE.Group(); this.speedArrows.visible=false; this.scene.add(this.speedArrows);
    const a=(PARK+MD)/2;
    for(let i=0;i<7;i++){ const nu=Math.PI*i/6, r=this._transferR(nu);
      const p=this._transfer(nu);
      const dir=this._transfer(nu+0.03).sub(this._transfer(nu-0.03)).normalize();
      const sp=Math.sqrt(Math.max(0, 2/r - 1/a));
      this.speedArrows.add(new THREE.ArrowHelper(dir, p, 0.12+sp*0.42, 0xffb454, 0.045, 0.03));
    }
    this._built=true;
  }
  _buildEnvMap(sc){
    try{
      const r=this.ctx.renderer, W=256, H=128;
      const tex=mkTex(W,H,(g,w,h)=>{
        const sky=g.createLinearGradient(0,0,0,h);
        sky.addColorStop(0,'#04060c'); sky.addColorStop(0.45,'#0d1a33');
        sky.addColorStop(0.52,'#5f86b8'); sky.addColorStop(0.62,'#8fb0d4');
        sky.addColorStop(0.75,'#2c3648'); sky.addColorStop(1,'#0a0c11');
        g.fillStyle=sky; g.fillRect(0,0,w,h);
        const sd=this.sunDir;                                                     // 太阳方向 → equirect 坐标
        const u=Math.atan2(sd.z,sd.x)/(Math.PI*2)+0.5, v=Math.asin(Math.max(-1,Math.min(1,sd.y)))/Math.PI+0.5;
        const sx=u*w, sy=(1-v)*h;
        [[26,1],[10,0.85],[4,0.9]].forEach(([rad,k])=>{ const gr=g.createRadialGradient(sx,sy,0,sx,sy,rad);
          gr.addColorStop(0,`rgba(255,250,240,${k})`); gr.addColorStop(1,'rgba(255,240,220,0)');
          g.fillStyle=gr; g.beginPath(); g.arc(sx,sy,rad,0,7); g.fill(); });
      });
      tex.mapping=THREE.EquirectangularReflectionMapping; tex.colorSpace=THREE.SRGBColorSpace;
      const pm=new THREE.PMREMGenerator(r); pm.compileEquirectangularShader();
      this.envRT=pm.fromEquirectangular(tex);
      sc.environment=this.envRT.texture;
      if('environmentIntensity' in sc) sc.environmentIntensity=0.55;
      pm.dispose(); tex.dispose();
    }catch(e){ console.warn('env map failed', e); }
  }
  // 阴影相机适配：聚焦到某个中心、给定半径
  _shadowFit(center, radius, far=60){
    if(!this.sun) return;
    const c=this.sun.shadow.camera;
    c.left=-radius; c.right=radius; c.top=radius; c.bottom=-radius;
    c.near=0.5; c.far=far*2; c.updateProjectionMatrix();
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(this.sunDir, far);
    this.sun.target.updateMatrixWorld();
  }
  // 整组淡入淡出（共享材质，逐个 clone 避免互相影响）
  _fadeGroup(group, a){
    if(!group) return;
    group.visible=a>0.002;
    group.traverse(o=>{ if(!o.material) return; if(!o.userData._mt){ o.material=o.material.clone(); o.userData._mt=true; }
      o.material.transparent=true; o.material.opacity=a; o.material.depthWrite=a>0.985; });
  }
  _loadTex(key, cb){ const scene=this._scene; try{ textureStore.surface(key).then(t=>{ if(scene===this._scene) cb(t); }).catch(()=>{}); }catch(e){} }
  _stars(n){ const a=[]; for(let i=0;i<n;i++) a.push([(Math.random()-.5)*70,(Math.random()-.5)*70,(Math.random()-.5)*70]); return a; }

  _park(th){ return new THREE.Vector3(PARK*Math.cos(th), PARK*Math.sin(th), 0); }
  _mdApo(){ return MD - LUNAR_R; }   // 转移远地点 = 月球停泊轨道近侧
  _transferR(nu){ const A=(PARK+this._mdApo())/2, e=(this._mdApo()-PARK)/(this._mdApo()+PARK); return A*(1-e*e)/(1+e*Math.cos(nu)); }
  _transfer(nu){ const r=this._transferR(nu); return new THREE.Vector3(-r*Math.cos(nu), -r*Math.sin(nu), 0); }  // 近日点(-X)→远日点(+X,月球停泊轨); Y 取负与停泊轨道方向一致
  _kepler(M,e){ let E=M; for(let i=0;i<12;i++){ const f=E-e*Math.sin(E)-M, fp=1-e*Math.cos(E); if(Math.abs(f)<1e-9) break; E-=f/fp; } return E; }
  _nuFromM(M){ const e=(this._mdApo()-PARK)/(this._mdApo()+PARK); const E=this._kepler(M,e); return 2*Math.atan2(Math.sqrt(1+e)*Math.sin(E/2), Math.sqrt(1-e)*Math.cos(E/2)); }
  _lunar(la){ return new THREE.Vector3(MD,0,0).add(new THREE.Vector3(LUNAR_R*Math.cos(la), LUNAR_R*Math.sin(la), 0)); }
  _tangentPark(th){ return new THREE.Vector3(-Math.sin(th), Math.cos(th), 0).normalize(); }
  _tangentLunar(la){ return new THREE.Vector3(-Math.sin(la), Math.cos(la), 0).normalize(); }
  _mkLine(fn,color){
    const pts=[]; for(let i=0;i<=200;i++) pts.push(fn(i/200));
    const geo=new THREE.BufferGeometry().setFromPoints(pts); geo.setDrawRange(0,0);
    const l=new THREE.Line(geo, new THREE.LineBasicMaterial({color, transparent:true, opacity:0.6}));
    l.visible=false; this.scene.add(l); return l;
  }
  _reveal(line, frac){ if(line&&line.geometry) line.geometry.setDrawRange(0, Math.max(1, Math.floor(frac*201))); }

  _setPhase(p){ this.phase=p; this.pt=0; this._camEaseT=0; this._camEaseDur=0; this._enterPhase(p); }
  _enterPhase(p){
    if(p==='COUNTDOWN'){ this.rocket.visible=true; this.boosters.visible=true; this.change.visible=false; this.steam.visible=false; this.plumeR.visible=false; this.plumeC.visible=false;
      this._fairK=0; this._applyFairing(0);
      this._stageK=0; if(this.rocket&&this.rocket.userData){ this.rocket.userData.stage1.visible=true;
        this.rocket.userData.stage1.traverse(o=>{ if(o.material&&o.userData._mt){ o.material.opacity=1; o.material.transparent=false; } }); }
      this._applyStaging(0);
      if(this.boosters) this.boosters.children.forEach(b=>{ b.visible=true; b.position.set((b.userData.dir.x)*(this.boosters.userData.orb||0.014),0,(b.userData.dir.z)*(this.boosters.userData.orb||0.014)); b.rotation.set(0,0,0);
        b.children.forEach(c=>{ if(c.material&&c.userData._mt){ c.material.opacity=1; c.material.transparent=false; } }); });
      this.rocket.position.copy(this._site).add(new THREE.Vector3(0,0.006,0)); this._pointUp(this.rocket, new THREE.Vector3(0,1,0));
      this.boosters.position.copy(this.rocket.position); this.boosters.quaternion.copy(this.rocket.quaternion); this.boosters.userData.sep=null;
      this._hideLines(); }
    if(p==='IGNITION'){ this.plumeR.visible=true; this.steam.visible=true; this._spawnSteam(); }
    if(p==='LIFTOFF'){ this.plumeR.visible=true; this._boostSep=false;
      if(this.boosters){ this.boosters.visible=true; this.boosters.userData.sep=null; } }
    if(p==='SPHERE'){ this.plumeR.visible=true; }
    if(p==='STAGE_SEP'){ this.plumeR.visible=false; this._stageK=0; this._applyStaging(0); }
    if(p==='EARTH_ORBIT'){ this.change.visible=false; this.rocket.visible=true; if(this.boosters) this.boosters.visible=false; this.linePark.visible=true;
      // 绕地球开放手动视角，但延迟 1.2s 交接：先让导演机位平滑到位，避免进入瞬间硬切
      { const rp=this.rocket.position, out=rp.clone().normalize(), tan=new THREE.Vector3(0,0,1).cross(out).normalize();
        const dir=new THREE.Vector3().addScaledVector(out,0.30).addScaledVector(tan,-0.18).add(new THREE.Vector3(0,0,0.62));
        this._armFreeCam(this.rocket, dir, 0.71, 0.5, 6, 1.2); } }
    if(p==='DEPLOY'||p==='TRANSFER'){ if(this._freeCam){ const c=this.ctx.cameraRig.controls; if(c){ c.enabled=false; if(this._saveMinMax){ c.minDistance=this._saveMinMax.min; c.maxDistance=this._saveMinMax.max; } } this._freeCam=false; } }
    if(p==='TRANSFER'){ this.change.visible=true; this.lineTransfer.visible=true; this._reveal(this.lineTransfer,0); if(this.speedArrows) this.speedArrows.visible=true; this._transSepT=0; }
    if(p==='DEPLOY'){ this._freeArm=null; this.change.visible=true; this._applyDeploy(0);
      if(this.linePark) this.linePark.visible=false;   // 停泊轨道线会正好穿过主体，出舱段收起来
      if(this.rocket.userData.payl) this.rocket.userData.payl.visible=false; }
    if(p==='LOI'){ this.plumeC.visible=true; this.lineLunar.visible=true; this._reveal(this.lineLunar,0); if(this.speedArrows) this.speedArrows.visible=false; }
    if(p==='LUNAR_ORBIT'){ this.plumeC.visible=false; this._lam=0; this._reveal(this.lineLunar,0); this.lineTransfer.visible=false;
      // 绕月期间同样开放拖动观察（与绕地球一致）
      const out=this.change.position.clone().sub(new THREE.Vector3(MD,0,0)).normalize();
      this._armFreeCam(this.change, new THREE.Vector3(out.x*0.40, out.y*0.40+0.22, 0.52), 0.72, 0.12, 1.6, 1.0); }
    if(p==='LANDING'){ this._freeArm=null; if(this._freeCam){ const c=this.ctx.cameraRig&&this.ctx.cameraRig.controls;
        if(c){ c.enabled=false; if(this._saveMinMax){ c.minDistance=this._saveMinMax.min; c.maxDistance=this._saveMinMax.max; } } this._freeCam=false; }
      this._detachLander(); this.plumeC.visible=true; if(this.plumeC) this.plumeC.scale.setScalar(0.8); this.lineLunar.visible=false; this.linePark.visible=false; }
    if(p==='LANDED'){ this.plumeC.visible=false; this._freeTargetObj=this.change.userData.lander; this._showSuccess(); }
  }
  _hideLines(){ [this.linePark,this.lineTransfer,this.lineLunar].forEach(l=>{ if(l){ l.visible=false; if(l.geometry) l.geometry.setDrawRange(0,0); } }); if(this.speedArrows) this.speedArrows.visible=false; }
  _fadeWenchang(a){ this._fadeGroup(this.siteGroup, Math.max(0,Math.min(1,a))); }
  // 自由视角延迟交接：先由导演机位平滑到位(at 秒后)，再启用手动控制，避免进入瞬间硬切
  _armFreeCam(obj, dir, dist, minD, maxD, at=1.0){ this._freeArm={ obj, dir:dir.clone().normalize(), dist, min:minD, max:maxD, at }; }
  _tryArmFreeCam(){
    const a=this._freeArm; if(!a||this._freeCam) return;
    if(this.pt<a.at) return;
    const c=this.ctx.cameraRig&&this.ctx.cameraRig.controls; if(!c){ this._freeArm=null; return; }
    if(!this._saveMinMax) this._saveMinMax={ min:c.minDistance, max:c.maxDistance };
    c.minDistance=a.min; c.maxDistance=a.max;
    a.obj.getWorldPosition(c.target);
    this.ctx.camera.position.copy(c.target).addScaledVector(a.dir, a.dist);
    c.enabled=true; this._freeCam=true; this._freeTargetObj=a.obj; this._freeArm=null;
  }
  // —— 嫦娥展开：太阳翼从贴体转出并伸出，天线抬起 ——
  _applyDeploy(a){
    const u=this.change&&this.change.userData; if(!u||!u.wings) return;
    const t=Math.max(0,Math.min(1,a));
    const wing=Math.max(0,Math.min(1,t/0.65)), ext=Math.max(0,Math.min(1,(t-0.15)/0.85));
    u.wings.forEach(pv=>{ const sd=pv.userData.s||1;
      pv.rotation.z=-sd*Math.PI*0.5*(1-wing);
      pv.scale.x=0.34+0.66*ext; });
    if(u.dishPivot) u.dishPivot.rotation.x=-1.30*(1-Math.max(0,Math.min(1,(t-0.25)/0.75)));
    if(u.omni) u.omni.forEach((o,i)=>{ o.rotation.z=(i?1:-1)*1.25*(1-Math.max(0,Math.min(1,(t-0.35)/0.65))); });
  }
  // —— 整流罩分离（SPHERE 中后段两瓣对开并落后淡出）——
  _applyFairing(a){
    const u=this.rocket&&this.rocket.userData; if(!u||!u.fairL) return;
    const open=Math.min(1,a/0.55), drift=Math.max(0,(a-0.34)/0.66);
    u.fairL.rotation.z=-open*1.0; u.fairR.rotation.z=open*1.0;
    const dx=open*0.012;
    u.fairL.position.set(-dx, 0.1405-drift*0.30, -drift*0.020);
    u.fairR.position.set( dx, 0.1405-drift*0.30,  drift*0.020);
    const vis=a<0.985; u.fairL.visible=vis; u.fairR.visible=vis;
  }
  _updateFairing(k){
    const idx=ORDER.indexOf(this.phase);
    let target=0;
    // 真实顺序：助推器分离(STAGE_SEP) → 出大气层后抛整流罩(EARTH_ORBIT 前段) → 入轨
    if(this.phase==='EARTH_ORBIT') target=Math.max(0,Math.min(1,(k-0.26)/0.30));
    else if(idx>ORDER.indexOf('EARTH_ORBIT')) target=1;
    if(target>(this._fairK||0)+1e-4){ this._fairK=target; this._applyFairing(target); }
  }
  // —— 助推器分离：升空途中触发，之后跨阶段持续更新 ——
  _startBoosterSep(){
    if(!this.boosters) return;
    this.boosters.userData.sep={t:0};
    const rp=this.rocket.position, orb=this.boosters.userData.orb||0.0140;
    [0,1,2,3].forEach(i=>{ const ang=i*Math.PI/2+Math.PI/4;
      this._spawnBurst(rp.clone().add(new THREE.Vector3(Math.cos(ang)*orb, 0.010, Math.sin(ang)*orb)), 60, 0.26); });
  }
  _updateBoosters(dt){
    const sep=this.boosters&&this.boosters.userData?this.boosters.userData.sep:null;
    if(!sep||!this.boosters.visible) return;
    // 定格自检(dt=0)时直接推进到"分离中"的状态，否则截图里看不出分离动作
    if(this._qaLock) dt=Math.max(0, 1.1-sep.t);
    sep.t+=dt; const t=sep.t;
    this.boosters.position.copy(this.rocket.position); this.boosters.quaternion.copy(this.rocket.quaternion);
    const orb=(this.boosters.userData.orb||0.0140);
    this.boosters.children.forEach((b,i)=>{ const d=b.userData.dir||new THREE.Vector3(1,0,0);
      b.position.set(d.x*orb,0,d.z*orb)
        .addScaledVector(d, t*0.085 + t*t*0.02)
        .add(new THREE.Vector3(0, -t*t*0.055, 0));
      b.rotation.set(t*2.6*(i%2?1:-1), t*1.7, t*3.3*(i<2?1:-1));
      const f=Math.max(0, 1-Math.max(0,t-1.7)*0.85);
      b.children.forEach(c=>{ if(c.material){ if(!c.userData._mt){ c.material=c.material.clone(); c.userData._mt=true; }
        c.material.transparent=true; c.material.opacity=f; } });
      if(f<=0) b.visible=false; });
    if(t>3.6) this.boosters.visible=false;
  }
  // —— 一级分离（STAGE_SEP）：上面级留在原点，一级落后并淡出 ——
  _applyStaging(a){
    const u=this.rocket&&this.rocket.userData; if(!u||!u.stage1) return;
    const split=u.stageSplit||0.113;
    const slide=Math.min(1,a/0.45), drift=Math.max(0,(a-0.30)/0.70);
    u.stage2.position.y=-split*slide;                       // 上面级滑到原点(任务坐标随之稳定)
    u.stage1.position.set(drift*0.010, -drift*0.34, 0);
    u.stage1.rotation.z=drift*0.10;
    if(drift>0){ const f=Math.max(0,1-Math.max(0,drift-0.42)*1.5);
      u.stage1.traverse(o=>{ if(o.material){ if(!o.userData._mt){ o.material=o.material.clone(); o.userData._mt=true; }
        o.material.transparent=true; o.material.opacity=f; } });
      u.stage1.visible=f>0.01; }
  }
  _updateStaging(k){
    const idx=ORDER.indexOf(this.phase), ei=ORDER.indexOf('STAGE_SEP');
    let target=0;
    if(this.phase==='STAGE_SEP') target=Math.max(0,Math.min(1,(k-0.10)/0.55));
    else if(idx>ei) target=1;
    if(target>(this._stageK||0)+1e-4){ this._stageK=target; this._applyStaging(target); }
  }
  // —— 分离白烟粒子池 ——
  _spawnBurst(pos, n=70, speed=0.30){
    const pts=this.burst; if(!pts) return;
    const parts=pts.userData.parts;
    for(let i=parts.length-1;i>=0;i--) if(parts[i].life<=0) parts.splice(i,1);
    for(let i=0;i<n && parts.length<300;i++){
      const a=Math.random()*Math.PI*2, b=Math.acos(2*Math.random()-1), sp=speed*(0.35+Math.random());
      parts.push({ x:pos.x,y:pos.y,z:pos.z,
        vx:Math.sin(b)*Math.cos(a)*sp, vy:Math.cos(b)*sp*0.7+0.05, vz:Math.sin(b)*Math.sin(a)*sp, life:0.45+Math.random()*0.55 });
    }
    pts.visible=true;
  }
  _updateBurst(dt){
    const pts=this.burst; if(!pts||!pts.visible) return;
    const arr=pts.geometry.attributes.position.array, parts=pts.userData.parts;
    let alive=0;
    for(let i=0;i<parts.length;i++){ const p=parts[i]; p.life-=dt;
      if(p.life>0){ alive++; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; p.vx*=0.93; p.vy*=0.93; p.vz*=0.93;
        arr[i*3]=p.x; arr[i*3+1]=p.y; arr[i*3+2]=p.z; } else arr[i*3+1]=-999; }
    pts.geometry.attributes.position.needsUpdate=true;
    if(alive===0){ pts.visible=false; parts.length=0; }
  }
  _syncBoosters(){ if(!this.boosters||!this.boosters.visible) return; const sep=this.boosters.userData&&this.boosters.userData.sep; if(sep) return; this.boosters.position.copy(this.rocket.position); this.boosters.quaternion.copy(this.rocket.quaternion); }

  _pointUp(obj,dir){ if(!obj||!dir||dir.lengthSq()<1e-10) return; obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir.normalize()); }
  // 发射烟云：持续发射(点火后沿地面铺开) + 上升抬升 + 淡出
  _emitSteam(n){
    const pts=this.steam; if(!pts) return;
    const parts=pts.userData.parts, N=pts.userData.N||800;
    for(let i=parts.length-1;i>=0;i--) if(parts[i].life<=0) parts.splice(i,1);
    for(let i=0;i<n && parts.length<N;i++){
      const a=Math.random()*Math.PI*2, r=0.008+Math.random()*0.05;
      const sp=0.055+Math.random()*0.10;
      parts.push({ x:this._site.x+Math.cos(a)*r, y:RE+0.002+Math.random()*0.016, z:this._site.z+Math.sin(a)*r,
        vx:Math.cos(a)*sp, vy:0.012+Math.random()*0.055, vz:Math.sin(a)*sp, life:1.6+Math.random()*1.8, spin:Math.random()*6 });
    }
    pts.visible=parts.length>0;
  }
  _spawnSteam(){ this.steam.userData.parts.length=0; this._emitSteam(260); }
  _updateSteam(dt){
    const pts=this.steam; if(!pts||!pts.userData.parts) return;
    // 点火→升空前段持续喷水/排烟，升空后逐步停止
    let rate=0;
    if(this.phase==='IGNITION') rate=170;
    else if(this.phase==='LIFTOFF') rate=Math.max(0, 150-this.pt*30);
    if(rate>0 && !this._qaLock){ this._emitAcc=(this._emitAcc||0)+rate*dt; const n=Math.floor(this._emitAcc); if(n>0){ this._emitAcc-=n; this._emitSteam(n); } }
    if(!pts.visible) return;
    const arr=pts.geometry.attributes.position.array, parts=pts.userData.parts;
    let alive=0;
    for(let i=0;i<parts.length;i++){ const p=parts[i]; p.life-=dt;
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
      p.vy+=0.045*dt; p.vx*=0.988; p.vz*=0.988;
      if(p.life>0){ alive++; arr[i*3]=p.x; arr[i*3+1]=p.y; arr[i*3+2]=p.z; } else arr[i*3+1]=-999; }
    pts.geometry.attributes.position.needsUpdate=true;
    pts.material.opacity=Math.max(0, Math.min(0.9, alive/260*0.9));
    if(alive===0){ pts.visible=false; parts.length=0; }
  }
  _dust(pos){ if(!this._dustPts){ const n=60, g=new THREE.BufferGeometry(), a=new Float32Array(n*3); g.setAttribute('position',new THREE.BufferAttribute(a,3));
      this._dustPts=new THREE.Points(g, new THREE.PointsMaterial({color:0xccc4b0, size:0.014, map:softDot(), transparent:true, opacity:0.7, depthWrite:false, sizeAttenuation:true})); this.scene.add(this._dustPts); this._dustArr=a; this._dustN=n; }
    const a=this._dustArr; for(let i=0;i<this._dustN;i++){ a[i*3]=pos.x+(Math.random()-.5)*0.06; a[i*3+1]=pos.y+(Math.random())*0.04; a[i*3+2]=pos.z+(Math.random()-.5)*0.06; }
    this._dustPts.geometry.attributes.position.needsUpdate=true; }

  // —— QA 自检机位（供 scripts/vision-audit.mjs 做多角度定格拍摄；正常演示不触发）——
  togglePause(){
    if(this.phase==='LANDED') return;
    this.paused=!this.paused;
    document.getElementById('mission-pause').textContent=this.paused?'继续':'暂停';
  }
  seekPhase(offset){
    const i=Math.max(0,Math.min(ORDER.length-1,ORDER.indexOf(this.phase)+offset));
    const paused=this.paused;
    // 分离与着陆会改变模型父子关系，回看时从干净场景重放初始化步骤。
    this.cancel();
    this.start();
    this.qaGoto(ORDER[i],0);
    this.qaRelease();
    if(paused && this.phase!=='LANDED') this.togglePause();
  }
  qaGoto(phase, frac=0.5){
    if(!this.active) this.start();
    const ti=ORDER.indexOf(phase); if(ti<0) return null;
    this._qaLock=false;
    this._freeCam=false;
    const cc=this.ctx.cameraRig&&this.ctx.cameraRig.controls; if(cc) cc.enabled=false;
    // 依次"预热"到该阶段末态，保证轨道位置/落点等状态与真实流程一致
    for(let i=0;i<=ti;i++){
      const p=ORDER[i];
      this._setPhase(p);
      const f=(i===ti)?Math.max(0,Math.min(frac,0.995)):0.995;
      this.pt=(DUR[p]||1)*f;
      if(p==='TRANSFER') this._transSepT=this.pt;
      this.update(0);
    }
    // 预热过程会重新触发 _enterPhase(绕地球段会开启自由视角)，这里再关一次，
    // 否则 _updateCamera 会走自由视角分支提前 return，拍到的不是导演机位。
    this._freeCam=false; if(cc) cc.enabled=false;
    const d=camera.camDesired(this);            // 定格在该阶段导演机位
    this._cam.pos.copy(d.pos); this._cam.tgt.copy(d.tgt); this._cam.up.copy(d.up);
    camera.updateCamera(this,0);
    this._qaLock=true;
    return this.phase;
  }
  qaCam(pos, tgt, up){
    if(!this.active) return false;
    this._freeCam=false;
    const cc=this.ctx.cameraRig&&this.ctx.cameraRig.controls; if(cc) cc.enabled=false;
    this._cam.pos.set(pos[0],pos[1],pos[2]);
    this._cam.tgt.set(tgt[0],tgt[1],tgt[2]);
    if(up) this._cam.up.set(up[0],up[1],up[2]);
    camera.updateCamera(this,0);
    return true;
  }
  qaRelease(){ this._qaLock=false; }

  update(dt){
    if(!this.active) return;
    if(this.paused) return;
    if(this.sun?.shadow && this.ctx.quality?.tier.id==='low' && this.sun.shadow.mapSize.x>512){
      this.sun.shadow.dispose();
      this.sun.shadow.map=null;
      this.sun.shadow.mapSize.set(512,512);
    }
    if(this._qaLock) dt=0;
    this.pt+=dt;
    const dur=DUR[this.phase]||1, k=Math.min(this.pt/dur,1);
    const ke=ease(k);
    const site=this._site, up=new THREE.Vector3(0,1,0);
    this._updateSteam(dt);
    switch(this.phase){
      case 'COUNTDOWN': hud.setCountdown(this); this._syncBoosters(); break;
      case 'IGNITION': {
        this.rocket.position.copy(this._site).add(new THREE.Vector3(0, 0.006 + ke*0.07, 0));   // 点火即微微离地, 露出尾焰
        this._pointUp(this.rocket, up.clone());
        this._syncBoosters(); break; }
      case 'LIFTOFF': {
        // 先垂直飞起来：从点火结束处继续(不回到台上), 全程朝上, 不倾斜
        const p0=this._site.clone().add(new THREE.Vector3(0,0.076,0));
        const p1=new THREE.Vector3(0,PARK+0.28,0);
        this.rocket.position.copy(p0).lerp(p1, ke);
        this._pointUp(this.rocket, up.clone());
        this._syncBoosters();
        // 助推器在上升途中抛掉（不是入轨后才分离）
        if(!this._boostSep && k>0.55){ this._boostSep=true; this._startBoosterSep(); }
        break; }
      case 'SPHERE': {
        // 继续垂直(相机升高揭示球面), 快到末段才轻微开始向下转
        const top=new THREE.Vector3(0,PARK+0.28,0);
        this.rocket.position.copy(top).sub(new THREE.Vector3(0, ke*0.28, 0));   // 末段回到停泊轨道高度(衔接连续)
        this._pointUp(this.rocket, up.clone().lerp(new THREE.Vector3(1,0,0), Math.max(0,k-0.55)*0.7));
        this._fadeWenchang(Math.max(0, 1 - Math.min(this.pt/DUR.SPHERE,1)*1.1));   // 升空隐藏平地,只留球面
        this._syncBoosters(); break; }
      case 'STAGE_SEP': {
        // 一级分离：上面级继续上升，一级落后、翻滚、淡出（助推器已在升空段抛掉，仍在继续坠落）
        this.rocket.position.copy(new THREE.Vector3(0, PARK+0.28, 0));
        this._pointUp(this.rocket, up.clone());
        this._updateStaging(k);
        break; }
      case 'EARTH_ORBIT': {
        // 入轨转弯(前段从竖直逐步转向轨道切线) + 绕地球到 TLI 点
        const th=Math.PI/2 + k*(Math.PI/2 + Math.PI*2);
        this.rocket.position.copy(this._park(th));
        const turn=Math.min(k/0.16,1);
        this._pointUp(this.rocket, new THREE.Vector3(0,1,0).lerp(this._tangentPark(th), turn));
        this._reveal(this.linePark, k);
        break; }
      case 'DEPLOY': {
        // TLI 点(-X)：上面级分离 → 嫦娥从火箭顶部移出 → 太阳翼/天线展开 → 上面级落后淡出
        // 关键：上面级的"顶端"对齐 TLI 点，嫦娥就停在这个点上展开；上面级整体向后（-dir）退开并淡出，
        // 于是画面读起来是"火箭退场、嫦娥亮出翅膀"，而不是两者重叠穿模。
        const rp=this._park(Math.PI), dir=this._tangentPark(Math.PI);
        const back=0.145+ease(k)*0.60;
        this.rocket.position.copy(rp).addScaledVector(dir,-back);
        this._pointUp(this.rocket, dir.clone());
        this._applyDeploy(ease(Math.min(1,k/0.62)));                       // 展开在 62% 前完成
        this.change.position.copy(this._transfer(0));
        this._pointUp(this.change, dir.clone());
        const f=Math.max(0, 1-Math.max(0,(k-0.55))/0.45);                  // 后段淡出
        this.rocket.children.forEach(c=>{ if(c.material){ c.material.transparent=true; c.material.opacity=f; } });
        if(f<=0) this.rocket.visible=false;
        break; }
      case 'TRANSFER': {
        // 出舱完成，沿转移椭圆奔月（上面级已在 DEPLOY 段分离）
        const nu=this._nuFromM(Math.PI*ke);          // 平近点角 → 真近点角：近快远慢(与速度箭头一致)
        this.change.position.copy(this._transfer(nu));
        const nuP=Math.max(nu-0.02,0.001);
        const vel=this._transfer(nu).sub(this._transfer(nuP)).normalize();
        this._pointUp(this.change, vel);
        this._reveal(this.lineTransfer, k);
        break; }
      case 'LOI': {
        // 到达月球停泊轨近侧: 反向制动被月球"抓住", 并沿轨道缓缓滑入(不静止)
        this._lam=Math.PI + ease(k)*0.9;
        this.change.position.copy(this._lunar(this._lam));
        this._pointUp(this.change, this._tangentLunar(this._lam));
        break; }
      case 'LUNAR_ORBIT': {
        this._lam=Math.PI + 0.9 + k*Math.PI*2*LUNAR_ORBITS; this.change.position.copy(this._lunar(this._lam));
        this._pointUp(this.change, this._tangentLunar(this._lam));
        this._reveal(this.lineLunar, k);
        break; }
      case 'LANDING': {
        this._lam+=dt*0.5; this.change.position.copy(this._lunar(this._lam));
        this._pointUp(this.change, this._tangentLunar(this._lam));
        const lander=this.change.userData.lander, to=this._landSite.clone();   // 落点=当前轨道点正下方月面
        const dirDown=to.clone().sub(this._landerStart).normalize();
        const sepPos=this._landerStart.clone().addScaledVector(dirDown, ease(Math.min(this.pt/1.6,1))*0.09);  // 先与轨道器缓缓分离
        lander.position.copy(sepPos).lerp(to, Math.pow(k,0.88));   // 接近线性的下降(原 ease 两头慢，末段几乎看不出在动)
        this._pointUp(lander, this._landUp.clone());
        if(this.pt%0.08<dt) this._dust(lander.position);
        break; }
      case 'LANDED': {
        this._lam+=dt*0.4; this.change.position.copy(this._lunar(this._lam));
        this._pointUp(this.change, this._tangentLunar(this._lam));
        const lander=this.change.userData.lander;
        lander.position.copy(this._landSite); this._pointUp(lander, this._landUp.clone()); break; }
    }
    const i=ORDER.indexOf(this.phase);
    if(k>=1 && i>=0 && i<ORDER.length-1) this._setPhase(ORDER[i+1]);
    this._tryArmFreeCam();
    this._updateBoosters(dt);
    this._updateFlames(dt);
    this._updateStaging(k);
    this._updateFairing(k);
    this._updateBurst(dt);
    this._updateEnv();
    this._updateCamera(dt); this._updateHud();
  }

  // 尾焰流动 + 抖动（贴图偏移模拟高速燃气）
  _updateFlames(dt){
    const flick=(p)=>{
      if(!p||!p.visible) return; const ud=p.userData;
      if(ud.core&&ud.core.material&&ud.core.material.map){ const m=ud.core.material.map; m.offset.y=(m.offset.y+dt*2.2)%1; }
      if(ud.glow&&ud.glow.material&&ud.glow.material.map){ const m=ud.glow.material.map; m.offset.y=(m.offset.y+dt*1.3)%1; }
      const f=1+0.05*Math.sin(this.pt*47)+0.03*Math.sin(this.pt*83);
      if(ud.core) ud.core.scale.set(f,1+0.10*Math.sin(this.pt*61),f);
    };
    flick(this.plumeR); flick(this.plumeC);
  }

  // —— 环境：天空/星空/大气雾/地球月球可见性/阴影范围 ——
  _updateEnv(){
    const ph=this.phase;
    // 一级分离现在发生在上升段(仍在低空)，所以它也算"地面段"：天空仍是蓝的、发射场还在、雾还在
    const groundPh=(ph==='COUNTDOWN'||ph==='IGNITION'||ph==='LIFTOFF'||ph==='STAGE_SEP');
    const kS=Math.min(this.pt/DUR.SPHERE,1);
    let skyA=1;
    if(ph==='SPHERE') skyA=Math.max(0, 1-kS/0.80);
    else if(!groundPh) skyA=0;
    if(this.skyMat){ this.skyMat.uniforms.uA.value=skyA; this.skyMat.uniforms.uT.value=this._tEnv=(this._tEnv||0)+0.0; }
    if(this.skyMat) this.skyMat.uniforms.uT.value=performance.now()/1000;
    if(this.starMat) this.starMat.uniforms.uA.value=Math.max(0, 1-skyA*1.1);
    // 地球/月球：地面段隐藏；SPHERE 后半段地球淡入（同时地面淡出）；离开地球后才见月球
    // 地面淡出时地球已经完整可见（若给地球做透明度淡入，透明期会呈一颗黑球）
    const earthA=(ph==='SPHERE')?(kS>0.16?1:0)
      :(groundPh?0:1);
    if(this.earthGroup){ this.earthGroup.visible=earthA>0.01;
      if(this.earth&&this.earth.material){ this.earth.material.transparent=earthA<0.995; this.earth.material.opacity=earthA; }
      if(this.earthClouds){ this.earthClouds.material.opacity=0.92*earthA; }
      if(this.atmMat) this.atmMat.uniforms.uA.value=earthA; }
    const moonA=(ph==='COUNTDOWN'||ph==='IGNITION'||ph==='LIFTOFF')?0
      :(ph==='SPHERE'?Math.max(0,Math.min(1,(kS-0.62)/0.30)):1);
    if(this.moonGroup) this.moonGroup.visible=moonA>0.01;
    // 地面：SPHERE 中段淡出（让位给地球球面）
    if(this.siteGroup){ const sa=(ph==='SPHERE')?Math.max(0,1-Math.max(0,(kS-0.10))/0.36):(groundPh?1:0);
      if(Math.abs(sa-(this._siteA===undefined?1:this._siteA))>0.002||sa===0||sa===1){ this._siteA=sa; this._fadeGroup(this.siteGroup, sa); } }
    // 大气雾：地面段生效制造地平线雾霭；升空后随地面一起退场，太空段彻底关闭。
    // 注意 near 必须始终小于 far —— 否则 three 的 smoothstep 会饱和到 1，整幅画面被雾色糊掉。
    if(this.fog){
      const gf = groundPh ? 1 : (ph==='SPHERE' ? Math.max(0, 1-kS/0.55) : 0);
      if(gf>0.001){ this.fog.near=1.2; this.fog.far=16.0+(1-gf)*1e6; }
      else { this.fog.near=1e6; this.fog.far=1e6+1; }
    }
    // 阴影范围跟随主体：发射场(小) → 绕地球(中) → 月球着陆(小)
    if(this.sun){ let c=this._site, r=0.58, far=60;
      if(groundPh){ c=this._site; r=0.58; far=60; }
      else if(ph==='SPHERE'||ph==='EARTH_ORBIT'||ph==='STAGE_SEP'){ c=new THREE.Vector3(0,0,0); r=2.6; far=30; }
      else if(ph==='TRANSFER'||ph==='LOI'||ph==='LUNAR_ORBIT'){ c=new THREE.Vector3(MD,0,0); r=1.2; far=30; }
      else if(ph==='LANDING'||ph==='LANDED'){ c=(this._landSite||new THREE.Vector3(MD,0,0)); r=0.55; far=30; }
      if(!this._shKey||this._shKey!==ph){ this._shKey=ph; this._shadowFit(c,r,far); } }
  }

  // —— 分镜导演 ——
  render(){ const ctx=this.ctx; const w=ctx.renderer.domElement.clientWidth, h=ctx.renderer.domElement.clientHeight; ctx.renderer.setViewport(0,0,w,h); ctx.renderer.setScissor(0,0,w,h); ctx.renderer.render(this.scene, ctx.camera); }

  _camDesired(){ return camera.camDesired(this); }
  _updateCamera(dt){ camera.updateCamera(this,dt); }
  _updateHud(){ hud.updateHud(this); }
  _detachLander(){ const ch=this.change, lander=ch.userData.lander; const wp=lander.getWorldPosition(new THREE.Vector3());
    const mc=new THREE.Vector3(MD,0,0);
    this._landUp=wp.clone().sub(mc).normalize();                                 // 月面"上"方向(背离月心)
    this._landSite=mc.clone().addScaledVector(this._landUp, RM+0.045);           // 落点(着陆器原点, 腿刚好触地)
    this._landTangent=this.sunDir.clone().addScaledVector(this._landUp,-this.sunDir.dot(this._landUp)).normalize();  // 向阳侧切向
    ch.remove(lander); this.scene.add(lander); lander.position.copy(wp);   // 尾焰已挂在着陆器上，随它一起分离
    this._landerStart=wp.clone();
    if(this.lunarPatch){
      // 让球冠的 UV 极点偏离着陆点约 38°：否则极点处的贴图压缩会在落点周围拉出放射状条纹
      const side=new THREE.Vector3().crossVectors(this._landUp,this._landTangent).normalize();
      const pole=this._landUp.clone().multiplyScalar(Math.cos(0.66)).addScaledVector(side,Math.sin(0.66)).normalize();
      const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), pole);
      this.lunarPatch.position.copy(mc); this.lunarPatch.quaternion.copy(q); this.lunarPatch.visible=true; } }
  _showSuccess(){
    if(document.getElementById('mission-success')) return;
    const kid=isKidMode();
    const d=document.createElement('div'); d.id='mission-success';
    d.innerHTML=`<div id="mission-success-mask" style="position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:80;display:flex;align-items:center;justify-content:center">
      <div style="background:#0c1224;border:1px solid rgba(255,180,84,.4);border-radius:14px;padding:26px 30px;text-align:center;max-width:88vw">
        <div style="font-size:44px">🌕</div><h3 style="color:#ffb454;margin:10px 0 6px;font-size:20px">${kid?'到月球啦！':'登陆月球成功'}</h3>
        <p style="color:#9aa7bd;font-size:14px;margin-bottom:14px">${kid?'嫦娥稳稳地停在了月球上，我们成功啦。':'嫦娥已安全着陆月球。'}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button id="mission-ok" style="padding:10px 22px;border-radius:10px;border:none;background:#ffb454;color:#1a1208;font-size:15px;cursor:pointer;font-weight:600">${kid?'再看看月球':'继续看月面'}</button>
          <button id="mission-exit" style="padding:10px 22px;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#cfd8e6;font-size:15px;cursor:pointer">退出演示</button>
        </div>
        <div style="color:#7f8ea6;font-size:12px;margin-top:10px">关闭后可以拖动鼠标 360° 观察月面与着陆器</div>
      </div></div>`;
    document.body.appendChild(d);
    // 主按钮/点背景：只关弹窗，留在月面继续看；退出留给"退出演示"或 HUD 上的按钮
    const stay=()=>{ this._closeSuccess(); this._stayOnSurface(); };
    document.getElementById('mission-ok').addEventListener('click',stay);
    document.getElementById('mission-exit').addEventListener('click',()=>this.finish());
    document.getElementById('mission-success-mask').addEventListener('click',(e)=>{ if(e.target && e.target.id==='mission-success-mask') stay(); });
  }
  _closeSuccess(){ const el=document.getElementById('mission-success'); if(el) el.remove(); }
  // 把月面观察相机放回默认机位（着陆器在画面中、月面弧线在下方）
  _resetSurfaceView(){
    const c=this.ctx.cameraRig&&this.ctx.cameraRig.controls; if(!c) return;
    const lander=this.change&&this.change.userData&&this.change.userData.lander;
    const tgt=lander?lander.getWorldPosition(new THREE.Vector3()):(this._landSite||new THREE.Vector3(MD-RM,0,0));
    c.target.copy(tgt);
    this.ctx.camera.position.copy(tgt)
      .addScaledVector(this._landUp||new THREE.Vector3(-1,0,0), 0.05)
      .addScaledVector(this._landTangent||new THREE.Vector3(0,0,1), 0.28);
    c.update();
  }
  // 弹窗关闭后：留在着陆画面上，并允许拖动观察月面/着陆器
  _stayOnSurface(){
    const b=document.getElementById('mission-stop'); if(b) b.textContent='⏹ 退出演示';
    const hint=document.getElementById('mission-hint'); if(hint) hint.style.display='block';
    const rb=document.getElementById('mission-reset');
    if(rb){ rb.style.display='inline-block'; rb.onclick=()=>this._resetSurfaceView(); }
    const p=document.getElementById('mission-phase'); if(p) p.textContent=isKidMode()?'在月球上玩一玩':'已在月面 · 可自由观察';
    const sub=document.getElementById('mission-sub'); if(sub) sub.textContent='拖动旋转 · 滚轮缩放 · 右键平移 · 点「退出演示」结束';
    const c=this.ctx.cameraRig&&this.ctx.cameraRig.controls;
    if(c&&!this._freeCam){
      if(!this._saveMinMax) this._saveMinMax={ min:c.minDistance, max:c.maxDistance };
      c.minDistance=0.03; c.maxDistance=3.2;   // 可以贴到着陆器看细节，也能拉远看整颗月球
      const lander=this.change&&this.change.userData&&this.change.userData.lander;
      this._freeTargetObj=lander||this.rocket;
      lander.getWorldPosition(c.target);
      this.ctx.camera.position.copy(c.target).addScaledVector(this._landUp,-0.01).addScaledVector(this._landTangent,0.26);
      c.enabled=true; this._freeCam=true;
    }
  }
  _syncBtn(){ const st=document.getElementById('mission-stop'); if(st&&this.phase!=='LANDED') st.textContent='⏹ 停止任务';
    const b=document.getElementById('vt-mission'); if(b) b.textContent=this.active?'⏹ 停止任务':'🚀 嫦娥奔月'; const mb=document.getElementById('m-mission'); if(mb) mb.textContent=this.active?'⏹':'🚀'; }

  finish(){ this._teardown(); bus.emit('toast',{text:'嫦娥奔月演示完成',level:'ok'}); }
  cancel(){ this._teardown(); }
  _teardown(){
    const ctx=this.ctx, wasActive=this.active;
    ctx.clock.unlock?.();
    if(this._saved.labelsOn&&ctx.orbitView&&!ctx.orbitView.labelsVisible) ctx.orbitView.toggleLabels();
    if(ctx.labelRenderer) ctx.labelRenderer.domElement.style.display=this._labelDisp==='none'?'none':'';
    if(ctx.cameraRig&&ctx.cameraRig.controls){ ctx.cameraRig.controls.enabled=this._saved.controlsOn!==false; if(this._saveMinMax){ ctx.cameraRig.controls.minDistance=this._saveMinMax.min; ctx.cameraRig.controls.maxDistance=this._saveMinMax.max; } }
    this._freeCam=false; this._freeTargetObj=null; this._freeArm=null;
    ctx.camera.up.set(0,1,0);
    if(wasActive&&ctx.cameraRig&&ctx.cameraRig.reset) ctx.cameraRig.reset();
    clearTimeout(this._moonTimer);
    this.disposeResources();
    this.sun?.shadow?.dispose();
    this.disposeScene(this._scene); this._scene=null;
    // 还原全局渲染设置（色调映射/阴影），避免影响其它模块
    if(this._rset){ const r=ctx.renderer; r.toneMapping=this._rset.toneMapping; r.toneMappingExposure=this._rset.exposure;
      r.shadowMap.enabled=this._rset.shadow; r.shadowMap.type=this._rset.type; this._rset=null; }
    this._shKey=null; this._siteA=undefined;
    this.rocket=this.change=this.ground=this.tower=this.facilities=this.siteGroup=null;
    this.earthGroup=this.moonGroup=this.earth=this.moon=this.stars=this.sun=this.fog=null;
    if(this.envRT){ try{ this.envRT.dispose(); }catch(e){} this.envRT=null; }
    this.linePark=this.lineTransfer=this.lineLunar=null;
    this.boosters=this.steam=this.plumeR=this.plumeC=this.speedArrows=this.skyMat=null;
    this.launchFill=this.moonFill=null;
    this._dustPts=this._dustArr=null;
    this._transSepT=undefined; this._inMoon=false; this._saveMinMax=null; this._landerStart=null; this._qaLock=false;
    ['mission-hud','mission-success'].forEach(id=>{ const el=document.getElementById(id); if(el) el.remove(); });
    document.body.classList.remove('mission-active'); this.ctx.missionActive=false;
    this.active=false; this.phase='IDLE'; this.pt=0; this._built=false;
    this._syncBtn(); bus.emit('mission.end');
  }
}
