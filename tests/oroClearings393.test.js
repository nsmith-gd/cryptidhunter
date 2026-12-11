// #393 Three more clearings: where they sit, and that they keep clear of the trail tread, the game paths, the
// landmarks and the other places.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORO_CLEARINGS, clearingAt, ORO_TRAILS, ORO_GAME, ORO_MARKS, oroHeight, ORO_OVERLOOK } from '../src/maps/oroMedonte.js';
import { lakeSD } from '../src/maps/oroWater.js';

const segD = (x, z, P) => { let b = Infinity; for (let i = 1; i < P.length; i++) { const a = P[i - 1], c = P[i], ux = c.x - a.x, uz = c.z - a.z, L2 = ux * ux + uz * uz, t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L2)); b = Math.min(b, Math.hypot(x - a.x - ux * t, z - a.z - uz * t)); } return b; };
const trailD = (x, z) => Math.min(...ORO_TRAILS.map((t) => segD(x, z, t)));

test('three named clearings, in A-Z order as teleports', () => {
  assert.deepEqual(ORO_CLEARINGS.map((c) => c.name).sort((a, b) => a.localeCompare(b)), ['Glade (trail)', 'Ridge opening', 'Sedge meadow (creek mouth)']);
});

test('the glade sits beside the trail between the fork and the ridge gap; the trail itself runs past, not through', () => {
  const g = ORO_CLEARINGS.find((c) => c.id === 'glade');
  const d = trailD(g.x, g.z);
  assert.ok(d > 4 && d < g.r + 2, `trail ${d.toFixed(1)} m from the glade's middle`);
  assert.ok(g.z > 0 && g.z < 90, 'between the fork (z 0) and the ridge gap (z 90)');
});

test('the sedge meadow meets the lake; the ridge opening stands high with ground falling away along its view', () => {
  const s = ORO_CLEARINGS.find((c) => c.id === 'sedge');
  assert.ok(lakeSD(s.x, s.z) > 0 && lakeSD(s.x, s.z) < s.r, 'its middle is dry, its rim reaches the water');
  const r = ORO_CLEARINGS.find((c) => c.id === 'ridge'), vx = r.view.tx - r.x, vz = r.view.tz - r.z, vl = Math.hypot(vx, vz);
  const y0 = oroHeight(r.x, r.z), y40 = oroHeight(r.x + vx / vl * 40, r.z + vz / vl * 40);
  assert.ok(y0 > 18 && y0 - y40 > 4, `ridge ${y0.toFixed(1)} m, 40 m down the view ${y40.toFixed(1)} m`);
});

test('no clearing covers a landmark, the overlook or the game paths middle; game paths may cross only their rims', () => {
  const marks = [ORO_MARKS.fork.boulder, ORO_MARKS.fork.snag, ORO_MARKS.junction.slab, ...ORO_MARKS.junction.birches, ORO_OVERLOOK];
  for (const m of marks) assert.ok(!(clearingAt(m.x, m.z, 4) > 0), `landmark at ${m.x},${m.z}`);
  for (const c of ORO_CLEARINGS) assert.ok(!ORO_GAME.near(c.x, c.z, c.r * 0.5), `${c.id}: a game path through its middle`);
});

test('clearingAt: 1 at a middle, 0 at the rim, outside elsewhere; the ridge cut counts as inside', () => {
  const c = ORO_CLEARINGS[0];
  assert.equal(clearingAt(c.x, c.z), 1);
  assert.ok(Math.abs(clearingAt(c.x + c.r, c.z)) < 1e-9);
  assert.ok(!(clearingAt(0, 300) > 0));
  const r = ORO_CLEARINGS.find((q) => q.view), vx = r.view.tx - r.x, vz = r.view.tz - r.z, vl = Math.hypot(vx, vz);
  assert.ok(clearingAt(r.x + vx / vl * 30, r.z + vz / vl * 30) > 0);
});
