// #343 The Gouger's sign trail: lead spots on the hiking trail, the lopsided pair (short print uphill), grazing patches.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { planLeadRoute, pointAtArc, polylineLength, LEADS } from '../src/clues/leadSigns.js';
import { buildPrintPair } from '../src/clues/clueTypes.js';
import { ClueSystem } from '../src/clues/clueSystem.js';
import { ClueTrail } from '../src/clues/clueTrail.js';
import { setGroundHeight } from '../src/maps/ground.js';
import { makeRng } from '../src/core/rng.js';
import { GOUGER } from '../src/cryptids/profiles.js';

const TRAIL = [{ x: -10, z: 150 }, { x: -14, z: 128 }, { x: -30, z: 104 }, { x: -52, z: 86 }, { x: -60, z: 70 }];   // Oro-Medonte's

test('#343 three lead spots along the trail, spaced apart, one of each kind, different each trip', () => {
  const a = planLeadRoute(TRAIL, makeRng(1)), b = planLeadRoute(TRAIL, makeRng(2));
  for (const p of [a, b]) {
    assert.equal(p.leads.length, 3);
    assert.deepEqual(p.leads.map((l) => l.kind).sort(), ['hair', 'print', 'scat']);
    p.leads.forEach((l, i) => {
      assert.ok(l.s >= LEADS.from && l.s <= Math.min(LEADS.to, polylineLength(TRAIL)), `lead ${i} on the trail (${l.s.toFixed(0)} m)`);
      if (i) assert.ok(l.s - p.leads[i - 1].s >= LEADS.minGap, 'spaced apart');
    });
    assert.ok(p.leads[0].s / 1.4 < 120, 'the first is under 2 minutes walk from the car');
  }
  assert.notDeepEqual(a.leads.map((l) => Math.round(l.s)), b.leads.map((l) => Math.round(l.s)));
});

test('#343 its route crosses the trail at the first two leads (comes from one side, leaves on the other)', () => {
  const p = planLeadRoute(TRAIL, makeRng(7));
  const side = (q, l) => Math.sign((q.x - l.x) * l.dz - (q.z - l.z) * l.dx);
  for (const i of [0, 1]) {
    const at = p.via.findIndex((w) => w.lead === i), l = p.leads[i];
    assert.notEqual(side(p.via[at - 1], l), side(p.via[at + 1], l), `crosses at lead ${i}`);
  }
  assert.ok(p.via.filter((w) => w.graze).length === 2, 'grazes on each detour');
});

test('#343 a lopsided pair: the print on the uphill side is the short one', () => {
  for (const up of [1, -1]) {
    const g = buildPrintPair({ length: 0.2, width: 0.13, uneven: 0.6, up });
    const pos = g.children[0].geometry.attributes.position;
    const span = { 1: [Infinity, -Infinity], [-1]: [Infinity, -Infinity] };
    for (let i = 0; i < pos.count; i++) { const s = Math.sign(pos.getX(i)), z = pos.getZ(i); span[s][0] = Math.min(span[s][0], z); span[s][1] = Math.max(span[s][1], z); }
    const len = (s) => span[s][1] - span[s][0];
    assert.ok(len(up) < len(-up) * 0.8, `up ${up}: ${len(up).toFixed(3)} vs ${len(-up).toFixed(3)}`);
  }
});

test('#343 walking across a slope: a pair every stride with the short print uphill; standing still grazes the grass flat', () => {
  setGroundHeight((x) => x * 0.3);   // the ground rises to the east (+x)
  try {
    const scene = new THREE.Scene(), clues = new ClueSystem(scene);
    const cryptid = { profile: { ...GOUGER, clues: { ...GOUGER.clues, signRate: 1, footprint: { ...GOUGER.clues.footprint, patch: undefined } } }, position: { x: 0, z: 0 }, agent: { heading: 0 } };   // #378 per-stride mode, rate 1; heading 0: walking north (-z), east on its right (+x)
    const trail = new ClueTrail(cryptid, clues, [], makeRng(3));
    for (let i = 0; i < 400; i++) { cryptid.position = { x: 0, z: -i * 0.1 }; trail.update(0.1); }   // 40 m (#347 tufts every ~30 m)
    const pairs = clues.clues.filter((c) => c.type === 'footprint');
    assert.ok(pairs.length >= 38 && pairs.length <= 40, `${pairs.length} pairs over 40 m`);
    assert.ok(pairs.every((c) => c.data.up === 1 && c.lifetime === 1200), 'short print on the east (uphill) side, lasting 20 min');
    assert.ok(clues.clues.filter((c) => c.type === 'hair').length >= 1);
    for (let i = 0; i < 40; i++) trail.update(0.1);   // 4 s standing
    assert.equal(clues.clues.filter((c) => c.type === 'grazed').length, 1, 'one grazing patch');
    assert.equal(trail.dropped, clues.clues.length);
  } finally { setGroundHeight(null); }
});

test('#343 pointAtArc walks the polyline', () => {
  const p = pointAtArc(TRAIL, 0);
  assert.deepEqual([p.x, p.z], [-10, 150]);
  const end = pointAtArc(TRAIL, polylineLength(TRAIL));
  assert.ok(Math.hypot(end.x + 60, end.z - 70) < 1e-6);
});
