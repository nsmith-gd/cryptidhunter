// #418 Deer unstick: in a dense stand of trunks a deer that's blocked backs off a little and picks a new heading (never
// the one that was blocked), so over 60 s of sim time none stays pinned in one small spot for more than ~5 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Deer, makeWalkable, UNSTICK } from '../src/wildlife/woodsLife.js';

let seed = 418; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const fakeClues = () => { const list = []; return { list, spawn: (type, o) => { const c = { type, ...o, x: o.position.x, z: o.position.z }; list.push(c); return c; }, remove: (c) => list.splice(list.indexOf(c), 1) }; };

/** A dense stand: trunk columns ~2.3 m apart (jittered), 0.25-0.4 m in radius, over a 70 m square. */
function denseStand() {
  const cols = [];
  for (let x = -35; x <= 35; x += 2.3) for (let z = -35; z <= 35; z += 2.3) {
    const px = x + (rand() - 0.5) * 1.2, pz = z + (rand() - 0.5) * 1.2, r = 0.25 + rand() * 0.15;
    cols.push(new THREE.Box3(new THREE.Vector3(px - r, -1, pz - r), new THREE.Vector3(px + r, 14, pz + r)));
  }
  return cols;
}

/** Longest time (s) a deer spends on the move without leaving a `radius` m circle. */
function simulate({ chase = false, seconds = 60, dt = 1 / 30, radius = 1, seedAt = 418 } = {}) {
  seed = seedAt;
  const colliders = denseStand(), heightAt = () => 0;
  const walkable = makeWalkable({ colliders, heightAt, half: 200 });
  const homes = [{ x: 0, z: 0 }, { x: 8, z: -6 }, { x: -10, z: 9 }, { x: 14, z: 12 }, { x: -6, z: -14 }];
  const deer = homes.map((h) => { const s = { ...h }; for (let i = 0; i < 40 && !walkable(s.x, s.z); i++) { s.x += 0.4; } return new Deer(s, { heightAt, walkable, clues: fakeClues(), rand }); });
  const player = { position: { x: 60, z: 60 }, velocity: { x: 0, z: 0 } };
  // each new heading after being stuck is off every heading that blocked it (never the same blocked way again)
  let picks = 0, retried = 0;
  for (const d of deer) {
    const pick = d.pickHeading.bind(d);
    d.pickHeading = () => {
      const recent = d.blocked.filter((b) => d.clock - b.t < UNSTICK.forget).map((b) => b.h);
      pick();
      if (!d.blocked.length) return;   // boxed in: it forgot and turned round (counted as a retry if it matches)
      const h = Math.atan2(d.target.x - d.x, d.target.z - d.z);
      picks++; if (recent.some((b) => Math.abs(Math.atan2(Math.sin(h - b), Math.cos(h - b))) < UNSTICK.avoid - 1e-9)) retried++;
    };
  }
  const pin = deer.map((d) => ({ x: d.x, z: d.z, t: 0, worst: 0, state: null }));
  for (let t = 0; t < seconds; t += dt) {
    if (chase) {   // walk at whichever deer is nearest, so they keep bounding off through the trunks
      const n = deer.reduce((a, b) => (Math.hypot(a.x - player.position.x, a.z - player.position.z) < Math.hypot(b.x - player.position.x, b.z - player.position.z) ? a : b));
      const dx = n.x - player.position.x, dz = n.z - player.position.z, l = Math.hypot(dx, dz) || 1;
      player.position.x += dx / l * 3 * dt; player.position.z += dz / l * 3 * dt; player.velocity = { x: 3, z: 0 }; player.sprinting = true;
    }
    deer.forEach((d, i) => {
      d.update(dt, player);
      const p = pin[i], moving = d.state === 'walk' || d.state === 'bound' || d.state === 'backoff';
      // any walkable spot it stands on must stay walkable (it never steps into a trunk)
      assert.ok(walkable(d.x, d.z), `deer ${i} stepped into a trunk at (${d.x.toFixed(1)}, ${d.z.toFixed(1)})`);
      if (!moving || Math.hypot(d.x - p.x, d.z - p.z) > radius) { p.x = d.x; p.z = d.z; p.t = 0; return; }
      p.t += dt; p.worst = Math.max(p.worst, p.t);
    });
  }
  return { worst: pin.map((p) => +p.worst.toFixed(2)), picks, retried, unsticks: deer.map((d) => d.unsticks) };
}

test('#418 wandering in a dense tree stand for 60 s: no deer stays pinned in a 1 m circle for more than ~5 s', () => {
  for (const seedAt of [418, 5, 2]) {   // three different stands and wanders
    const { worst, picks, retried, unsticks } = simulate({ seedAt });
    assert.ok(worst.every((w) => w <= 5), `seed ${seedAt}: longest pinned (s): ${worst.join(', ')}`);
    assert.ok(picks > 0, `seed ${seedAt}: it did get blocked and pick new ways (unsticks ${unsticks})`);
    assert.equal(retried, 0, `seed ${seedAt}: never a new heading back along a blocked one`);
  }
});

test('#418 chased through a dense tree stand for 60 s: bounding deer never stay pinned for more than ~5 s', () => {
  for (const seedAt of [418, 5, 2]) {
    const { worst, retried } = simulate({ chase: true, seedAt });
    assert.ok(worst.every((w) => w <= 5), `seed ${seedAt}: longest pinned (s): ${worst.join(', ')}`);
    assert.equal(retried, 0, `seed ${seedAt}: never a new heading back along a blocked one`);
  }
});
