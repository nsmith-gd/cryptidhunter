// #484 The Gouger's tells are in the world, not on the screen: dust and breath in its wind-up, hoofbeats and dust as it
// circles you after a hit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GougerTells, TELLS } from '../src/cryptids/gougerTells.js';

const rig = () => {
  const beats = [];
  const t = new GougerTells({ scene: new THREE.Scene(), onHoofbeats: (p) => beats.push(p) });
  const c = { agent: { x: 5, z: 2, heading: 0 }, hunt: { phase: 'shadow', grace: 0 } };
  const run = (secs) => { for (let s = 0; s < secs; s += 1 / 30) t.update(1 / 30, c); };
  return { t, c, beats, run };
};

test('#484 the wind-up kicks up dust at its hoof and blows breath from its snout; nothing while it only shadows', () => {
  const r = rig();
  r.run(2); assert.equal(r.t.live, 0);
  r.c.hunt.phase = 'setup'; r.run(1.6);
  assert.ok(r.t.stats.dust >= 8, `dust ${r.t.stats.dust}`); assert.ok(r.t.stats.breath >= 4, `breath ${r.t.stats.breath}`);
  assert.ok(r.t.live > 0);
  const near = r.t.puffs.filter((p) => p.m.visible).every((p) => Math.hypot(p.m.position.x - 5, p.m.position.z - 2) < 3);
  assert.ok(near, 'at the Gouger');
  r.c.hunt.phase = 'charge'; r.run(1.5); assert.equal(r.t.live, 0, 'they settle');
});

test('#484 circling after a hit: hoofbeats from where it is, every half second or so, and dust behind it, only in the grace', () => {
  const r = rig();
  r.c.hunt = { phase: 'recover', grace: 9 };
  r.run(3);
  assert.ok(r.beats.length >= 5 && r.beats.length <= 7, `beats ${r.beats.length}`);
  assert.deepEqual(r.beats[0], { x: 5, z: 2 });
  assert.ok(r.t.stats.dust > 10);
  r.c.hunt.grace = 0; const n = r.beats.length; r.run(2); assert.equal(r.beats.length, n, 'quiet once the grace is up');
  assert.ok(TELLS.circle.every < 1);
});
