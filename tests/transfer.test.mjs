import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transferState } from '../src/sim/transfer.js';

const MU = 398600.4418;
const R1 = 6571;
const R2 = 382562.6;
const A = (R1 + R2) / 2;
const T = 2 * Math.PI * Math.sqrt(A ** 3 / MU);
const HALF_HR = T / 7200;
const E = (R2 - R1) / (R1 + R2);
const H = Math.sqrt(MU * A * (1 - E * E));
const near = (a, b, t = 1e-9) => assert.ok(Math.abs(a - b) <= t, `${a} !~ ${b}`);

test('endpoints and clamp', () => {
  const s0 = transferState(0);
  const s1 = transferState(1);
  const sm = transferState(-1);
  const sc = transferState(2);
  near(s0.earthKm, R1);
  near(s0.speedKms, Math.sqrt(MU * (2 / R1 - 1 / A)));
  near(s0.hours, 0, 1e-9);
  near(s0.angle, 0, 1e-12);
  near(s1.earthKm, R2);
  near(s1.speedKms, Math.sqrt(MU * (2 / R2 - 1 / A)));
  near(s1.hours, HALF_HR, 1e-6);
  near(s1.angle, Math.PI, 1e-12);
  near(sm.earthKm, s0.earthKm);
  near(sm.speedKms, s0.speedKms);
  near(sm.hours, s0.hours);
  near(sm.angle, s0.angle);
  near(sc.earthKm, s1.earthKm);
  near(sc.speedKms, s1.speedKms);
  near(sc.hours, s1.hours);
  near(sc.angle, s1.angle);
});

test('monotonic and invariants', () => {
  let prev = transferState(0);
  for (let i = 1; i <= 20; i++) {
    const s = transferState(i / 20);
    assert.ok(s.earthKm > prev.earthKm);
    assert.ok(s.speedKms < prev.speedKms);
    assert.ok(s.hours > prev.hours);
    assert.ok(s.angle > prev.angle);
    near(s.speedKms ** 2 / 2 - MU / s.earthKm, -MU / (2 * A), 1e-9);
    const p = s.earthKm * (1 + E * Math.cos(s.angle));
    near(Math.sqrt(MU * p), H, 1e-3);
    prev = s;
  }
});
