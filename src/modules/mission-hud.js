import { ease } from './mission-assets.js';
import { isKidMode } from '../ui/kid-mode.js';
import { transferState } from '../sim/transfer.js';
import { DUR,ORDER,PHASE_NAME,PHASE_NAME_KID,WHY,WHY_KID } from './mission-timeline.js';

export function buildUi(mission){
    if(!document.getElementById('mission-hud')){
      const h=document.createElement('div'); h.id='mission-hud';
      h.innerHTML=`<div style="position:fixed;left:12px;top:56px;z-index:60;background:var(--panel-solid,#0c1224);border:1px solid rgba(255,180,84,.35);border-radius:12px;padding:9px 14px;color:#e8ecf5;font-size:13px;text-align:left;pointer-events:auto;min-width:210px">
        <div id="mission-phase" style="font-weight:600;color:#ffb454">🚀 发射倒计时</div>
        <div id="mission-sub" style="font-size:11px;color:#9aa7bd;margin-top:3px;max-width:230px">—</div>
        <div id="mission-count" style="font-size:22px;font-weight:700;color:#ffd54a;margin-top:1px"></div>
        <div id="mission-prog-wrap" style="margin-top:6px">
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#8fa0b8"><span>🌍 地球</span><span>🌕 月球</span></div>
          <div style="position:relative;height:6px;background:rgba(255,255,255,.12);border-radius:3px;margin:2px 0">
            <div id="mission-prog-fill" style="position:absolute;left:0;top:0;height:100%;width:0%;background:linear-gradient(90deg,#7fd0ff,#ffd54a);border-radius:3px"></div>
            <div id="mission-prog-dot" style="position:absolute;top:-3px;left:0%;width:12px;height:12px;border-radius:50%;background:#ffb454;border:2px solid #fff;transform:translateX(-50%)"></div>
          </div>
          <div id="mission-dist" style="font-size:10px;color:#9aa7bd">—</div>
          <div id="mission-hint" style="display:none;font-size:10px;color:#7f8ea6;margin-top:3px">拖动旋转 · 滚轮缩放 · 右键平移</div>
        </div>
        <div style="display:flex;gap:6px;margin-top:5px;flex-wrap:wrap">
          <button id="mission-prev">上段</button><button id="mission-pause">暂停</button>
          <button id="mission-repeat">重播本段</button><button id="mission-next">下段</button>
          <button id="mission-stop" style="padding:5px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#e8ecf5;cursor:pointer">⏹ 停止任务</button>
          <button id="mission-reset" style="display:none;padding:5px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#e8ecf5;cursor:pointer">🎯 复位视角</button>
        </div>
      </div>`;
      document.body.appendChild(h);
      document.getElementById('mission-stop').addEventListener('click',()=>mission.cancel());
    }
    document.getElementById('mission-hud').style.display='block';
    for(const [key,step] of [['prev',-1],['repeat',0],['next',1]]){
      document.getElementById('mission-'+key).onclick=()=>mission.seekPhase(step);
    }
    const pause=document.getElementById('mission-pause');
    pause.textContent='暂停';
    pause.onclick=()=>mission.togglePause();
  }
export function setCountdown(mission){ const el=document.getElementById('mission-count'); if(!el) return; const r=Math.ceil(DUR.COUNTDOWN-mission.pt); el.textContent=r>0?String(r):'点火!'; }
export function updateHud(mission){
    const p=document.getElementById('mission-phase'), s=document.getElementById('mission-sub'); if(!p) return;
    const kid=isKidMode();
    p.textContent=(kid?PHASE_NAME_KID:PHASE_NAME)[mission.phase]||mission.phase; let sub='';
    sub=(kid?WHY_KID:WHY)[mission.phase]||'';
    if(mission.phase==='TRANSFER'){ const k=Math.min(mission.pt/DUR.TRANSFER,1); sub+=`（转移 ${Math.round(k*100)}%）`; }
    else if(mission.phase==='LUNAR_ORBIT'){ sub+=`　绕月飞行中 ${Math.round(Math.min(mission.pt/DUR.LUNAR_ORBIT,1)*100)}%（可拖动旋转观察）`; }
    else if(mission.phase==='LANDING'){ const k=Math.min(mission.pt/DUR.LANDING,1); sub+=`（下降 ${Math.round(k*100)}%）`; }
    if(mission.phase!=='COUNTDOWN'&&mission.phase!=='IGNITION'){ const c=document.getElementById('mission-count'); if(c) c.textContent=''; }
    s.textContent=sub;
    updateProgress(mission);
  }
export function updateProgress(mission){
    // 空间进度条：嫦娥在地球—月球之间的位置（+ 距离）
    const fill=document.getElementById('mission-prog-fill'), dot=document.getElementById('mission-prog-dot'), dist=document.getElementById('mission-dist');
    if(!fill||!dot) return;
    const i=ORDER.indexOf(mission.phase);
    const fraction=Math.min(1,mission.pt/(DUR[mission.phase]||1));
    const progress=Math.min(1,(i+fraction)/(ORDER.length-1));
    fill.style.width=dot.style.left=Math.round(progress*100)+'%';
    if(dist && mission.phase==='TRANSFER' && !isKidMode()){
      const state=transferState(ease(fraction));
      dist.textContent='二体模型 · '+state.hours.toFixed(1)+' h · 距地心 '+Math.round(state.earthKm).toLocaleString()+' km · '+state.speedKms.toFixed(2)+' km/s';
      return;
    }
    if(dist) dist.textContent='任务阶段 '+(i+1)+' / '+ORDER.length+' · 地月平均距离约 38.44 万公里（示意）';
  }
