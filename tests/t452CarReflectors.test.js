// #452 The parked car sits dark (no blinking hazards) and its reflectors (tail lamps, rear amber lamps, plates) light up
// only when the flashlight's beam falls on them from in front of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';

globalThis.document ??= {
  createElement: () => {
    const ctx = { fillStyle: '#000', fillRect() {} };
    return { width: 0, height: 0, getContext: () => ctx };
  },
};
const { buildTrailheadCar } = await import('../src/art/trailheadCar.js');

/** A stand-in for the player's Flashlight: a spot light at (x, 1.5, z) aimed at (tx, ty, tz). */
function torch(x, z, tx, ty, tz, lit = true) {
  const light = new THREE.SpotLight(0xffffff, 2, 30, THREE.MathUtils.degToRad(24));
  light.position.set(x, 1.5, z); light.target.position.set(tx, ty, tz);
  light.updateMatrixWorld(true); light.target.updateMatrixWorld(true);
  return { light, lit, baseIntensity: 2 };
}

test('#452 the torch on the rear lights the tail lamps and plate; aimed away, or off, nothing glows', () => {
  const car = buildTrailheadCar();
  car.setNight(1);
  const tail = car.group.getObjectByName('car-taillamp');
  const dark = tail.material.color.getHex();
  // the rear is at local +z (about z 2.0); stand 20 m behind it and aim at it
  assert.ok(car.reflect(torch(0, 22, 0, 0.7, 2)) > 0.5, 'reflectors catch the beam');
  assert.notEqual(tail.material.color.getHex(), dark, 'the tail lamp lights');
  assert.ok(tail.material.color.r > 0.5, `bright red-orange (${tail.material.color.getHexString()})`);
  car.reflect(torch(0, 10, 0, 0.7, 2));   // closer than 12 m: the full #e07050
  assert.equal(tail.material.color.getHexString(), new THREE.Color('#e07050').getHexString());
  // aimed 60 degrees off to the side: nothing
  assert.equal(car.reflect(torch(0, 22, 30, 0.7, 5)), 0);
  assert.equal(tail.material.color.getHex(), dark);
  // the torch off: nothing
  assert.equal(car.reflect(torch(0, 22, 0, 0.7, 2, false)), 0);
  assert.equal(car.reflect(null), 0);
  // from in front of the car, aimed at the rear lamps through the car: they face away, so they stay dark
  car.reflect(torch(0, -20, 0, 0.7, 2));
  assert.equal(tail.material.color.getHex(), dark);
});

test('#452 no blinking: the hunt no longer toggles the hazard lamps, and they are dark', () => {
  const src = readFileSync(new URL('../src/hunt/huntLoop.js', import.meta.url), 'utf8');
  assert.ok(!/beacon\.visible\s*=/.test(src), 'the hunt does not blink the beacon');
  const car = buildTrailheadCar();
  car.setNight(1);
  for (const a of car.beacon.children) {
    const c = a.material.color;
    assert.ok(c.r < 0.25 && c.g < 0.25, `amber lamp dark (${c.getHexString()})`);
  }
});
