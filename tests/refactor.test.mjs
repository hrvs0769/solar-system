import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/sim/bus.js';
import { Clock } from '../src/sim/clock.js';
import { Quality } from '../src/sim/quality.js';

const originalWindow = globalThis.window;

before(() => {
  globalThis.window = { devicePixelRatio: 2 };
});

after(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

function makeRenderer() {
  return {
    ratios: [],
    setPixelRatio(v) { this.ratios.push(v); },
  };
}

function feed(q, fps, frames) {
  const dt = 1 / fps;
  for (let i = 0; i < frames; i++) q.sample(dt);
}

test('Clock tick emits clock.changed within 0.2s via bus', async () => {
  const c = new Clock();
  const ri = typeof c.rateIndex === 'number' ? c.rateIndex : 1;
  c.setRate(Math.max(1, ri));

  let count = 0;
  let last = null;
  const off = bus.on('clock.changed', payload => {
    count++;
    last = payload;
  });

  for (let i = 0; i < 10 && count === 0; i++) c.tick(0.025);
  if (count === 0) {
    await new Promise(resolve => setTimeout(resolve, 220));
    c.tick(0.025);
  }

  off();
  assert.ok(count >= 1, 'clock.changed should be emitted within ~0.2s');
  if (last && typeof last.jd === 'number') {
    assert.ok(Number.isFinite(last.jd));
  }
});

test('Clock.startMonth advances 29.53 days in 28s regardless of speed', () => {
  for (const rateIndex of [0, 1, 5]) {
    const c = new Clock();
    c.setRate(rateIndex);
    assert.equal(typeof c.startMonth, 'function');
    const start = c.jd;
    c.startMonth();

    for (let i = 0; i < 280; i++) c.tick(0.1);

    const delta = c.jd - start;
    assert.ok(
      Math.abs(delta - 29.53) < 1e-8,
      `rateIndex ${rateIndex}: expected ~29.53 days, got ${delta}`
    );
  }
});

test('Clock lock/unlock freezes and restores', () => {
  const c = new Clock();
  c.setRate(5);
  c.tick(1);
  const frozen = c.jd;
  const wasRunning = c.running;

  c.lock();
  c.tick(5);
  assert.equal(c.jd, frozen, 'locked clock must not advance');

  c.unlock();
  assert.equal(c.running, wasRunning, 'unlock should restore running state');
  c.tick(1);
  assert.ok(c.jd > frozen, 'unlocked clock should resume advancing');
});

test('Clock setRate(0) pauses and toggle resumes with non-zero rate', () => {
  const c = new Clock();
  c.setRate(0);
  const start = c.jd;
  c.tick(1);
  assert.equal(c.jd, start, 'rate 0 should not advance time');

  c.toggle();
  c.tick(1);
  assert.ok(c.jd > start, 'toggle after setRate(0) should resume time');
});

test('Quality.sample does not downgrade on a single bad window', () => {
  const renderer = makeRenderer();
  const q = new Quality(renderer);
  q.setTier(0, true);

  feed(q, 20, 20);
  assert.equal(q.tierIndex, 0, 'one low-fps window must not downgrade');

  feed(q, 60, 60);
  feed(q, 20, 20);
  assert.equal(q.tierIndex, 0, 'non-consecutive low-fps windows must not downgrade');
});

test('Quality.sample persistent low fps downgrades and never upgrades', () => {
  const renderer = makeRenderer();
  const applied = [];
  const q = new Quality(renderer, t => applied.push(t.id));
  q.setTier(0, true);

  feed(q, 20, 40);
  assert.ok(q.tierIndex > 0, 'two consecutive low-fps windows should downgrade');
  const afterFirstDowngrade = q.tierIndex;

  feed(q, 20, 60 * 20);
  assert.ok(q.tierIndex >= afterFirstDowngrade, 'low fps must not upgrade tier');
  assert.equal(q.tierIndex, 2, 'persistent low fps should reach lowest tier');

  feed(q, 60, 60 * 10);
  assert.equal(q.tierIndex, 2, 'high fps must not auto-upgrade tier');

  assert.ok(renderer.ratios.length > 0, 'renderer pixel ratio should be applied');
  for (let i = 1; i < renderer.ratios.length; i++) {
    assert.ok(renderer.ratios[i] <= renderer.ratios[i - 1], 'pixel ratio should not increase on downgrade');
  }
});

import { mobileURL } from '../src/ui/qr.js';
import { eclipseLabel } from '../src/modules/eclipse.js';

test('GitHub Pages 与局域网链接不混用',()=>{
  assert.equal(mobileURL('https://hrvs0769.github.io/solar-system/'),'https://hrvs0769.github.io/solar-system/mobile.html');
  assert.equal(mobileURL('file:///demo/index.html'),'');
  assert.equal(mobileURL('http://localhost:5173/','192.168.1.2:8000'),'http://192.168.1.2:8000/mobile.html');
});

test('日月食名称按天体区分',()=>{
  for(const [type,map] of Object.entries({solar:{total:'日全食',partial:'日偏食',annular:'日环食'},lunar:{total:'月全食',partial:'月偏食',penumbral:'半影月食'}})){
    for(const [kind,name] of Object.entries(map)) assert.equal(eclipseLabel({type,kind}),name);
  }
});
