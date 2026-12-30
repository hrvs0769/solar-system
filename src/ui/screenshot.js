// 截图分享：合成 WebGL 画面、示意图与 HUD 文本，生成 PNG
import { openModal } from './help.js';

function isVisible(el){
  if(!el) return false;
  const cs = getComputedStyle(el);
  if(cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0.5 && r.height > 0.5;
}

function roundRect(ctx, x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBadge(ctx, el, baseRect, sx, sy, W, H){
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if(!text) return;

  const r = el.getBoundingClientRect();
  if(r.right < baseRect.left || r.left > baseRect.right ||
     r.bottom < baseRect.top || r.top > baseRect.bottom) return;

  const cs = getComputedStyle(el);
  const scale = (sx + sy) / 2;
  let fs = (parseFloat(cs.fontSize) || 13) * scale;
  fs = Math.max(9, Math.min(fs, 72));
  const weight = cs.fontWeight && cs.fontWeight !== '400' ? cs.fontWeight : '600';
  ctx.font = `${weight} ${fs}px ${cs.fontFamily || 'sans-serif'}`;

  const pad = Math.max(4, fs * 0.45);
  const maxW = W - pad * 2 - 8;
  let t = text;
  while(ctx.measureText(t).width > maxW && t.length > 2) t = t.slice(0, -1);
  if(t !== text) t = t.replace(/\s+$/, '') + '…';

  const tw = ctx.measureText(t).width;
  const bw = Math.min(W - 8, tw + pad * 2);
  const bh = fs + pad * 2;

  // 元素中心映射到输出画布，横向/纵向均居中放置徽标
  const cx = (r.left + r.width / 2 - baseRect.left) * sx;
  const cy = (r.top + r.height / 2 - baseRect.top) * sy;
  let x = cx - bw / 2;
  let y = cy - bh / 2;
  x = Math.max(4, Math.min(x, W - bw - 4));
  y = Math.max(4, Math.min(y, H - bh - 4));

  let color = cs.color;
  if(!color || color === 'rgba(0, 0, 0, 0)') color = '#fff';

  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 18, 0.62)';
  roundRect(ctx, x, y, bw, bh, Math.min(bh / 2, 10));
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.28)';
  ctx.lineWidth = Math.max(1, scale * 0.75);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x + (bw - tw) / 2, y + bh / 2 + fs * 0.02);
  ctx.restore();
}

export function composeShot(renderer, renderFn){
  try{
    renderFn?.();

    const gl = renderer && renderer.domElement;
    if(!gl) return null;

    const dpr = window.devicePixelRatio || 1;
    const W = gl.width || Math.round((gl.clientWidth || 0) * dpr);
    const H = gl.height || Math.round((gl.clientHeight || 0) * dpr);
    if(!W || !H) return null;

    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d');
    if(!ctx) return null;

    // 立即合成 WebGL 画面
    ctx.drawImage(gl, 0, 0, W, H);

    const baseRect = gl.getBoundingClientRect();
    const sx = baseRect.width > 0 ? W / baseRect.width : dpr;
    const sy = baseRect.height > 0 ? H / baseRect.height : dpr;

    // 叠加可见的 #ev-schematic 画布（按 clientRect 与 DPR 映射）
    const sch = document.querySelector('#ev-schematic');
    if(sch && sch.tagName === 'CANVAS' && isVisible(sch)){
      const r = sch.getBoundingClientRect();
      const dx = (r.left - baseRect.left) * sx;
      const dy = (r.top - baseRect.top) * sy;
      const dw = r.width * sx;
      const dh = r.height * sy;
      if(dw > 0 && dh > 0) ctx.drawImage(sch, dx, dy, dw, dh);
    }

    // 叠加可见文本（含 .body-label 多个；#clockDisplay 与 #m-date 均尝试，隐藏的跳过）
    const nodes = [];
    document.querySelectorAll('.body-label').forEach(n => nodes.push(n));
    ['#phaseLabel', '#m-phase', '#evt-title', '#mission-phase', '#mission-sub',
     '#mission-dist', '#clockDisplay', '#m-date'].forEach(sel => {
      const n = document.querySelector(sel);
      if(n) nodes.push(n);
    });

    const seen = new Set();
    for(const n of nodes){
      if(seen.has(n)) continue;
      seen.add(n);
      if(!isVisible(n)) continue;
      // 避开控件类元素
      if(n.closest('button, a, input, select, textarea, .controls')) continue;
      drawBadge(ctx, n, baseRect, sx, sy, W, H);
    }

    return out.toDataURL('image/png');
  }catch(e){
    return null;
  }
}

export function captureScreenshot(renderer, renderFn){
  const url = composeShot(renderer, renderFn);
  openModal('shot', `
    <h2>📷 保存当前画面</h2>
    ${url
      ? `<img src="${url}" style="width:100%;border-radius:8px;display:block" />
         <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">
           <a class="close-btn" download="solar-system.png" href="${url}" style="text-decoration:none;display:inline-block">下载图片</a>
           <button class="close-btn" data-close>关闭</button>
         </div>`
      : '<p style="color:var(--warn)">截图失败（当前浏览器不支持画布导出）。</p><button class="close-btn" data-close>关闭</button>'}
  `);
}
