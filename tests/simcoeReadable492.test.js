// #492 Lake Simcoe readable: the objective says what to do, a tell before every surfacing that isn't fish, fish rising
// in the shallows, and fishing that gives feedback (a bite near rising fish within ~20-40 s, 'Nothing biting' elsewhere).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ShoreFishing, FISH, NOTHING_BITING, CAUGHT, GOT_AWAY } from '../src/survival/shoreFishing.js';
import { FishRises, RISES } from '../src/water/fishRises.js';
import { Igopogo, IGOPOGO } from '../src/cryptids/igopogo.js';
import { FISH_SPOTS, SURFACING, heightAt, shoreZ, SIMCOE } from '../src/maps/simcoeLayout.js';

const castAt = (f, land) => { f.press(); for (let t = 0; t < 0.5; t += 1 / 60) f.update(1 / 60, true, { x: land.x, z: land.z + 8 }, land); f.release(); };
const wait = (f, land, max = 90) => { let t = 0, r = null; while (t < max) { r = f.update(1 / 60, true, { x: land.x, z: land.z + 8 }, land); t += 1 / 60; if (r) return { r, t }; } return { r, t }; };

test('#492 fish spots sit in the shallows a cast off the beach, well clear of every surfacing zone', () => {
  assert.ok(FISH_SPOTS.length >= 3);
  for (const s of FISH_SPOTS) {
    assert.ok(heightAt(s.x, s.z) < SIMCOE.waterY - 0.5, `${s.id} in water`);
    assert.ok(shoreZ(s.x) - s.z <= FISH.reach, `${s.id} within a cast of the shore`);
    for (const z of SURFACING) assert.ok(Math.hypot(s.x - z.x, s.z - z.z) > z.r + 10, `${s.id} clear of ${z.id}`);
  }
});

test('#492 near rising fish it bites within ~20-40 s of the cast; a strike lands it; too slow and it gets away', () => {
  const spot = FISH_SPOTS[1];
  for (const seed of [1, 2, 3, 4, 5]) {
    const food = {}, f = new ShoreFishing({ food, seed, spots: FISH_SPOTS });
    castAt(f, spot); const { r, t } = wait(f, spot);
    assert.ok(r.bite, `seed ${seed}`); assert.ok(t + FISH.cast >= 20 - 1e-6 && t <= 41 + FISH.cast, `bite after ${t.toFixed(1)} s`);
    if (seed % 2) { assert.equal(f.press().text, CAUGHT); assert.equal(food.fish, 1); }
    else { const w = wait(f, spot, 5); assert.equal(w.r.text, GOT_AWAY); assert.equal(food.fish ?? 0, 0); }
  }
});

test('#492 anywhere else: Nothing biting (try where fish are rising)', () => {
  const f = new ShoreFishing({ food: {}, spots: FISH_SPOTS }), far = { x: -2, z: shoreZ(-2) - 7 };
  assert.ok(!f.nearFish(far.x, far.z));
  castAt(f, far); const { r, t } = wait(f, far);
  assert.equal(r.text, NOTHING_BITING); assert.match(NOTHING_BITING, /where fish are rising/); assert.ok(t < 30);
});

test('#492 the prompt tells you where you are: casting, waiting, bite', () => {
  const f = new ShoreFishing({ food: {}, spots: FISH_SPOTS }), spot = FISH_SPOTS[0];
  assert.equal(f.prompt, '');
  f.press(); for (let t = 0; t < 0.5; t += 1 / 60) f.update(1 / 60, true, spot, spot);
  assert.match(f.prompt, /Casting/);
  for (let t = 0; t < 1.2; t += 1 / 60) f.update(1 / 60, true, spot, spot);
  assert.match(f.prompt, /waiting for a bite/);
  assert.equal(f.press().text, 'You reel in'); assert.equal(f.active, false);
});

test('#492 fish rises: small pale rings, scattered over the spots, every few seconds', () => {
  const r = new FishRises({ scene: new THREE.Scene(), spots: FISH_SPOTS });
  let maxSize = 0;
  for (let t = 0; t < 20; t += 1 / 30) { r.update(1 / 30); for (const q of r.live) { maxSize = Math.max(maxSize, q.m.scale.x); assert.ok(FISH_SPOTS.some((s) => Math.hypot(q.m.position.x - s.x, q.m.position.z - s.z) <= s.r + 1e-6)); } }
  assert.ok(r.count >= FISH_SPOTS.length * 4, `rings ${r.count}`);
  assert.ok(maxSize <= RISES.size[1] + 1e-6 && RISES.size[1] <= 1, 'a metre at most');
});

test('#492 every surfacing has a tell first: a few seconds of V-wake and swell (and one tell event) before it rises', () => {
  const scene = new THREE.Scene(), ig = new Igopogo({ scene, zones: SURFACING, seed: 3 });
  const events = [], ctx = { player: { position: new THREE.Vector3(6, 2, -17) }, heightAt, onEvent: (type, e) => events.push({ type, ...e }) };
  const start = ig.schedule.next.start;
  let sawTell = 0, firstTell = null;
  for (let t = 0; t < start + 2; t += 1 / 30) {
    ig.update(t, 1 / 30, () => 0, ctx);
    if (ig.tellMesh.visible && ig.riseLevel < 0.05) { sawTell++; firstTell ??= t; }
  }
  assert.equal(events.filter((e) => e.type === 'tell').length, 1);
  assert.ok(events.findIndex((e) => e.type === 'tell') < events.findIndex((e) => e.type === 'surface'), 'the tell comes before it surfaces');
  assert.ok(start - firstTell >= IGOPOGO.tell - 0.2 && start - firstTell <= IGOPOGO.tell + 0.1, `tell ${(start - firstTell).toFixed(1)} s before`);
  assert.ok(sawTell > 30, 'shows for a few seconds');
  assert.ok(ig.swell.visible || ig.riseLevel > 0.3);
});
