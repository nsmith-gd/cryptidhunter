// #337 The first terrain injury is scripted: a warning, then a certain light sprain after ~1.5 s more of rushing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TerrainInjury, TERRAIN_INJURY } from '../src/survival/terrainInjury.js';
import { oroHeight, ORO_BANK } from '../src/maps/oroMedonte.js';

function rig({ slope = 0.6, rand = () => 0.999 } = {}) {
  const toasts = [], injuries = [];
  const player = { position: { x: 0, z: 0 }, velocity: { x: 3, z: 0 }, sprinting: false };
  const health = { injure: (e) => { injuries.push(e); return e; } };
  const ti = new TerrainInjury({ player, health, slopeAt: () => slope, notify: (m) => toasts.push(m), rand });
  return { ti, player, toasts, injuries };
}
const run = (ti, seconds, dt = 0.1) => { for (let t = 0; t < seconds - 1e-9; t += dt) ti.update(dt); };

test('rushing steep ground: the warning first, then a certain light sprain after firstAfter seconds', () => {
  const { ti, player, toasts, injuries } = rig();
  player.sprinting = true;
  ti.update(0.1);
  assert.deepEqual(toasts, ['Steep ground: rushing here could turn an ankle']);
  assert.equal(injuries.length, 0);
  run(ti, TERRAIN_INJURY.firstAfter - 0.3);
  assert.equal(injuries.length, 0, 'not yet');
  run(ti, 0.5);
  assert.equal(injuries.length, 1);
  assert.equal(injuries[0].damage, 6); assert.equal(injuries[0].severity, 'light'); assert.equal(injuries[0].wound, 'sprain');
  assert.match(toasts.at(-1), /^You turned your ankle \(−6 health\)/);
});

test('slowing to a walk during the countdown cancels it; walking never sprains', () => {
  const { ti, player, toasts, injuries } = rig();
  player.sprinting = true; run(ti, 1.0);
  player.sprinting = false; run(ti, 10);
  assert.equal(injuries.length, 0);
  player.sprinting = true; run(ti, TERRAIN_INJURY.firstAfter - 0.3);
  assert.equal(injuries.length, 0, 'the countdown started over');
  const w = rig(); run(w.ti, 30);
  assert.equal(w.injuries.length, 0); assert.equal(w.toasts.length, 0, '#375 walking: no sprain and no warning');
});

test('#430 after the first sprain: the warning again, then a sprain only after firstAfter seconds once the cooldown is over (no random rolls)', () => {
  const { ti, player, injuries } = rig({ rand: () => 0 });
  player.sprinting = true; run(ti, 2);
  assert.equal(injuries.length, 1);
  run(ti, TERRAIN_INJURY.cooldown - 1);
  assert.equal(injuries.length, 1, 'cooldown');
  run(ti, 2);
  assert.equal(injuries.length, 2, 'kept rushing past the cooldown: a second sprain');
  player.sprinting = false; run(ti, 60);
  player.sprinting = true; run(ti, TERRAIN_INJURY.firstAfter - 0.3);
  assert.equal(injuries.length, 2, 'a fresh warning before any sprain');
  run(ti, 0.5); assert.equal(injuries.length, 3);
});

test('the rocky bank north of the lower campsite is steeper than the threshold', () => {
  const B = ORO_BANK, z = (B.foot + B.top) / 2;
  const s = Math.abs(oroHeight(B.x, z - 0.8) - oroHeight(B.x, z + 0.8)) / 1.6;
  assert.ok(s > TERRAIN_INJURY.steep, `slope ${s}`);
});

test('#375 walking or crouching on steep ground never sprains; Shift without a real sprint is not hurrying', () => {
  const { ti, player, toasts, injuries } = rig({ rand: () => 0 });   // a certain roll, if any roll were made
  player.input = { down: () => true };   // Shift held, but too tired / limping: no sprint
  run(ti, 60);
  assert.equal(injuries.length, 0); assert.equal(toasts.length, 0); assert.equal(ti.risk, 'none (walking)');
  player.crouching = true; player.sprinting = true; run(ti, 60);
  assert.equal(injuries.length, 0); assert.equal(ti.risk, 'none (crouched)');
  player.crouching = false; ti.update(0.1); assert.equal(ti.risk, 'warning'); assert.equal(toasts.length, 1);
  run(ti, 2); assert.equal(injuries.length, 1); assert.equal(ti.risk, 'warning');
});
