import { composeShot } from './ui/screenshot.js';
import { showSizes } from './ui/compare.js';
import { createSwitcher, startLoop } from './sim/modules.js';
// 手机端主控：复用同一天文/场景/教学核心，重做为触屏 + 竖屏交互
import * as THREE from 'three';
import './mobile/mobile.css';
import { bus } from './sim/bus.js';
import { Clock, RATES, RATE_LABELS } from './sim/clock.js';
import { CameraRig } from './sim/camera.js';
import { Quality, TIERS } from './sim/quality.js';
import { textureStore } from './scene/texture-store.js';
import * as astro from './sim/astro.js';
import { BODIES, FOCUS_INDEX, LUNA, bodyColor } from './config.js';
import { buildSystem } from './scene/build-system.js';
import { createLabelRenderer } from './scene/labels.js';
import { OrbitView } from './modules/orbit-view.js';
import { MoonPhases } from './modules/moon-phases.js';
import { Eclipse, eclipseLabel } from './modules/eclipse.js';
import { Satellite } from './modules/satellite.js';
import { LunarMission } from './modules/lunar-mission.js';
import { fmtJdLocal, jdToDate, dateToJd } from './sim/timeutil.js';
import { bodyFacts } from './ui/info-panel.js';
import { initKidMode } from './ui/kid-mode.js';
import { listBookmarks, saveCurrentBookmark, applyBookmark } from './ui/bookmarks.js';
import { initVoice } from './ui/speech.js';
import { guardWebGL } from './ui/gl-guard.js';
import { KEYS } from './config.js';

const q = id => document.getElementById(id);

function webgl2(){ try{ const c=document.createElement('canvas'); return !!c.getContext('webgl2'); }catch(e){ return false; } }

async function boot(){
  if(!webgl2()){ document.body.innerHTML='<div style="padding:60px;text-align:center;color:#e8ecf5;font-family:sans-serif"><h2>无法启动 3D 场景</h2><p style="margin-top:12px;color:#9aa7bd">请使用支持 WebGL2 的较新手机浏览器（Chrome/Safari）。</p></div>'; return; }

  const renderer = new THREE.WebGLRenderer({ antialias:true, logarithmicDepthBuffer:true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
  document.getElementById('app').appendChild(renderer.domElement);
  guardWebGL(renderer);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth/window.innerHeight, 0.0001, 1200);
  const clock = new Clock();
  const system = {};   // 须在 quality 之前声明：setTier 回调会读它
  const quality = new Quality(renderer, (t)=>{ textureStore.setTier(t.id); system.applyTier?.(t); });
  try{
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)||'') : '';
    if(/swiftshader|llvmpipe|software|basic render/i.test(gpu)){ quality.setTier(2, true); }
  }catch(e){}
  const labelRenderer = createLabelRenderer();

  await buildSystem(system, labelRenderer, quality.tier);

  const cameraRig = new CameraRig(camera, renderer.domElement, {
    presets: {
      overview:{ pos:[2.3,3.5,2.3], target:[0,0,0] },
      ecliptic:{ pos:[0.001,8,0], target:[0,0,0] },
      earthMoon:{ pos:[-0.2,0.1,0.2], target:[1,0,0] },
      sunLine:{ pos:[3,0.6,0.001], target:[0,0,0] },
    },
    bodyPosFn: ()=>0,
  });
  cameraRig.setPreset('overview');

  const ctx = { renderer, camera, cameraRig, clock, quality, bus, astro, system, labelRenderer, hiddenUI:false, switchModule:null };
  ctx.orbitView = null;

  const orbitView = new OrbitView(ctx);
  const moonPhases = new MoonPhases(ctx);
  const eclipse = new Eclipse(ctx);
  const satellite = new Satellite(ctx);
  const modules = { 'orbit-view':orbitView, 'moon-phases':moonPhases, 'eclipse':eclipse, 'satellite':satellite };
  ctx.mod = { moonPhases, eclipse, satellite };
  const lunarMission = new LunarMission(ctx);
  ctx.lunarMission = lunarMission;

  cameraRig.bodyPosFn = id => orbitView.getPos(id) || {x:0,y:0,z:0};
  ctx.orbitView = orbitView;

  createSwitcher(ctx,modules,id=>{
    q('m-info').classList.remove('open');
    for(const key of ['scale-badge','moon-badge','m-planets','m-prop','m-label','m-size']){
      if(q(key)) q(key).style.display=id==='orbit-view'?'':'none';
    }
  });
  // —— 渲染循环（异常兜底 + 空闲省电）——
  const onLoopError=(err)=>{ console.error("loop",err); document.getElementById("boot-screen")?.remove(); openModal("画面中断",'<button class="m-btn" id="retry-app">重新加载</button>'); q("retry-app").onclick=()=>location.reload(); try{ renderer.setAnimationLoop(null); }catch(e){} };
  buildToast();
  startLoop(ctx,onLoopError);
  system.ready.then(()=>{
    bus.emit('scene.ready');
    if(textureStore.failed.length) bus.emit('toast',{level:'warn',text:'部分贴图缺失，已使用替代外观'});
  }).catch(onLoopError);
  // —— 今晚真实月相角标（每分钟刷新）——
  const updateMoonBadge=()=>{ const b=document.getElementById("moon-badge"); if(!b) return;
    const ph=astro.getPhase((new Date()).getTime()/86400000+2440587.5);
    b.textContent="今晚月相："+astro.phaseName(ph.fraction,ph.angle)+" · 照亮"+(ph.fraction*100).toFixed(0)+"%"; };
  updateMoonBadge(); setInterval(updateMoonBadge, 60000);

  // —— UI 装配 ——
  buildPlanetChips(orbitView, cameraRig);
  buildTabs();
  buildTime(clock);
  buildCtx(ctx);             // module.activated → 渲染模块控制（经 ctx.mod 注入）
  buildInfo();                // body.select → 抽屉
  buildModals(ctx);           // about/help/截图/书签/引导

  initKidMode(ctx);
  initVoice();
  bus.emit('module.activated', { moduleId:'orbit-view' });

  window.addEventListener('resize', ()=>{ camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth,window.innerHeight); labelRenderer.setSize(window.innerWidth,window.innerHeight); });

  window.__SS = { textureProgress: () => textureStore.progress(), THREE, renderer, get scene(){return system.scene;}, get camera(){return camera;}, cameraRig, clock, quality, bus, get orbitView(){return orbitView;}, satellite, lunarMission, get currentId(){return ctx.currentId;} };
}

// —— 行星横滑条 ——
function buildPlanetChips(orbitView, cameraRig){
  const box = q('m-planets');
  const defs = BODIES.map(b=>({ id:b.id, zh:b.name_zh, color:b.color })).concat([{ id:'moon', zh:'月球', color:LUNA.color }]);
  box.innerHTML = defs.map(d=>`<div class="chip" data-id="${d.id}"><span class="dot" style="background:${d.color}"></span>${d.zh}</div>`).join('');
  box.querySelectorAll('.chip').forEach(c=>c.addEventListener('click',()=>{ cameraRig.focus(c.getAttribute('data-id')); bus.emit('body.select',{bodyId:c.getAttribute('data-id')}); }));
}

// —— 底部 Tab ——
function buildTabs(){
  q('m-tabs').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>bus.emit('module.switch',{moduleId:b.getAttribute('data-mod')})));
  bus.on('module.activated', ({moduleId})=>{ q('m-tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active', b.getAttribute('data-mod')===moduleId)); });
}

// —— 时间条 ——
function buildTime(clock){
  const play=q('m-play'), now=q('m-now'), date=q('m-date'), rate=q('m-rate');
  play.addEventListener('click',()=>clock.toggle());
  now.addEventListener('click',()=>clock.backToNow());
  rate.addEventListener('click',()=>clock.setRate((clock.rateIndex+1)%RATES.length));
  bus.on('clock.changed', ()=>{
    const s=clock.state();
    play.textContent = s.running?'⏸':'▶';
    date.textContent = fmtJdLocal(s.jd, -(new Date().getTimezoneOffset())/60);
    rate.textContent = clock.fastForwarding?'快放中':RATE_LABELS[s.rateIndex];
    rate.disabled=clock.fastForwarding;
    const fast=q('mp-ff');
    if(fast) fast.textContent=clock.fastForwarding?'停止快放':'一个月快放';
  });
  bus.emit('clock.changed',{});
}

// —— 模块专属控制 ——
function buildCtx(ctx){
  const mod = ctx.mod || {};
  const box=q('m-module-ctx');
  const ctl=q('m-ctl');
  // 一键收起/展开模块控件（手机上可把按钮藏起来只看纯净 3D 场景）
  if(ctl && !buildCtx._wired){
    buildCtx._wired=true;
    ctl.addEventListener('click',()=>{
      const collapsed = box.classList.toggle('collapsed');
      ctl.textContent = collapsed ? '显示控件' : '收起控件';
    });
  }
  bus.on('module.activated', ({moduleId})=>{
    moonCtx._off?.();
    box.innerHTML=''; box.classList.remove('collapsed');
    q('m-planets').classList.toggle('hidden', moduleId!=='orbit-view');
    if(ctl){ const show=moduleId!=='orbit-view'; ctl.style.display=show?'':'none'; if(show) ctl.textContent='收起控件'; }
    if(moduleId==='moon-phases') moonCtx(box, mod.moonPhases, ctx.clock);
    else if(moduleId==='eclipse') eclipseCtx(box, mod.eclipse, ctx.clock);
    else if(moduleId==='satellite') satelliteCtx(box, mod.satellite);
  });
}
function helpRow(){ return `<button class="m-btn" data-act="module:back">返回全景</button>`; }
function wireModuleBack(root){
  root.querySelectorAll('[data-act="module:back"]').forEach(b=>b.addEventListener('click',()=>bus.emit('module.switch',{moduleId:'orbit-view'})));
}
function moonCtx(box, mp, clock){
  box.innerHTML = `<div class="row"><div class="m-title" id="m-phase">相位：—</div></div>
      <div class="row">
      <button class="m-btn" data-preset="0">朔</button><button class="m-btn" data-preset="90">上弦</button>
      <button class="m-btn" data-preset="180">望</button><button class="m-btn" data-preset="270">下弦</button>
      <button class="m-btn" id="mp-ff">一个月快放</button>
    </div><div class="row">
      <button class="m-btn" id="mp-ray">光线</button><button class="m-btn" id="mp-shadow">地球影子</button>
      <button class="m-btn" id="mp-quiz">猜一猜</button>
      ${helpRow()}</div>`;
  // 实时相位读数（随模拟时间变化；桌面版的相位标签在隐藏的 overlay 里，手机端单独给）
  const renderPhase=()=>{ const e=box.querySelector('#m-phase'); if(!e) return;
    const p=astro.getPhase(clock.jd); e.textContent=`相位：${astro.phaseName(p.fraction,p.angle)} · 照亮${(p.fraction*100).toFixed(1)}% · 夹角${Math.round(p.angle)}°`; };
  renderPhase();
  if(moonCtx._off) moonCtx._off();
  moonCtx._off = bus.on('clock.changed', renderPhase);
  const getMP = ()=> mp;
  box.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>getMP()?.goPreset(+b.getAttribute('data-preset'))));
  box.querySelector('#mp-ff')?.addEventListener('click',()=>getMP()?.fastForward());
  box.querySelector('#mp-ray')?.addEventListener('click',e=>{ getMP()?.toggleRays(e.target); });
  box.querySelector('#mp-shadow')?.addEventListener('click',e=>{ getMP()?.toggleShadow(e.target); });
  box.querySelector('#mp-quiz')?.addEventListener('click',()=>mobileQuiz(box, mp, clock));
  wireModuleBack(box);
}
// 手机端猜一猜：随机跳到一个关键相位，从地球视角作答
function mobileQuiz(box, mp, clock){
  mp.quiz();
  const quiz=document.getElementById('quiz-box');
  box.replaceChildren(quiz);
  Object.assign(quiz.style,{position:'static',transform:'none',padding:'6px'});
  const opts=quiz.querySelector('#quiz-opts');
  opts.style.flexWrap='wrap';
  quiz.querySelector('#quiz-reveal').addEventListener('click',()=>{
    document.getElementById('moon-ctx').appendChild(quiz);
    moonCtx(box,mp,clock);
  }, {once:true});
}
function eclipseCtx(box, ec){
  const evs = (ec && ec.events) || [];
  box.innerHTML = `<div class="evt-list" style="max-height:26vh"><div class="m-title" style="padding:0 2px 6px">近期日月食（点某条跳到该次）</div>${evs.map((ev,i)=>`<div class="evt" data-i="${i}"><div class="kind">${ev.type==='solar'?'☀️':'🌕'} ${eclipseLabel(ev)}</div><div>${ev.date.toLocaleDateString('zh-CN')}</div></div>`).join('')}
      <div style="margin-top:6px">${helpRow()}</div></div>`;
  box.querySelectorAll('.evt').forEach(el=>el.addEventListener('click',()=>ec?.selectEvent(+el.getAttribute('data-i'))));
  box.prepend(ec.lab);
  wireModuleBack(box);
}

function satelliteCtx(box, sat){
  box.innerHTML = `<div class="row">
      <button class="m-btn" id="sat-d">🔍 看卫星细节</button>
      <button class="m-btn" id="sat-o">🌍 看全貌</button>
      ${helpRow()}</div>`;
  box.querySelector('#sat-d')?.addEventListener('click',()=>sat?.setMode('detail'));
  box.querySelector('#sat-o')?.addEventListener('click',()=>sat?.setMode('overview'));
  wireModuleBack(box);
}

// —— 信息抽屉 ——
function buildInfo(){
  const panel=q('m-info'), body=q('m-info-body');
  q('m-info-close').addEventListener('click',()=>panel.classList.remove('open'));
  bus.on('body.select', ({bodyId})=>{
    const html=bodyFacts(bodyId);
    if(!html) return;
    body.innerHTML=html;
    panel.classList.add('open');
  });
}

// —— 模态（关于/帮助）——
function openModal(title, html){
  const m=q('m-modal'); m.classList.add('open');
  m.innerHTML = `<div class="card"><h2>${title}</h2>${html}<button class="close" data-close>关闭</button></div>`;
  m.querySelector('[data-close]').addEventListener('click',()=>m.classList.remove('open'));
  m.onclick=e=>{ if(e.target===m) m.classList.remove('open'); };
}
function buildModals(ctx){
  const HELP = [['空格/点按 ⏸','暂停'],['点按今','回到今天'],['点按 1秒=..','调速'],['单指拖动','旋转视角'],['双指捏合','缩放'],['点行星','查看资料'],['H 键盘','隐藏界面']];
  q('m-help').addEventListener('click',()=>openModal('操作说明', `<table>${HELP.map(([k,d])=>`<tr><td>${k}</td><td>${d}</td></tr>`).join('')}</table>`));
  q('m-about').addEventListener('click',()=>openModal('关于 · 素材来源', `<p style="color:var(--muted)">数据与素材：astronomy-engine(MIT) · NASA/JPL 行星概况表(PD) · Solar System Scope 贴图(CC BY 4.0，需署名)。</p>`));
  q('m-fs').addEventListener('click',()=>{ if(document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); });
  q('m-size').onclick=()=>showSizes(html=>openModal('天体半径',html));
  q('m-prop')?.addEventListener('click',()=>{ const ov=ctx.orbitView || window.__SS?.orbitView; ov?.toggleProportion(); });
  q('m-label')?.addEventListener('click',()=>{ const ov=ctx.orbitView || window.__SS?.orbitView; if(!ov) return; ov.toggleLabels(); const e=q('m-label'); if(e){ e.textContent = ov.labelsVisible?'标签':'标签·关'; e.classList.toggle('off', !ov.labelsVisible); } });
  q('m-mission')?.addEventListener('click',()=>{ const lm=ctx.lunarMission; if(!lm) return; if(lm.active){ lm.cancel(); return; }
    const cur=(window.__SS && window.__SS.currentId) || 'orbit-view';
    if(cur!=='orbit-view'){ bus.emit('module.switch',{moduleId:'orbit-view'}); lm.start(); }
    else lm.start(); });
  // 截图分享
  q('m-shot')?.addEventListener('click',()=>{
    const url=composeShot(ctx.renderer,()=> (ctx.lunarMission.active?ctx.lunarMission:ctx.current).render());
    openModal('📷 保存画面', url
      ? `<img src="${url}" style="width:100%;border-radius:10px;display:block"/><a class="m-btn" download="solar.png" href="${url}" style="margin-top:12px;text-decoration:none">下载图片</a>`
      : '<p style="color:var(--warn)">截图失败</p>');
  });
  // 教学书签
  q('m-bm')?.addEventListener('click',()=>{
    const l=listBookmarks();
    const items=l.map((b,i)=>`<div style="display:flex;gap:8px;margin-bottom:8px"><button class="m-btn" data-mbm="${i}" style="flex:1;justify-content:flex-start">🔖 ${b.name}</button><button class="m-btn" data-mdel="${i}">✕</button></div>`).join('')||'<p style="color:var(--muted)">还没有书签。</p>';
    openModal('🔖 教学书签', items+`<button class="m-btn" id="m-bm-save" style="margin-top:10px">＋ 保存当前位置</button>`);
    document.getElementById('m-bm-save')?.addEventListener('click',()=>{ saveCurrentBookmark(ctx); q('m-modal').classList.remove('open'); bus.emit('toast',{text:'已保存书签',level:'ok'}); });
    document.querySelectorAll('[data-mbm]').forEach(b=>b.addEventListener('click',()=>{ applyBookmark(ctx, listBookmarks()[+b.getAttribute('data-mbm')]); q('m-modal').classList.remove('open'); }));
    document.querySelectorAll('[data-mdel]').forEach(b=>b.addEventListener('click',()=>{ const ll=listBookmarks(); ll.splice(+b.getAttribute('data-mdel'),1); localStorage.setItem('ss-bookmarks', JSON.stringify(ll)); q('m-bm').click(); }));
  });
  maybeShowMobileGuide();
}
const GUIDE_KEY='ss-guide-done';
function maybeShowMobileGuide(){
  if(localStorage.getItem(GUIDE_KEY)) return;
  const steps=[['欢迎使用','这是手机版 3D 太阳系教学演示：单指旋转、双指捏合缩放、点行星看资料。'],['底部 Tab','切换 全景/月相/日月食；月相模块竖屏上下分屏。'],['时间条','⏸ 暂停 · 今 回到今天 · 1秒=… 调速。']];
  let i=0;
  const show=()=>{
    const s=steps[i];
    openModal(`${s[0]} <small style="color:var(--muted)">（${i+1}/${steps.length}）</small>`, `<p style="line-height:1.7">${s[1]}</p>
      <div style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end">
        <button class="m-btn" id="mg-skip">跳过</button>
        <button class="m-btn" id="mg-next" style="background:var(--accent);color:#1a1208">${i<steps.length-1?'下一步':'开始使用'}</button></div>`);
    document.getElementById('mg-skip')?.addEventListener('click',done);
    document.getElementById('mg-next')?.addEventListener('click',()=>{ if(i<steps.length-1){ i++; show(); } else done(); });
  };
  const done=()=>{ localStorage.setItem(GUIDE_KEY,'1'); q('m-modal').classList.remove('open'); };
  show();
}

// —— toast ——
function buildToast(){
  bus.on('toast', ({text,level='info'})=>{ if(level==='info' && document.body && document.body.classList.contains('mission-active')) return; const el=document.createElement('div'); el.className='toast '+(level==='warn'?'warn':level==='err'?'err':''); el.textContent=text; q('m-toast').appendChild(el); setTimeout(()=>el.remove(),3000); });
}

boot().catch(err=>{ console.error('mobile boot', err); document.body.innerHTML='<div style="padding:60px;text-align:center;color:#e8ecf5">启动出错：'+String(err&&err.message||err)+'</div>'; });
