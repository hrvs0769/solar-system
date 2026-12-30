import QRCode from 'qrcode';
import { openModal } from './help.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function isLocalHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  return !h || LOCAL_HOSTS.has(h);
}

function baseHref() {
  return (typeof location !== 'undefined' && location.href) ? location.href : undefined;
}

function clearCanvas(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  canvas.height = 0;
}

export function mobileURL(pageHref, manual = '') {
  let page;
  try {
    page = new URL(pageHref || '', baseHref());
  } catch {
    return '';
  }

  const isFile = page.protocol === 'file:';
  const local = isFile || isLocalHostname(page.hostname);

  if (!local) {
    try {
      return new URL('mobile.html', page).toString();
    } catch {
      return '';
    }
  }

  let m = String(manual || '').trim();
  if (!m) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(m)) m = 'http://' + m;

  let mu;
  try {
    mu = new URL(m);
  } catch {
    return '';
  }

  if (!['http:', 'https:'].includes(mu.protocol) || isLocalHostname(mu.hostname)) return '';

  try {
    if (!isFile && (page.protocol === 'http:' || page.protocol === 'https:')) {
      const base = new URL(page.pathname || '/', mu.origin);
      return new URL('mobile.html', base).toString();
    }
    return new URL('/mobile.html', mu.origin).toString();
  } catch {
    return '';
  }
}

export function openQRModal() {
  let local = true;
  try {
    const u = new URL(baseHref() || '');
    local = u.protocol === 'file:' || isLocalHostname(u.hostname);
  } catch {
    local = true;
  }

  const initial = local ? '' : (typeof location !== 'undefined' ? location.host : '');

  openModal('qr', `
    <h2>📱 手机扫码访问</h2>
    <p style="color:var(--text);margin:0 0 8px 0;font-size:14px;line-height:1.6">
      让手机与电脑连到<b style="color:var(--accent)">同一 WiFi</b>，然后：<br>
      ① 在电脑运行 <b>npm run serve</b>（会列出本机局域网地址）<br>
      ② 手机打开 <b>http://局域网IP:8000/mobile.html</b>，或扫码。
    </p>
    <div style="color:var(--muted);font-size:13px;margin-top:8px">局域网地址（形如 192.168.x.x:8000）</div>
    <input id="qr-host" placeholder="192.168.x.x:8000" style="width:100%;margin-top:6px;padding:10px;border-radius:8px;background:#0c1224;color:#fff;border:1px solid rgba(255,255,255,.15);font-size:14px" />
    <div style="display:flex;justify-content:center;margin-top:12px"><canvas id="qr-canvas" style="background:#fff;border-radius:8px;padding:6px"></canvas></div>
    <p id="qr-url" style="text-align:center;word-break:break-all;color:var(--accent);margin-top:8px"></p>
    ${local ? '<p style="color:var(--warn);font-size:13px;margin-top:6px">当前页面是 localhost 或本地文件打开，手机连不上。请填写 npm run serve 显示的局域网地址（如 192.168.x.x:8000）。</p>' : ''}
    <button class="close-btn" data-close>关闭</button>
  `);

  const hostEl = document.getElementById('qr-host');
  const urlEl = document.getElementById('qr-url');
  if (!hostEl) return;

  if(!local){
    hostEl.hidden=true;
    hostEl.previousElementSibling.hidden=true;
    hostEl.previousElementSibling.previousElementSibling.textContent='扫描下方二维码打开手机版。';
  }
  hostEl.value = initial;

  let seq = 0;

  const draw = () => {
    const mySeq = ++seq;
    const url = mobileURL(baseHref() || '', hostEl.value);

    if (urlEl) urlEl.textContent = url;

    const c = document.getElementById('qr-canvas');
    if (!c) return;
    clearCanvas(c);
    if (!url) return;

    const tmp = document.createElement('canvas');
    QRCode.toCanvas(tmp, url, {
      width: 200,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' }
    }).then(() => {
      if (mySeq !== seq) return;
      const cur = document.getElementById('qr-canvas');
      if (!cur || cur.isConnected === false) return;
      cur.width = tmp.width;
      cur.height = tmp.height;
      const ctx = cur.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, cur.width, cur.height);
      ctx.drawImage(tmp, 0, 0);
    }).catch(() => {
      if (mySeq === seq) clearCanvas(document.getElementById('qr-canvas'));
    });
  };

  hostEl.addEventListener('input', draw);
  setTimeout(draw, 40);
}
