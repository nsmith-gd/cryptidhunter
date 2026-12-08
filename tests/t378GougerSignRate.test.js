// #378 Gouger trail: half the signs, more search between them. Prints come as patches (one sign each), sign rate 0.5
// doubles every gap, prints still break on rock, and the gap readout measures metres of route between signs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ClueSystem } from '../src/clues/clueSystem.js';
import { ClueTrail } from '../src/clues/clueTrail.js';
import { makeRng } from '../src/core/rng.js';
import { GOUGER } from '../src/cryptids/profiles.js';

function walk(metres, { rate, groundKind = () => 'soil', seed = 5 } = {}) {
  const clues = new ClueSystem(new THREE.Scene());
  const spec = rate == null ? GOUGER.clues : { ...GOUGER.clues, signRate: rate };
  const cryptid = { profile: { ...GOUGER, clues: spec }, position: { x: 0, z: 0 }, agent: { heading: 0 } };
  const trail = new ClueTrail(cryptid, clues, [], makeRng(seed));
  trail.groundKind = groundKind;
  for (let i = 0; i <= metres * 10; i++) { cryptid.position = { x: 0, z: -i * 0.1 }; trail.update(0.1); }
  return { clues: clues.clues, trail };
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

test('#378 default sign rate is 0.5: about one sign every 15-25 m of route', () => {
  assert.equal(GOUGER.clues.signRate, 0.5);
  const { trail } = walk(1200);
  const m = 1200 / trail.signs;
  assert.ok(m >= 13 && m <= 25, `mean gap ${m.toFixed(1)} m (${trail.signs} signs; recent mean ${mean(trail.gaps).toFixed(1)})`);
  assert.ok(trail.lastGap > 0);
});

test('#378 half the signs of rate 1 (prints as patches of 3 pairs, one sign each)', () => {
  const half = walk(1200), full = walk(1200, { rate: 1 });
  const ratio = half.trail.signs / full.trail.signs;
  assert.ok(ratio > 0.4 && ratio < 0.6, `ratio ${ratio.toFixed(2)}`);
  const pairs = half.clues.filter((c) => c.type === 'footprint').length, patches = Math.round(pairs / 3);
  assert.ok(patches >= 1200 / 28 && patches <= 1200 / 18, `${pairs} pairs ≈ ${patches} patches`);
});

test('#378 prints still break on rock; a rock stretch keeps its one sign', () => {
  const { clues, trail } = walk(200, { groundKind: (x, z) => (-z > 40 && -z < 70 ? 'rock' : 'soil') });
  assert.ok(clues.filter((c) => c.type === 'footprint').every((c) => !(-c.z > 40 && -c.z < 70)), 'no print on rock');
  assert.ok(clues.some((c) => (c.type === 'scuff' || c.data?.snag) && -c.z > 40 && -c.z < 70), 'a rock sign');
  assert.ok(trail.dropped === clues.length);
});
