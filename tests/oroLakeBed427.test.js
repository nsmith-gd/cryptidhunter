// #427 Bass Lake past the weed line: a drop-off shelf, the deep bed dressed with sunken wood, boulders and shell patches,
// light shafts only from under the water, and the murk getting darker and thicker the deeper the camera goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WATER, LAKE, lakeBed, shoreR, lakeSD } from '../src/maps/oroWater.js';
import { buildLakeBed, LAKE_BED } from '../src/maps/oroLakeBed.js';
import { createWaterTraversal, UNDER_VIEW } from '../src/water/index.js';
import { FADE } from '../src/art/oroFlora.js';

const depthAt = (o) => WATER.lakeLevel - lakeBed(-o);

test('the bed keeps the old shelf to the weed line, then drops off to deep water', () => {
  let prev = -Infinity;
  for (let o = 0; o <= 60; o += 0.5) { const d = depthAt(o); assert.ok(d >= prev - 1e-9, `never shallower going out (${o} m)`); prev = d; }
  assert.ok(depthAt(15) < 3, 'the weed line is still on the shelf');
  const drop = depthAt(WATER.dropAt + WATER.dropLen) - depthAt(WATER.dropAt);
  assert.ok(drop > 2.5, `the drop-off falls ${drop.toFixed(2)} m over ${WATER.dropLen} m`);
  assert.ok(depthAt(23) > 6 && depthAt(60) > depthAt(30), 'deep past the drop-off and still sinking');
  assert.ok(depthAt(60) < 9, 'not a bottomless pit');
});

test('the deep bed is dressed: logs, one fallen tree, boulders, patches and shafts', () => {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 64 * 64) })), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };   // a canvas stand-in
  const lake = LAKE, from = { x: lake.x - lake.r - 6, z: lake.z };
  const heightAt = (x, z) => lakeBed(lakeSD(x, z));
  let s = 1; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const bed = buildLakeBed({ heightAt, lake, waterY: WATER.lakeLevel, shoreR, lakeSD, from, rand });
  const st = bed.stats;
  assert.ok(st.logs >= LAKE_BED.logs * 0.7, `logs ${st.logs}`);
  assert.equal(st.tree, 1, 'one waterlogged fallen tree');
  assert.ok(st.boulders >= LAKE_BED.boulders * 0.7, `boulders ${st.boulders}`);
  assert.ok(st.pebbles > 0 && st.mussels > 0, 'pebble and mussel patches');
  assert.equal(st.shafts, LAKE_BED.shafts);
  assert.equal(bed.shafts.visible, false, 'shafts hidden until the camera goes under');
  // everything lies in the deep band, on (or sunk into) the bed, under the water
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  for (let i = 0; i < bed.boulders.count; i++) {
    bed.boulders.getMatrixAt(i, m); p.setFromMatrixPosition(m);
    assert.ok(p.y < WATER.lakeLevel - 1, 'boulders are under water');
    assert.ok(Math.abs(p.y - heightAt(p.x, p.z)) < 1.5, 'boulders sit in the silt');
  }
  let calls = 0; bed.group.traverse((o) => { if (o.isMesh && o.parent !== bed.shafts) calls++; });
  assert.ok(calls <= 6, `the bed dressing is a handful of draw calls (${calls})`);
});

test('the tall weed stands fade like the rest of the lake weed', () => {
  assert.ok(FADE.milfoil && FADE.tallweed);
});

test('the murk gets darker and thicker with depth, and the shafts show only under', () => {
  const doc = globalThis.document; delete globalThis.document;   // no HUD in node (the canvas stand-in above has no DOM)
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x88aacc, 0.01);
  const shafts = new THREE.Group(); shafts.visible = false;
  const map = { water: { swimOnly: true }, waterAt: () => ({ surface: 0, depth: 20, kind: 'lake' }), surfaceAt: () => 'deep', lakeShafts: shafts };
  const tr = createWaterTraversal({ scene, map, player: { position: new THREE.Vector3(), velocity: new THREE.Vector3() }, input: { keys: new Set() }, survival: { health: { exposure() {} }, thermo: {} } });
  const cam = new THREE.PerspectiveCamera();
  const at = (y) => { cam.position.set(0, y, 0); cam.updateMatrixWorld(); tr.view(cam); return { lum: scene.fog.color.r + scene.fog.color.g + scene.fog.color.b, dens: scene.fog.density }; };
  const shallow = at(-0.5); assert.equal(shafts.visible, true);
  const deep = at(-UNDER_VIEW.darkAt);
  assert.ok(deep.lum < shallow.lum * 0.6, 'darker deep');
  assert.ok(deep.dens > shallow.dens * 1.25, 'thicker deep');
  at(1); assert.equal(shafts.visible, false, 'surfacing hides the shafts');
  if (doc) globalThis.document = doc;
});
