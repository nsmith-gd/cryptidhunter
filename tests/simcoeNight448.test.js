// #448 Lake Simcoe's overnight clock: dusk at 7:30 PM, the moonlit night by 9 PM, first light at 6 AM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIMCOE_CLOCK as C, simcoeU, simcoeStars, simcoeKeys } from '../src/maps/simcoeNight.js';

const hm = (h, m = 0) => h * 60 + m;
const realMin = (m) => (m - C.startMin) / (C.endMin - C.startMin) * C.seconds / 60;

test('the clock: 7:30 PM to 6:00 AM over 20 real minutes, labelled dawn', () => {
  assert.equal(C.startMin, hm(19, 30)); assert.equal(C.endMin, hm(30)); assert.equal(C.seconds, 1200); assert.equal(C.label, 'dawn');
  assert.equal(C.nightMin, hm(21));
  assert.ok(realMin(C.nightMin) > 2.5 && realMin(C.nightMin) < 3.5, `night about 3 real minutes in (${realMin(C.nightMin).toFixed(1)})`);
});

test('the grade axis: dusk at the start, the moonlit night from 9 PM through to 4:30 AM, dawn at 6 AM', () => {
  assert.equal(simcoeU(hm(19, 30)), 0);
  assert.equal(simcoeU(hm(20, 15)), 0.5);
  assert.equal(simcoeU(hm(21)), 1);
  assert.ok(simcoeU(hm(26)) > 1 && simcoeU(hm(26)) < 2, 'deep night');
  assert.equal(simcoeU(hm(28, 30)), 2);
  assert.equal(simcoeU(hm(30)), 3);
  assert.equal(simcoeU(hm(31)), 3, 'held at dawn');
  for (let m = C.startMin; m < C.endMin; m += 5) assert.ok(simcoeU(m + 5) >= simcoeU(m), 'only ever moves on');
});

test('the keys: the night key is the map\'s own grade (both ends of the night); dusk and dawn are lighter', () => {
  const night = { ambientIntensity: 0.8, moonIntensity: 1.0, fogDensity: 0.011 };
  const K = simcoeKeys(night);
  assert.deepEqual(K.map(([u]) => u), [0, 1, 2, 3]);
  assert.equal(K[1][1], night); assert.equal(K[2][1], night);
  for (const i of [0, 3]) assert.ok(K[i][1].ambientIntensity > night.ambientIntensity && K[i][1].fogDensity < night.fogDensity);
});

test('stars: none at dusk, all night, gone by dawn', () => {
  assert.equal(simcoeStars(0), 0); assert.equal(simcoeStars(1), 1); assert.equal(simcoeStars(2), 1); assert.equal(simcoeStars(3), 0);
});

test('#448 step 2: the clock moves on 30 minutes a press (dev key) and stops at first light; the HUD reads it', async () => {
  const { HuntLoop } = await import('../src/hunt/huntLoop.js');
  const h = { clockCfg: C, elapsed: 0 };
  const advance = HuntLoop?.prototype.advanceClock;
  assert.ok(advance, 'HuntLoop.advanceClock');
  const mins = () => C.startMin + Math.min(1, h.elapsed / C.seconds) * (C.endMin - C.startMin);
  advance.call(h, 30); assert.equal(Math.round(mins()), 20 * 60);       // 8:00 PM
  advance.call(h, 60); assert.equal(Math.round(mins()), 21 * 60);       // 9:00 PM
  for (let i = 0; i < 40; i++) advance.call(h, 30);
  assert.equal(h.elapsed, C.seconds);                                    // held at 6:00 AM
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /has\('dev'\)\) addEventListener\('keydown'[^]*?BracketRight[^]*?hunt\.advanceClock\(30\)/);
  assert.match(main, /clock: map\.clock \?\? null/);                     // Simcoe's clock reaches the HUD readout
});
