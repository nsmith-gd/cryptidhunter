// #430 Ankle risk you can see coming: the footing warning (HUD line, stumble sound, dip of the view) first, every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TerrainInjury, TERRAIN_INJURY, FOOTING_TEXT } from '../src/survival/terrainInjury.js';

function rig(slope = 0.6) {
  const injuries = [], warns = [];
  const player = { position: { x: 0, z: 0 }, velocity: { x: 6, z: 0 }, sprinting: true };
  const ti = new TerrainInjury({ player, health: { injure: (e) => { injuries.push(e); return e; } }, slopeAt: () => slope, rand: () => 0 });
  ti.onWarn = () => warns.push(ti.rushFor);
  return { ti, player, injuries, warns };
}
const run = (ti, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) ti.update(dt); };

test('the warning shows before any sprain, with the HUD bar filling toward it', () => {
  const { ti, injuries, warns } = rig();
  ti.update(1 / 60);
  assert.equal(ti.footing, true); assert.equal(warns.length, 1); assert.equal(injuries.length, 0);
  assert.equal(FOOTING_TEXT, 'Footing: risky');
  run(ti, 0.7); assert.ok(ti.footingLevel > 0.4 && ti.footingLevel < 0.6, `${ti.footingLevel}`);
  run(ti, TERRAIN_INJURY.firstAfter - 0.8); assert.equal(injuries.length, 0);
  run(ti, 0.1); assert.equal(injuries.length, 1);
});

test('stopping clears the warning with no injury', () => {
  const { ti, player, injuries } = rig();
  run(ti, 1.2); assert.equal(ti.footing, true);
  player.velocity.x = 0; ti.update(1 / 60);
  assert.equal(ti.footing, false); assert.equal(ti.footingLevel, 0);
  run(ti, 30); assert.equal(injuries.length, 0);
});

test('a downhill sprint stopped within a second never sprains, and dropping to a walk counts as stopping', () => {
  for (const stopBy of ['halt', 'walk', 'crouch']) {
    const { ti, player, injuries } = rig(0.9);
    run(ti, 1.0);
    if (stopBy === 'halt') player.velocity.x = 0; else if (stopBy === 'walk') player.sprinting = false; else player.crouching = true;
    run(ti, 20);
    assert.equal(injuries.length, 0, stopBy);
  }
});

test('the stumble (onWarn) fires every time the warning comes up, not only the first time', () => {
  const { ti, player, warns } = rig();
  for (let i = 0; i < 4; i++) { player.sprinting = true; run(ti, 0.5); player.sprinting = false; run(ti, 0.5); }
  assert.equal(warns.length, 4); assert.equal(ti.warnings, 4);
});

test('gentle ground never warns, however hard you sprint', () => {
  const { ti, injuries, warns } = rig(TERRAIN_INJURY.steep - 0.05);
  run(ti, 60); assert.equal(warns.length, 0); assert.equal(injuries.length, 0);
});
