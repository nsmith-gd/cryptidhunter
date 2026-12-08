// #385 Bass Creek: shallow riffles over stones, knee-deep pools at the bends, a depth that varies along the run, the
// water line still following the carved ground, refill spots at the creek and the lake, and no pool at a trail ford.
import test from 'node:test';
import assert from 'node:assert/strict';
import { oroHeight, oroWaterAt, ORO_TRAILS, ORO_GAME } from '../src/maps/oroMedonte.js';
import { WATER, creekInfo, creekAt, creekDepthAt, creekWaterHalf, setupCreek, restoreCreek } from '../src/maps/oroWater.js';

test('#385 depth profile: riffles shallow, pools knee-deep at the bends, varied in between', () => {
  const C = creekInfo();
  assert.ok(C.pools.length >= 2, `${C.pools.length} pools`);
  for (const r of WATER.riffles.filter((r) => r < C.mouthS - 20)) assert.ok(creekDepthAt(r) <= WATER.riffleDepth + 0.02, `riffle at ${r}: ${creekDepthAt(r).toFixed(2)} m`);
  for (const p of C.pools) {
    const d = creekDepthAt(p);
    assert.ok(d >= 0.45 && d < 0.65, `pool at ${p.toFixed(0)}: ${d.toFixed(2)} m (knee-deep)`);
  }
  const ds = []; for (let s = 5; s < C.mouthS - 20; s += 2) ds.push(creekDepthAt(s));
  assert.ok(Math.max(...ds) - Math.min(...ds) > 0.3, 'depth varies along the creek');
  assert.ok(Math.max(...ds) < 1.3 - 0.5, 'never deep enough to swim');
});

test('#385 the water still follows the ground: bed under the water line, the strip reaches the banks', () => {
  const C = creekInfo();
  let checked = 0;
  for (let i = 4; i < C.pts.length - 4; i += 2) {
    const p = C.pts[i], ck = creekAt(p.x, p.z);
    if (!ck || ck.s > C.mouthS - 2) continue;
    const g = oroHeight(p.x, p.z);
    assert.ok(Math.abs(ck.surface - ck.depth - ck.bed) < 1e-6);
    assert.ok(g < ck.surface - 0.05, `dry bed at s ${ck.s.toFixed(0)} (ground ${g.toFixed(2)}, water ${ck.surface.toFixed(2)})`);
    // the strip's edge sits on or under the bank (no floating edge, no gap between water and bank)
    const a = C.pts[i - 1], b = C.pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, hw = creekWaterHalf(ck.s);
    for (const sd of [-1, 1]) {
      const ex = p.x + nx * hw * sd, ez = p.z + nz * hw * sd;
      assert.ok(oroHeight(ex, ez) >= ck.surface - 0.03, `water edge floats at s ${ck.s.toFixed(0)} side ${sd}`);
    }
    checked++;
  }
  assert.ok(checked > 50);
});

test('#385 canteen refill spots: wading water at a riffle, in a pool, mid-run and at the lake shore', () => {
  const C = creekInfo(), at = (s) => C.pts.reduce((b, p) => (Math.abs(p.s - s) < Math.abs(b.s - s) ? p : b));
  for (const s of [WATER.riffles[1], C.pools[0], 150]) {
    const p = at(s), w = oroWaterAt(p.x, p.z);
    assert.ok(w && w.kind === 'stream' && w.depth > 0.03 && w.depth < 1.3, `no wading water at s ${s.toFixed(0)}: ${JSON.stringify(w)}`);
  }
  const lake = oroWaterAt(196, -2) ?? oroWaterAt(200, -4);
  assert.ok(lake && lake.kind === 'lake', 'shallow lake water by the shore');
});

test('#385 no pool where a trail or game path crosses; a ford stays shallow', () => {
  const C = creekInfo();
  for (const ps of C.pools) {
    const p = C.pts.reduce((b, q) => (Math.abs(q.s - ps) < Math.abs(b.s - ps) ? q : b));
    for (const t of [...ORO_TRAILS, ...ORO_GAME.paths.map((g) => g.pts)]) for (const q of t) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 12, `a route passes the pool at s ${ps.toFixed(0)}`);
  }
  // a creek with a ford on its bend: the pool moves off it and the ford stays shallow
  const ground = (x, z) => 20 - z * 0.02;
  const poly = [{ x: 0, z: 0 }, { x: 0, z: 100 }, { x: 40, z: 180 }, { x: 40, z: 300 }];
  const real = creekInfo(), c = setupCreek(poly, ground, { fords: [{ x: 0, z: 100 }] });
  const f = c.fords[0];
  assert.ok(c.pools.every((p) => Math.abs(p - f) >= WATER.poolReach + WATER.fordReach - 2), `pools ${c.pools} vs ford ${f}`);
  for (let s = f - 4; s <= f + 4; s += 1) assert.ok(creekDepthAt(s) <= WATER.fordDepth + 0.01, `ford depth ${creekDepthAt(s).toFixed(2)} at ${s}`);
  restoreCreek(real);
});

test('#385 step 2: foam lies on the water at the riffles and the mouth, splash cards stand off the riffle stones', async () => {
  const { buildCreekFoam, creekInfo, WATER } = await import('../src/maps/oroWater.js');
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4 * 64 * 64) })), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) };   // a canvas stand-in
  const g = buildCreekFoam(() => 0.5);
  assert.ok(g.userData.count.foam > 40, `foam patches ${g.userData.count.foam}`);
  assert.ok(g.userData.count.splash > 5, `splash cards ${g.userData.count.splash}`);
  // every foam patch floats just on the water line where it is (creek or lake), never in the air or under the bed
  const C = creekInfo(), im = g.children[0], m = new (await import('three')).Matrix4();
  for (let k = 0; k < im.count; k++) {
    im.getMatrixAt(k, m); const x = m.elements[12], y = m.elements[13], z = m.elements[14];
    const w = oroWaterAt(x, z);
    if (!w) continue;   // a patch's centre can sit on the bank's wet edge
    assert.ok(Math.abs(y - w.surface) < 0.05, `foam at (${x.toFixed(1)}, ${z.toFixed(1)}) ${y.toFixed(2)} vs water ${w.surface.toFixed(2)}`);
  }
  assert.ok(C.mouthS > 0 && WATER.riffles.length >= 3);
});

test('the creek shader only reads what it declares (the lake depth "dep" stays in the lake shader)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/maps/oroWater.js', import.meta.url), 'utf8');
  const creek = src.slice(src.indexOf('export function buildCreekMesh'), src.indexOf('export function creekWaterHalf'));
  assert.ok(!/\bdep\b/.test(creek), 'the creek shader uses dep, which only the lake shader defines (the creek would not compile)');
});

test('#385 step 3: the mouth: a gravel fan spreading into the lake, and water all the way across where creek meets lake', async () => {
  const { creekMouth, mouthFan } = await import('../src/maps/oroWater.js');
  const m = creekMouth(), C = creekInfo();
  assert.ok(mouthFan(m.x + m.dx * 6, m.z + m.dz * 6) > 0.5, 'the fan runs out from the mouth');
  assert.ok(mouthFan(m.x + m.dx * 30, m.z + m.dz * 30) === 0, 'and fades out in the lake');
  // no dry gap across the water where the creek runs into the lake (from 12 m above the mouth to 6 m out)
  for (let d = -12; d <= 6; d += 0.5) {
    for (const l of [-0.5, 0, 0.5]) {   // the channel (the delta's sand bars stand out of the water either side, by design)
      const x = m.x + m.dx * d - m.dz * l, z = m.z + m.dz * d + m.dx * l;
      assert.ok(oroWaterAt(x, z), `dry gap at ${d} m from the mouth, ${l.toFixed(1)} m across`);
    }
  }
  // the creek's water runs on past the shoreline at the lake's level and narrows to nothing: no hard end, never under the lake
  const { buildCreekMesh } = await import('../src/maps/oroWater.js');
  const p = buildCreekMesh().geometry.attributes.position, k = p.count - 3;
  assert.ok(Math.hypot(p.getX(k) - p.getX(k + 2), p.getZ(k) - p.getZ(k + 2)) < 0.05, 'the tongue ends in a point');
  for (let j = k - 3; j < p.count; j++) assert.ok(Math.abs(p.getY(j) - WATER.lakeLevel - 0.01) < 1e-3, 'the tongue lies on the lake');
});
