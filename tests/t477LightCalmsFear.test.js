// #477 Light calms fear: the meadow yard lamp (a SpotLight, read by its pool on the ground once lit), a lit fire and the
// flashlight bring fear down at night, and beat the Gouger's distant 'near' pressure (unless it is within ~12 m).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Fear, FEAR } from '../src/hunt/fear.js';
import { addYardLight } from '../src/maps/oroYardLight.js';

const flatH = () => 0;
function world({ gouger = null, torch = false, fires = [] } = {}) {
  const scene = new THREE.Scene();
  const lamp = addYardLight(scene, [], flatH, { x: 0, z: 0, toward: { x: 10, z: 0 } });
  const player = { position: new THREE.Vector3(60, 0, 60) };
  const fear = new Fear({ scene, player, flashlight: { on: torch, battery: 1 }, camera: {}, getThreats: () => (gouger ? [{ id: 'Gouger', ...gouger }] : []), fires: () => fires });
  return { scene, lamp, player, fear };
}
const run = (f, s) => { for (let t = 0; t < s; t += 0.1) f.update(0.1); };

test('#477 the yard lamp counts once it is lit, measured from its pool, not the bulb', () => {
  const { lamp, player, fear } = world();
  const c = lamp.center;
  assert.ok(Math.hypot(c.x, c.z) > 2.5, 'the pool lies out from the pole');
  player.position.set(c.x, 0, c.z);
  lamp.setNight(0); assert.ok(fear.lampLight() < 0.3, 'off by day');
  lamp.setNight(0.04); assert.ok(fear.lampLight() < 0.3, 'not yet struck');
  lamp.setNight(1); assert.ok(fear.lampLight() > 0.9, 'lit, in the middle of its pool');
  player.position.set(c.x + 3.5, 0, c.z); assert.ok(fear.lampLight() >= 0.3, 'near its pool edge still counts');
  player.position.set(c.x + 9, 0, c.z); assert.ok(fear.lampLight() < 0.3, 'well outside it: dark');
  // behind the pole, the same distance from the bulb as the pool's centre: not lit
  player.position.set(-c.x, 0, -c.z); assert.ok(fear.lampLight() < 0.3);
});

test('#477 in the lamp pool at night fear falls from above 40 (lamplight), even with the Gouger 18 m off', () => {
  const { lamp, player, fear } = world({ gouger: { x: 0, z: 0 } });
  lamp.setNight(1); const c = lamp.center;
  player.position.set(c.x, 0, c.z); fear.getThreats = () => [{ id: 'Gouger', x: c.x + 18, z: c.z }];
  fear.value = 60; run(fear, 3);
  assert.ok(fear.value < 40, `fear ${fear.value.toFixed(1)}`);
  assert.ok(fear.reasons.includes('lamplight'), fear.reasons.join(','));
  assert.equal(fear.lightEasing, 'lamplight');
  // ...but it comes within 12 m: the light doesn't save you
  fear.getThreats = () => [{ id: 'Gouger', x: c.x + 8, z: c.z }]; fear.value = 50; run(fear, 1);
  assert.ok(fear.value > 50, 'close: fear climbs');
  assert.equal(fear.lightEasing, null);
});

test('#477 at a lit campfire fear falls (firelight)', () => {
  const { player, fear } = world({ fires: [{ x: 60, z: 62, r: 8 }] });
  fear.value = 55; run(fear, 3);
  assert.ok(fear.value < 40, `fear ${fear.value.toFixed(1)}`);
  assert.ok(fear.reasons.includes('firelight'));
  player.position.set(60, 0, 80); fear.value = 50; run(fear, 2);
  assert.ok(fear.value > 50, 'out in the dark with the flashlight off, fear climbs again');
  assert.ok(fear.reasons.includes('dark'));
});

test('#477 with only the flashlight on, a distant Gouger holds fear steady or eases it; close, it climbs', () => {
  const { player, fear } = world({ torch: true });
  fear.getThreats = () => [{ id: 'Gouger', x: player.position.x + 16, z: player.position.z }];
  fear.value = 50; run(fear, 5);
  assert.ok(fear.value <= 50, `fear ${fear.value.toFixed(1)}`);
  assert.equal(fear.lightEasing, 'torch');
  // the old rule (no light) would have climbed: the same Gouger in the dark
  fear.flashlight.on = false; fear.value = 50; run(fear, 2); assert.ok(fear.value > 50);
  fear.flashlight.on = true; fear.getThreats = () => [{ id: 'Gouger', x: player.position.x + 6, z: player.position.z }];
  fear.value = 50; run(fear, 1); assert.ok(fear.value > 50, 'within 12 m it frightens you even in your light');
  assert.equal(FEAR.lightHold, 12);
});
