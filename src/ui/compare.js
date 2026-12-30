import {openModal} from './help.js';
import {BODIES, LUNA} from '../config.js';

export function showSizes(mobile){
  const all=[...BODIES,LUNA].map(b=>({name:b.name_zh,r:b.radiusKm,sun:b.id==='sun'})).sort((a,b)=>b.r-a.r);
  const maxAll = Math.max(...all.map(b => b.r), 1);
  const maxNo = Math.max(...all.filter(b => !b.sun).map(b => b.r), 1);
  const pct = (r, m) => Math.max(0.2, Math.min(100, r / m * 100));

  const rows = all.map(b => {
    const wAll = pct(b.r, maxAll);
    const wNo = pct(b.r, maxNo);
    return `<div class="size-row"${b.sun ? ' data-sun="1"' : ''} style="display:flex;align-items:center;gap:8px;margin:6px 0">
      <div style="flex:0 0 4.5em;text-align:right;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${b.name}</div>
      <div style="flex:1;min-width:80px;background:#293750;border-radius:3px;overflow:hidden;height:14px">
        <div class="size-bar" data-w-all="${wAll}" data-w-no="${wNo}" style="height:100%;width:${wAll}%;background:#ffb454;border-radius:3px"></div>
      </div>
      <div style="flex:0 0 7em;font-size:12px;color:#dbe4f8;white-space:nowrap">${b.r.toLocaleString()} km</div>
    </div>`;
  }).join('');

  const html = `<div data-sizes class="sizes-panel" style="font:14px/1.4 system-ui,sans-serif;max-height:70vh;overflow:auto;padding:4px 2px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
      <strong>天体大小对比</strong>
      ${typeof mobile==='function'?'':'<button class="close-btn" data-close type="button">关闭</button>'}
    </div>
    <label style="display:flex;align-items:center;gap:6px;margin-bottom:8px;font-size:13px">
      <input type="checkbox" data-sun-toggle checked onchange="const p=this.closest('[data-sizes]');p.querySelectorAll('[data-sun]').forEach(e=>e.style.display=this.checked?'flex':'none');p.querySelectorAll('.size-bar').forEach(b=>b.style.width=(this.checked?b.dataset.wAll:b.dataset.wNo)+'%')"> 包含太阳
    </label>
    <div>${rows}</div>
    <div style="font-size:12px;color:#aabbcc;margin-top:8px">同一比例尺，条长为半径（km）。</div>
  </div>`;

  if(typeof mobile==='function') mobile(html);
  else openModal("sizes", html);
}
