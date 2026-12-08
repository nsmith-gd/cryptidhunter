// #385 Bass Creek: pools at the bends, riffles between, a gravel fan and current seam at the mouth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creekInfo, creekAt, WATER, lakeSD, riffleAt } from '../src/maps/oroWater.js';
import { oroHeight, oroWaterAt, ORO_TRAILS, ORO_GAME } from '../src/maps/oroMedonte.js';

const C = creekInfo();
const pt = (s) => C.pts.reduce((b, p) => (Math.abs(p.s - s) < Math.abs(b.s - s) ? p : b));
const deepest = (s) => { let d = 0; for (let k = -3; k <= 3; k++) { const p = pt(s + k); for (let o = -2; o <= 2; o += 0.25) { const c = creekAt(p.x, p.z), w = oroWaterAt(p.x + o * 0.7, p.z + o * 0.7); if (c && w) d = Math.max(d, w.depth); } } return d; };

test('pools at the bends are knee-deep, riffles between them ankle-deep, and the creek meanders', () => {
  assert.ok(C.pools.length >= 6 && WATER.riffles.length >= 6);
  for (const p of C.pools) { const d = deepest(p.s); assert.ok(d > 0.42 && d < 0.75, `pool at ${p.s.toFixed(0)}: ${d.toFixed(2)} m`); }
  for (const r of WATER.riffles.slice(0, -1)) { const p = pt(r), w = oroWaterAt(p.x, p.z); assert.ok(w && w.depth < 0.2, `riffle at ${r.toFixed(0)}: ${w?.depth}`); assert.ok(riffleAt(r) > 0.9); }
  // the line wanders: the meandering creek is longer than the straight line it follows
  assert.ok(C.len > C.pts.at(-1).s0 * 1.015, `${C.len} vs ${C.pts.at(-1).s0}`);
});

test('no deep pool where a trail or game path comes near the creek, and shallow water everywhere stays wadeable', () => {
  for (const p of C.pools) { const q = pt(p.s); assert.ok(!ORO_TRAILS.some((t) => t.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < 6)) && !ORO_GAME.near(q.x, q.z, 5)); }
  for (const p of C.pts) { if (p.s > C.mouthS) continue; const w = oroWaterAt(p.x, p.z); assert.ok(w && w.depth < 0.9, `deep at ${p.s.toFixed(0)}`); }
});

test('the mouth spreads a shallow gravel fan into the lake and the refill water is still there', () => {
  const m = C.mouth;
  // out on the fan's axis the lake is shallower than the bare lake bed beside it
  for (const al of [4, 8, 12]) {
    const x = m.x + m.dx * al, z = m.z + m.dz * al, side = 9 + al * 0.5, xs = x - m.dz * side, zs = z + m.dx * side;
    const on = oroWaterAt(x, z), off = oroWaterAt(xs, zs);
    assert.ok(on && on.kind === 'lake' && on.depth < 0.75, `fan at ${al}: ${on?.depth}`);
    if (off && lakeSD(xs, zs) < -2) assert.ok(on.depth < off.depth, `fan ${on.depth.toFixed(2)} vs lake ${off.depth.toFixed(2)} at ${al}`);
  }
  // refills: the creek in a pool and on a riffle, and the lake at its shore, all read as water
  assert.equal(oroWaterAt(pt(C.pools[2].s).x, pt(C.pools[2].s).z)?.kind, 'stream');
  assert.equal(oroWaterAt(pt(WATER.riffles[2]).x, pt(WATER.riffles[2]).z)?.kind, 'stream');
  assert.ok(oroHeight(m.x, m.z) < WATER.lakeLevel);
});
