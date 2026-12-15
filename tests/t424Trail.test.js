// #424 The hiking trail: a tread you can follow from the car to the lower campsite, the paper map drawn on it, blazes
// along it and a marker post at the fork.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO, ORO_TRAILS, ORO_TREAD, oroTreadEdge } from '../src/maps/oroMedonte.js';
import { FieldMap } from '../src/nav/fieldMap.js';
import { layBlazes, layForkPosts, BLAZE } from '../src/maps/oroTrailMarks.js';
import { pointAtArc, polylineLength } from '../src/clues/leadSigns.js';

const t0 = ORO_TRAILS[0], car = { x: -20, z: 300 }, camp = { x: -120, z: 140 };
const nearestS = (p) => { let best = 0, bd = Infinity; for (let s = 0, L = polylineLength(t0); s < L; s += 1) { const q = pointAtArc(t0, s), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = s; } } return best; };

test('the tread runs unbroken from the car to the lower campsite, at least 1.5 m wide', () => {
  const s0 = nearestS(car), s1 = nearestS(camp);
  assert.ok(s1 - s0 > 150, `the walk in is ${(s1 - s0).toFixed(0)} m`);
  for (let s = s0; s <= s1; s += 2) {
    const p = pointAtArc(t0, s), e = oroTreadEdge(p.x, p.z);
    assert.ok(e.e < -0.7, `${s.toFixed(0)} m in: the centre line is ${(-e.e).toFixed(2)} m inside the tread edge`);
    assert.equal(e.ti, 0);
  }
  assert.ok(ORO_TREAD >= 0.45);
});

test('the paper map draws the trail on the world trail: within 3 m everywhere along it', () => {
  // The map projects the level's own trails; check it the way a player would: at points on the ground's tread, the
  // drawn line is under the map position of where you stand.
  const fm = Object.create(FieldMap.prototype); fm.map = { bounds: ORO.half };
  const [ax] = fm.project(0, 0), [bx] = fm.project(1, 0), pxPerM = bx - ax;
  const drawn = t0.map((p) => fm.project(p.x, p.z));
  const toSeg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2)); return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); };
  let worst = 0;
  for (let s = 0, L = polylineLength(t0); s < L; s += 3) {
    const p = pointAtArc(t0, s);
    // walk across the tread to its far edge: every point of the worn ground is near the drawn line
    for (const off of [-1, 0, 1]) {
      const x = p.x - p.dz * off * 0.6, z = p.z + p.dx * off * 0.6;
      if (oroTreadEdge(x, z).e > 0) continue;
      const [mx, my] = fm.project(x, z);
      let d = Infinity; for (let i = 1; i < drawn.length; i++) d = Math.min(d, toSeg(mx, my, drawn[i - 1], drawn[i]));
      worst = Math.max(worst, d / pxPerM);
    }
  }
  assert.ok(worst < 3, `the drawn trail is up to ${worst.toFixed(2)} m off the worn one`);
});

test('blazes every 25-40 m on trunks beside the trail, facing it', () => {
  const trail = [{ x: 0, z: 0 }, { x: 0, z: 400 }];
  const trees = []; for (let z = 0; z < 400; z += 3) trees.push({ x: z % 2 ? 4.5 : -5, z, sp: 'maple', key: 'maple:0', s: 1 });
  let i = 0; const rand = () => ((i++ * 0.618) % 1);
  const b = layBlazes([trail], trees, { rand });
  assert.ok(b.length >= 9 && b.length <= 15, `${b.length} blazes on 400 m`);
  for (let k = 1; k < b.length; k++) { const gap = b[k].z - b[k - 1].z; assert.ok(gap >= BLAZE.every[0] - 4 && gap <= BLAZE.every[1] + 9, `gap ${gap.toFixed(1)} m`); }
  for (const q of b) {
    assert.ok(Math.sign(q.nx) === -Math.sign(q.tree.x), 'the paint faces the trail');
    assert.ok(Math.abs(Math.hypot(q.x - q.tree.x, q.z - q.tree.z) - 0.32) < 1e-6, 'on the bark');
  }
});

test('a marker post at the fork, off the tread, in the V between the two ways on', () => {
  const f = layForkPosts(ORO_TRAILS, { edge: (x, z) => oroTreadEdge(x, z).e });
  assert.equal(f.length, 1);
  const { post, ways } = f[0];
  assert.ok(oroTreadEdge(post.x, post.z).e > 0.3, 'the post stands off the tread');
  assert.ok(Math.hypot(post.x - f[0].x, post.z - f[0].z) < 6, 'beside the fork');
  assert.deepEqual(ways.map((w) => w.trail), [0, 1]);
});
