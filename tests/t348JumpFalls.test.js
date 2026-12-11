// #348 Jump (Space) and falls: ~1 m clearance, ~2.5 m forward walking / 3.5 m sprinting, stamina cost (none left: no
// jump, the bar flashes), C cancels; clears a 1 m step and a 2 m gap. Falls: 2.5-4 m stumble, >4 m sprain, >7 m bad fall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player, JUMP } from '../src/player.js';
import { TerrainInjury, FALLS, TERRAIN_INJURY, ANKLE_WARNING } from '../src/survival/terrainInjury.js';
import { Health } from '../src/survival/health.js';

const DT = 1 / 60;
const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)));
function rig(colliders = [], at = [0, 0, 0]) {
  const keys = new Set(), input = { keys, down: (...c) => c.some((k) => keys.has(k)), consumeMouse: () => [0, 0] };
  const p = new Player(new THREE.PerspectiveCamera(), input, colliders);
  p.position.set(...at); p.update(0);
  return { p, keys };
}
const run = (p, s, each) => { for (let i = 0; i < s / DT; i++) { p.update(DT); each?.(); } };
function tap(p, keys, code = 'Space') { keys.add(code); p.update(DT); keys.delete(code); }

test('#348 a standing jump lifts the feet ~1 m and comes straight down', () => {
  const { p, keys } = rig();
  let peak = 0; tap(p, keys);
  assert.ok(Math.abs(p.stamina - (1 - JUMP.stamina)) < 0.01, 'costs stamina');
  run(p, 1, () => { peak = Math.max(peak, p.position.y); });
  assert.ok(peak >= 1.0 && peak <= 1.2, `peak ${peak.toFixed(2)}`);
  assert.ok(Math.hypot(p.position.x, p.position.z) < 0.05 && p.grounded);
});

test('#348 forward ~2.5 m from a walk, ~3.5 m from a sprint', () => {
  for (const [sprint, want] of [[false, JUMP.distance], [true, JUMP.sprintDistance]]) {
    const { p, keys } = rig(); keys.add('KeyW'); if (sprint) keys.add('ShiftLeft');
    run(p, 1); const from = p.position.z; tap(p, keys);
    while (!p.grounded || p.airborne) p.update(DT);
    const d = from - p.position.z;
    assert.ok(Math.abs(d - want) < 0.35, `${sprint ? 'sprint' : 'walk'} jump ${d.toFixed(2)} m`);
  }
});

test('#348 clears a 1 m boulder step and a 2 m gap', () => {
  const step = rig([box(-2, 0, -4, 2, 1, -8)]); step.keys.add('KeyW'); step.keys.add('ShiftLeft');
  run(step.p, 0.4); tap(step.p, step.keys); run(step.p, 1.5, () => { if (step.p.grounded && !step.p.airborne) step.keys.clear(); });
  assert.ok(step.p.position.y > 0.99 && step.p.position.z < -4, `on top of the step (y ${step.p.position.y.toFixed(2)}, z ${step.p.position.z.toFixed(2)})`);
  // two rocks 1 m high, 2 m apart: sprint off the first, land on the second
  const rocks = [box(-2, 0, 0, 2, 1, -6), box(-2, 0, -8, 2, 1, -14)];
  const gap = rig(rocks, [0, 1.001, -1]); gap.keys.add('KeyW'); gap.keys.add('ShiftLeft');
  run(gap.p, 0.7, () => {}); while (gap.p.position.z > -5.4) gap.p.update(DT);
  tap(gap.p, gap.keys); run(gap.p, 1.2, () => { if (gap.p.grounded && !gap.p.airborne) gap.keys.clear(); });
  assert.ok(gap.p.position.y > 0.99 && gap.p.position.z < -8, `landed on the far rock (y ${gap.p.position.y.toFixed(2)}, z ${gap.p.position.z.toFixed(2)})`);
});

test('#348 no stamina: no jump and the bar flashes; Ctrl cancels a jump', () => {
  const { p, keys } = rig(); p.stamina = 0.05;
  tap(p, keys); p.update(DT);
  assert.equal(p.position.y, 0); assert.ok(p.jumpDenied > 0, 'flash');
  const c = rig(); tap(c.p, c.keys); run(c.p, 0.05); c.keys.add('ControlLeft');
  let peak = 0; run(c.p, 1, () => { peak = Math.max(peak, c.p.position.y); });
  assert.ok(peak < 0.6, `cancelled (peak ${peak.toFixed(2)})`);
  const held = rig(); held.keys.add('Space'); run(held.p, 2);
  assert.ok(held.p.stamina > 1 - JUMP.stamina * 1.5, 'holding Space jumps once, not over and over');
});

test('#348 walking off ledges: the drop is measured and reported on landing', () => {
  for (const h of [2, 4, 8]) {
    const { p, keys } = rig([box(-2, 0, 1, 2, h, -1)], [0, h + 0.001, 0]);
    const seen = []; p.onLand = (l) => seen.push(l);
    keys.add('KeyW'); run(p, 2);
    assert.equal(seen.length, 1); assert.ok(Math.abs(seen[0].fall - h) < 0.1, `${h} m ledge: ${seen[0].fall}`);
  }
});

test('#348 falls: 2 m nothing, 3 m stumble, 5 m sprain, 8 m bad fall with a limp', () => {
  const cases = [[2, 'none', 0], [3, 'stumble', 0], [5, 'sprain', TERRAIN_INJURY.damage], [8, 'bad fall', FALLS.badDamage]];
  for (const [fall, want, cost] of cases) {
    const health = new Health(), notes = [];
    const { p } = rig();
    const ti = new TerrainInjury({ player: p, health, slopeAt: () => 0, notify: (m) => notes.push(m), rand: () => 0 });
    const before = health.value;
    assert.equal(ti.land({ fall, jumped: false, x: 0, z: 0 }), want);
    assert.ok(Math.abs(before - health.value - cost) < 1e-6, `${fall} m costs ${before - health.value}`);
    if (want === 'stumble') { assert.ok(p.stumbleFor > 0); assert.ok(notes.includes(ANKLE_WARNING)); }
    if (want === 'bad fall') assert.ok(p.limpFor > 0 && /limping/.test(notes.at(-1)));
    if (want === 'none') assert.equal(notes.length, 0);
  }
});

test('#348 a jump landing on a slope over 0.5 counts as rushing downhill', () => {
  const health = new Health(), { p } = rig();
  const ti = new TerrainInjury({ player: p, health, slopeAt: () => 0.6, notify: () => {}, rand: () => 0 });
  assert.equal(ti.land({ fall: 1.5, jumped: true, x: 0, z: 0 }), 'warned');
  assert.equal(ti.land({ fall: 1.5, jumped: true, x: 0, z: 0 }), 'rushed');
  assert.equal(new TerrainInjury({ player: p, health, slopeAt: () => 0.3, rand: () => 0 }).land({ fall: 1.5, jumped: true, x: 0, z: 0 }), 'none');
});
