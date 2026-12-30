// 手机端自检：手机竖屏视口加载 mobile.html，点击 Tab 验证模块切换
import puppeteer from 'puppeteer-core';
import http from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';

const ROOT = process.env.DIST || 'dist';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = process.argv[2] || '';
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.jpg':'image/jpeg', '.png':'image/png', '.json':'application/json' };

const srv = http.createServer(async (req,res)=>{
  let p=(req.url||'/').split('?')[0];
  if(p==='/') p='/mobile.html';
  try{ const d=await readFile(join(ROOT,p)); res.setHeader('Content-Type', MIME[extname(p)]||'application/octet-stream'); res.end(d); }
  catch(e){ res.statusCode=404; res.end('nf'); }
});
srv.listen(0); const base=`http://localhost:${srv.address().port}/mobile.html`;

const browser = await puppeteer.launch({ executablePath:CHROME, headless:'new', args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'], defaultViewport:{ width:390, height:844, isMobile:true, hasTouch:true } });
const page = await browser.newPage();
try{ await page.evaluateOnNewDocument(()=>{ try{ localStorage.setItem('ss-guide-done','1'); }catch(e){} }); }catch(e){}

const errs=[]; page.on('pageerror',e=>errs.push(e.message));
let fails=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const check=(n,c,i='')=>{ if(!c) fails++; console.log((c?'  ok  ':'  FAIL')+' '+n+(i?'  ['+i+']':'')); };

await page.goto(base,{waitUntil:'load',timeout:30000});
try{ await page.waitForFunction(()=>!!window.__SS && document.querySelectorAll('#m-tabs button').length===4,{timeout:30000}); }catch(e){}

const boot=await page.evaluate(()=>({ has:!!window.__SS, id:window.__SS?.currentId, tabs:document.querySelectorAll('#m-tabs button').length }));
check('手机版启动(__SS)', boot.has, JSON.stringify(boot));
check('底部有4个Tab', boot.tabs===4, boot.tabs);

const readSpeed=()=>page.evaluate(()=>window.__SS.clock.rateIndex);
const defSpeed=await readSpeed();

// 点 Tab 切模块
let preSatSpeed=null;
for(const [id,sel] of [['moon-phases','月相'],['eclipse','日月食'],['satellite','卫星'],['orbit-view','全景']]){
  if(id==='satellite'){ preSatSpeed=await readSpeed(); }
  await page.evaluate(m=>{ const b=document.querySelector(`#m-tabs button[data-mod="${m}"]`); b&&b.click(); }, id); await sleep(600);
  const cur=await page.evaluate(()=>window.__SS?.currentId);
  check(`切到「${sel}」`, cur===id, cur);
}

// 卫星 → 全景 后默认速度恢复
const restored=await readSpeed();
const ref=defSpeed!==null?defSpeed:preSatSpeed;
check('全景(卫星返回)默认速度恢复', restored===ref, `${ref} -> ${restored}`);

// 月相预设
await page.evaluate(()=>{ const b=document.querySelector('#m-tabs button[data-mod="moon-phases"]'); b&&b.click(); }); await sleep(500);
const isOpen=await page.evaluate(()=>window.__SS?.currentId==='moon-phases');
check('月相模块进入', isOpen);
await page.evaluate(()=>{ const b=document.querySelector('#m-module-ctx [data-preset="180"]'); b&&b.click(); }); await sleep(500);
const phaseText=await page.evaluate(()=>{ const el=document.querySelector('#m-phase'); return el?el.textContent:''; });
check('满月预设(180) #m-phase 含 望/满月', /望|满月/.test(phaseText||''), (phaseText||'').trim());

const quiz=await page.evaluate(()=>{
  const {clock}=window.__SS;
  const before=clock.running;
  document.getElementById('mp-quiz').click();
  const jd=clock.jd;
  clock.tick(3);
  const frozen=jd===clock.jd && !clock.running;
  const count=document.querySelectorAll('#m-module-ctx .quiz-opt svg').length;
  document.getElementById('quiz-reveal').click();
  return frozen && count===4 && clock.running===before && !!document.getElementById('m-phase');
});
check('手机测验冻结、图形选项和揭晓恢复',quiz);
const kid=await page.evaluate(()=>{
  document.querySelector('[data-mod="orbit-view"]').click();
  document.getElementById('btn-kid').click();
  const hidden=getComputedStyle(document.querySelector('#m-tabs [data-mod="satellite"]')).display==='none';
  window.__SS.bus.emit('body.select',{bodyId:'moon'});
  const simple=document.getElementById('fact-kid').getBoundingClientRect().height>0;
  document.getElementById('btn-kid').click();
  const correct=document.getElementById('m-info-body').innerText.includes('平均地月距离');
  document.getElementById('m-info-close').click();
  document.getElementById('m-size').click();
  const rows=document.querySelectorAll('#m-modal .size-row').length;
  document.querySelector('#m-modal [data-close]').click();
  return {hidden,simple,correct,rows};
});
check('儿童模式、月球数据和大小对比', kid.hidden && kid.simple && kid.correct && kid.rows===10,JSON.stringify(kid));
check('无 pageerrors', errs.length===0, errs.join('; '));

if(OUT){ await page.screenshot({path:OUT}); console.log('SCREENSHOT_SAVED', OUT); }
await browser.close(); srv.close();
process.exitCode = fails ? 1 : 0;
