import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const executablePath = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = pathToFileURL(path.resolve("dist-offline/index.html")).href;
const pageErrors = [];
let browser;

try {
  browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });

  const page = await browser.newPage();
  page.on("pageerror", (err) => pageErrors.push(err));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  page.setDefaultTimeout(120000);

  await page.goto(url, { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction(() => !!window.__SS, { timeout: 120000 });

  await page.waitForFunction(()=>window.__SS.textureProgress().loaded===12);
  const base = await page.evaluate(() => {
    const s = window.__SS;
    s.renderer.setAnimationLoop(null);
    const real = s.textureProgress().real;
    s.cameraRig.focus("earth");
    s.cameraRig.reset();
    return { real, controlsEnabled: !!s.cameraRig.controls.enabled };
  });

  assert.equal(base.real, 12);
  assert.equal(base.controlsEnabled, true);

  await page.evaluate(() => window.__SS.bus.emit("module.switch", { moduleId: "moon-phases" }));
  await page.waitForFunction(() => !!window.__SS?.moonPhases, { timeout: 30000 });

  const phaseDegs = [0, 90, 180, 270];
  for (let i = 0; i < phaseDegs.length; i++) {
    const deg = phaseDegs[i];
    const res = await page.evaluate(({ deg, i }) => {
      const m = window.__SS.moonPhases;
      m.goPreset(deg);
      m.update(0);
      const dots = m.tickDots;
      const a = dots[i].position;
      const b = m.moonMesh.position;
      const la = Math.hypot(a.x, a.y, a.z);
      const lb = Math.hypot(b.x, b.y, b.z);
      return {
        count: dots.length,
        dot: (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb)
      };
    }, { deg, i });

    assert.ok(res.count >= 4, `tickDots count ${res.count}`);
    assert.ok(res.dot > 0.99, `phase ${deg} tick ${i} dot ${res.dot}`);
  }

  const quiz = await page.evaluate(() => {
    const s = window.__SS;
    const m = s.moonPhases;
    m.quiz();

    const readClock=()=>s.clock.jd;
    const t0 = readClock();
    s.clock.tick(5);
    const t1 = readClock();
    m.reveal();

    return { frozen: t1 === t0 };
  });

  assert.equal(quiz.frozen, true);

  await page.evaluate(() => window.__SS.bus.emit("module.switch", { moduleId: "eclipse" }));
  await page.waitForFunction(() => !!window.__SS?.eclipse?.events, { timeout: 30000 });

  const composed=await page.evaluate(async()=>{
    const s=window.__SS;
    s.eclipse.update(0);
    s.eclipse.render();
    s.eclipse.update(0);
    document.getElementById('btn-shot').click();
    const img=document.querySelector('#modal-shot img');
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=img.naturalWidth; canvas.height=img.naturalHeight;
    const g=canvas.getContext('2d');
    g.drawImage(img,0,0);
    const pixel=g.getImageData(30,30,1,1).data;
    document.querySelector('#modal-shot [data-close]').click();
    return pixel[3]===255 && pixel[2]>15 && img.naturalWidth===s.renderer.domElement.width;
  });
  assert.ok(composed,'日月食截图应包含左侧示意图');
  const checks=await page.evaluate(()=>{
    const {clock,eclipse:e,bus,orbitView:ov,satellite,lunarMission:m}=window.__SS;
    const switchTo=moduleId=>bus.emit('module.switch',{moduleId});
    const read=id=>document.getElementById(id).textContent;
    const idx=e.events.findIndex(ev=>ev.type==='lunar' && ev.kind==='total');
    if(idx>=0) e.selectEvent(idx);
    const peak=clock.jd;
    clock.tick(5);
    const result={peak:clock.jd===peak && !clock.running, label:idx<0 || read('evt-title').includes('月全食')};
    e.setExperiment(true);
    document.getElementById('evt-tilt').value=0;
    e.update(0);
    result.lab=e.moonShadow.visible;
    document.getElementById('evt-tilt').value=5;
    e.update(0);
    result.lab &&= !e.moonShadow.visible;
    switchTo('satellite');
    clock.setRunning(false);
    const before=satellite._orbitA;
    satellite.update(1);
    result.satellite=before===satellite._orbitA;
    switchTo('orbit-view');
    const date=read('clockDisplay');
    clock.tick(4);
    result.date=read('clockDisplay')!==date;
    ov.setProportion('real'); ov.update(0);
    const groups=ov.ctx.system.bodyGroups;
    const separation=groups.get('earth').position.distanceTo(groups.get('moon').position);
    result.scale=separation>.0022 && separation<.0029 && groups.get('earth').scale.x===1/1200;
    m.start(); m.update(.01); m.togglePause(); m.update(1);
    result.pause=m.pt===.01 && !clock.running && read('mission-dist').includes('38.44');
    m.seekPhase(1);
    result.seek=m.phase==='IGNITION' && m.paused;
    m.togglePause(); m.seekPhase(-1);
    const stages=new Set();
    for(let i=0;i<1000 && m.phase!=='LANDED';i++){stages.add(m.phase);m.update(.1); if(m.phase==='TRANSFER' && m.pt>1) result.transfer=read('mission-dist').includes('km/s');}
    result.landed=result.transfer && stages.size===11 && m.phase==='LANDED';
    m.cancel();
    result.recovered=clock.running && read('btn-play')==='⏸';
    return result;
  });
  for(const [name,passed] of Object.entries(checks)) assert.ok(passed,name);
  console.log('Offline checks passed',Object.keys(checks).join(', '));
  assert.equal(pageErrors.length, 0, pageErrors.map((e) => e?.stack || String(e)).join("\n"));
} finally {
  if (browser) await browser.close();
}
